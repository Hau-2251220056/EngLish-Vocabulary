const WINDOW_MS = 60_000;

export function createAiRateLimiter(now = Date.now) {
  const users = new Map();
  const providerCalls = [];

  function prune(times, timestamp) {
    while (times.length && timestamp - times[0] >= WINDOW_MS) times.shift();
  }

  return {
    acquire(userId) {
      const timestamp = now();
      for (const [id, entry] of users) {
        prune(entry.times, timestamp);
        if (!entry.active && !entry.times.length) users.delete(id);
      }
      const entry = users.get(userId) ?? { times: [], active: false };
      if (entry.active || entry.times.length >= 3 || (!users.has(userId) && users.size >= 1024)) return null;
      entry.active = true;
      entry.times.push(timestamp);
      users.set(userId, entry);
      return () => { entry.active = false; };
    },
    admitProviderCall() {
      const timestamp = now();
      prune(providerCalls, timestamp);
      if (providerCalls.length >= 12) return false;
      providerCalls.push(timestamp);
      return true;
    },
  };
}
