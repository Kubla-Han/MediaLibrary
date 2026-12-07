import type { Request, Response } from "express";
import { ActivityActionType } from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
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
  await prisma.activity.create({
    data: {
      user_id: user.id,
      action_type: ActivityActionType.REVIEWED_ITEM,
      item_id: review.item_id,
    },
  });
  res.status(200).json({ data: review });
}
