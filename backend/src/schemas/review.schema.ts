import { z } from "zod";

export const upsertReviewBodySchema = z.object({
  item_id: z.uuid("Invalid item_id UUID"),
  rating: z
    .number()
    .int("Rating must be an integer")
    .min(1, "Rating must be at least 1")
    .max(10, "Rating must be at most 10"),
  text: z
    .string()
    .trim()
    .max(5000, "Review text cannot exceed 5000 characters")
    .nullable()
    .optional(),
});

export type UpsertReviewBody = z.infer<typeof upsertReviewBodySchema>;
