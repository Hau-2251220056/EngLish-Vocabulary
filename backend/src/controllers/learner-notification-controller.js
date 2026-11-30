import { LearnerNotificationError } from "../services/learner-notification-service.js";

function supportsReviewDue(req) {
  return req.get("X-ELVocab-Review-Due") === "1";
}

export function createLearnerNotificationController(service) {
  function handle(action) {
    return async (req, res, next) => {
      try {
        res.json({ success: true, data: await action(req, supportsReviewDue(req)) });
      } catch (error) {
        if (!(error instanceof LearnerNotificationError)) return next(error);
        res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
      }
    };
  }
  return {
    list: handle((req, reviewDue) => service.list(req.user.id, req.query, reviewDue)),
    refresh: handle((req, reviewDue) => service.refresh(req.user.id, req.query, reviewDue)),
    markOne: handle((req, reviewDue) => service.markOne(req.user.id, req.params.id, reviewDue)),
    markAll: handle((req, reviewDue) => service.markAll(req.user.id, reviewDue)),
  };
}
