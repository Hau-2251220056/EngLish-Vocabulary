import assert from "node:assert/strict";
import test from "node:test";
import { createAuthenticationStore } from "../src/auth/auth-store.js";
import { AuthenticationApiError } from "../src/services/auth-service.js";

test("bootstrap resolves a valid session to authenticated state", async () => {
  const store = createAuthenticationStore(
    createService({ getCurrentUser: async () => publicUser }),
  );

  assert.equal(store.getSnapshot().isLoading, true);
  await store.initialize();
  assert.deepEqual(store.getSnapshot(), authenticatedState);
});

test("bootstrap resolves authentication failure to Guest", async () => {
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        throw authenticationFailure();
      },
    }),
  );

  await store.initialize();
  assert.deepEqual(store.getSnapshot(), guestState);
});

test("bootstrap preserves a sanitized operational error as recoverable validation", async () => {
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        throw operationalFailure();
      },
    }),
  );

  await store.initialize();
  assert.deepEqual(store.getSnapshot(), {
    ...guestState,
    authError: operationalStateError,
    authenticationRecoveryRequired: true,
  });
});

test("bootstrap HTTP 500 remains recoverable and retry restores authentication", async () => {
  let attempts = 0;
  const store = createAuthenticationStore(createService({
    getCurrentUser: async () => {
      attempts += 1;
      if (attempts === 1) throw serverFailure();
      return publicUser;
    },
  }));

  await store.initialize();
  assert.equal(store.getSnapshot().isAuthenticated, false);
  assert.equal(store.getSnapshot().authenticationRecoveryRequired, true);
  assert.equal(store.getSnapshot().authError.status, 500);

  await store.refreshCurrentUser();
  assert.deepEqual(store.getSnapshot(), authenticatedState);
});

test("recoverable bootstrap retry returning 401 becomes confirmed Guest", async () => {
  let attempts = 0;
  const store = createAuthenticationStore(createService({
    getCurrentUser: async () => {
      attempts += 1;
      if (attempts === 1) throw operationalFailure();
      throw authenticationFailure();
    },
  }));

  await store.initialize();
  assert.equal(store.getSnapshot().authenticationRecoveryRequired, true);
  await store.refreshCurrentUser();
  assert.deepEqual(store.getSnapshot(), guestState);
});

test("registration does not authenticate the shared state", async () => {
  const store = createAuthenticationStore(createService());

  await store.register({
    display_name: "Learner",
    email: "learner@example.com",
    password: "password",
  });

  assert.deepEqual(store.getSnapshot(), {
    user: null,
    isAuthenticated: false,
    isLoading: true,
    authError: null,
    sessionExpired: false,
    authenticationRecoveryRequired: false,
    authenticationSession: null,
  });
});

test("registration errors are retained without authenticating", async () => {
  const error = new AuthenticationApiError({
    kind: "api",
    code: "EMAIL_ALREADY_EXISTS",
    message: "An account with this email already exists.",
    status: 409,
  });
  const store = createAuthenticationStore(
    createService({ register: async () => { throw error; } }),
  );

  await assert.rejects(store.register({}), error);
  assert.equal(store.getSnapshot().isAuthenticated, false);
  assert.equal(store.getSnapshot().authError.code, "EMAIL_ALREADY_EXISTS");
});

test("login authenticates and logout returns state to Guest", async () => {
  const store = createAuthenticationStore(
    createService({ login: async () => publicUser }),
  );

  assert.deepEqual(await store.login({}), publicUser);
  assert.deepEqual(store.getSnapshot(), authenticatedState);

  await store.logout();
  assert.deepEqual(store.getSnapshot(), guestState);
});

test("Google login reuses the authenticated state contract", async () => {
  const store = createAuthenticationStore(
    createService({ loginWithGoogle: async () => publicUser }),
  );
  assert.deepEqual(await store.loginWithGoogle("credential"), publicUser);
  assert.deepEqual(store.getSnapshot(), authenticatedState);
});

test("login failure remains unauthenticated with a safe error", async () => {
  const store = createAuthenticationStore(
    createService({ login: async () => { throw authenticationFailure(); } }),
  );

  await assert.rejects(store.login({}));
  assert.equal(store.getSnapshot().isAuthenticated, false);
  assert.equal(store.getSnapshot().authError.code, "AUTHENTICATION_FAILED");
});

test("refresh transitions an expired session to Guest", async () => {
  let expired = false;
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        if (expired) {
          throw authenticationFailure();
        }
        return publicUser;
      },
    }),
  );

  await store.initialize();
  assert.equal(store.getSnapshot().isAuthenticated, true);

  expired = true;
  await store.refreshCurrentUser();
  assert.deepEqual(store.getSnapshot(), {
    ...guestState,
    sessionExpired: true,
  });
});

