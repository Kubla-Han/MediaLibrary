import { Router } from "express";
import { upsertReviewHandler } from "../controllers/review.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import { upsertReviewBodySchema } from "../schemas/review.schema";

export const reviewRouter = Router();

reviewRouter.post(
  "/",
  requireAuth,
  validate({ body: upsertReviewBodySchema }),
  upsertReviewHandler,
);
