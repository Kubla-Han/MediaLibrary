import { z } from "zod";

export const globalSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Search query 'q' is required")
    .max(100, "Search query cannot exceed 100 characters"),
});

export type GlobalSearchQuery = z.infer<typeof globalSearchQuerySchema>;
