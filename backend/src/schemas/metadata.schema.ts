import { z } from "zod";

export const metadataTypeSchema = z.enum(["movie", "book", "game"], {
  error: "Type must be one of: movie, book, game",
});

export const searchMetadataQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .min(1, "Search query is required")
    .max(120, "Search query cannot exceed 120 characters"),
  type: metadataTypeSchema,
});

export type MetadataType = z.infer<typeof metadataTypeSchema>;
export type SearchMetadataQuery = z.infer<typeof searchMetadataQuerySchema>;
