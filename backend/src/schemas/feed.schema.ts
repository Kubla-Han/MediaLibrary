import { z } from "zod";

export const activityIdParamSchema = z.object({
  activityId: z.uuid("Invalid activity ID UUID"),
});

export const commentIdParamSchema = z.object({
  commentId: z.uuid("Invalid comment ID UUID"),
});

export const createActivityCommentBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Comment text is required")
    .max(1000, "Comment cannot exceed 1000 characters"),
});

export type ActivityIdParam = z.infer<typeof activityIdParamSchema>;
export type CommentIdParam = z.infer<typeof commentIdParamSchema>;
export type CreateActivityCommentBody = z.infer<
  typeof createActivityCommentBodySchema
>;
