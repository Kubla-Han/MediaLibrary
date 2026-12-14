import { Router } from "express";
import {
  createActivityCommentHandler,
  deleteActivityCommentHandler,
  getFeedHandler,
  toggleActivityLikeHandler,
} from "../controllers/feed.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  activityIdParamSchema,
  commentIdParamSchema,
  createActivityCommentBodySchema,
} from "../schemas/feed.schema";

export const feedRouter = Router();

feedRouter.get("/", requireAuth, getFeedHandler);

feedRouter.delete(
  "/comments/:commentId",
  requireAuth,
  validate({ params: commentIdParamSchema }),
  deleteActivityCommentHandler,
);

feedRouter.post(
  "/:activityId/like",
  requireAuth,
  validate({ params: activityIdParamSchema }),
  toggleActivityLikeHandler,
);

feedRouter.post(
  "/:activityId/comments",
  requireAuth,
  validate({
    params: activityIdParamSchema,
    body: createActivityCommentBodySchema,
  }),
  createActivityCommentHandler,
);