test("expiration can be dismissed", async () => {
  let expired = false;
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        if (expired) throw authenticationFailure();
        return publicUser;
      },
    }),
  );

  await store.initialize();
  expired = true;
  await store.refreshCurrentUser();
  assert.equal(store.getSnapshot().sessionExpired, true);

  store.dismissSessionExpired();
  assert.equal(store.getSnapshot().sessionExpired, false);
});

test("successful login clears an active expiration state", async () => {
  let expired = false;
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        if (expired) throw authenticationFailure();
        return publicUser;
      },
    }),
  );

  await store.initialize();
  expired = true;
  await store.refreshCurrentUser();
  assert.equal(store.getSnapshot().sessionExpired, true);

  await store.login({});
  assert.deepEqual(store.getSnapshot(), authenticatedState);
});

test("voluntary logout clears expiration state", async () => {
  const store = createAuthenticationStore(createService());
  await store.login({});
  await store.logout();
  assert.deepEqual(store.getSnapshot(), guestState);
});

test("logout failure preserves authenticated identity with a sanitized error", async () => {
  const failure = operationalFailure();
  const store = createAuthenticationStore(
    createService({ logout: async () => { throw failure; } }),
  );

  await store.login({});
  await assert.rejects(store.logout(), failure);
  assert.deepEqual(store.getSnapshot(), {
    ...authenticatedState,
    authError: operationalStateError,
  });
});

test("authentication-session identity survives revalidation and resets for the same account", async () => {
  let readError;
  const store = createAuthenticationStore(createService({
    getCurrentUser: async () => {
      if (readError) throw readError;
      return publicUser;
    },
  }));
  await store.initialize();
  const first = store.getSnapshot().authenticationSession;
  assert.ok(first);
  await store.refreshCurrentUser();
  assert.equal(store.getSnapshot().authenticationSession, first);

  readError = operationalFailure();
  const remoteChange = store.refreshCurrentUser({ resetLeaderboard: true });
  assert.notEqual(store.getSnapshot().authenticationSession, first);
  await remoteChange;
  assert.notEqual(store.getSnapshot().authenticationSession, first);
  const second = store.getSnapshot().authenticationSession;

  await store.logout();
  assert.equal(store.getSnapshot().authenticationSession, null);
  await store.login({});
  assert.notEqual(store.getSnapshot().authenticationSession, second);
  readError = authenticationFailure();
  await store.refreshCurrentUser();
  assert.equal(store.getSnapshot().authenticationSession, null);
});

test("initialization is idempotent for React StrictMode", async () => {
  let calls = 0;
  const store = createAuthenticationStore(
    createService({
      getCurrentUser: async () => {
        calls += 1;
        return publicUser;
      },
    }),
  );

  await Promise.all([store.initialize(), store.initialize()]);
  assert.equal(calls, 1);
});

function createService(overrides = {}) {
  return {
    register: async () => ({ success: true }),
    login: async () => publicUser,
    loginWithGoogle: async () => publicUser,
    logout: async () => undefined,
    getCurrentUser: async () => {
      throw authenticationFailure();
    },
    ...overrides,
  };
}

function authenticationFailure() {
  return new AuthenticationApiError({
    kind: "authentication",
    code: "AUTHENTICATION_FAILED",
    message: "Authentication failed.",
    status: 401,
  });
}

function operationalFailure() {
  return new AuthenticationApiError({
    kind: "operational",
    code: "AUTH_OPERATION_FAILED",
    message: "Authentication service is unavailable.",
    status: null,
  });
}

function serverFailure() {
  return new AuthenticationApiError({
    kind: "api",
    code: "INTERNAL_SERVER_ERROR",
    message: "Authentication request failed.",
    status: 500,
  });
}

const publicUser = Object.freeze({
  id: "user-1",
  email: "learner@example.com",
  display_name: "Learner",
  role: "USER",
});

const authenticatedState = Object.freeze({
  user: publicUser,
  isAuthenticated: true,
  isLoading: false,
  authError: null,
  sessionExpired: false,
  authenticationRecoveryRequired: false,
  authenticationSession: {},
});

const guestState = Object.freeze({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  authError: null,
  sessionExpired: false,
  authenticationRecoveryRequired: false,
  authenticationSession: null,
});

const operationalStateError = Object.freeze({
  kind: "operational",
  code: "AUTH_OPERATION_FAILED",
  message: "Authentication service is unavailable.",
  status: null,
});
