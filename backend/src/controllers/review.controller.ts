import type { Request, Response } from "express";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import type { UpsertReviewBody } from "../schemas/review.schema";
import { upsertReview } from "../services/review.service";

/**
 * Handles POST /api/reviews to create or update the authenticated user's review for an item.
 */
export async function upsertReviewHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const user = getAuthenticatedUser(res);
  const { body } = getValidated<UpsertReviewBody>(res);
  const review = await upsertReview(user.id, body);
  res.status(200).json({ data: review });
}
