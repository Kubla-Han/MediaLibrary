import { prisma } from "../prisma/client";
import type { UpsertReviewBody } from "../schemas/review.schema";

/**
 * Creates a new review or updates an existing one for the authenticated (userId, item_id) pair.
 */
export async function upsertReview(userId: string, input: UpsertReviewBody) {
  return prisma.review.upsert({
    where: {
      user_id_item_id: {
        user_id: userId,
        item_id: input.item_id,
      },
    },
    create: {
      user_id: userId,
      item_id: input.item_id,
      rating: input.rating,
      text: input.text ?? null,
    },
    update: {
      rating: input.rating,
      ...(input.text !== undefined ? { text: input.text } : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
        },
      },
      item: {
        select: {
          id: true,
          title: true,
          folder_id: true,
        },
      },
    },
  });
}
