import express from "express";
import { sendAiError } from "../controllers/ai-controller.js";

const parseAiJson = express.json({ limit: "4kb", strict: true, inflate: false });

export function createAiRouter({ controller, authenticationMiddleware, userAuthorizationMiddleware }) {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.post("/set-drafts", authenticationMiddleware, userAuthorizationMiddleware, requireAiRequest, readJson, controller.setDraft);
  router.post("/vocabulary-explanations", authenticationMiddleware, userAuthorizationMiddleware, requireAiRequest, readJson, controller.explainVocabulary);
  return router;
}

function readJson(req, res, next) {
  parseAiJson(req, res, (error) => {
    if (!error) return next();
    const code = error.type === "entity.too.large" ? "AI_REQUEST_TOO_LARGE"
      : error.status === 415 ? "AI_UNSUPPORTED_MEDIA_TYPE" : "AI_INVALID_INPUT";
    return sendAiError(res, code);
  });
}

function requireAiRequest(req, res, next) {
  const site = req.get("sec-fetch-site");
  if (req.get("x-elvocab-ai") !== "1" || (site && site !== "same-origin")) return sendAiError(res, "AI_ORIGIN_FORBIDDEN");
  if (!req.is("application/json")) return sendAiError(res, "AI_UNSUPPORTED_MEDIA_TYPE");
  return next();
}
