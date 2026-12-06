import { z } from "zod";

export const getItemsQuerySchema = z.object({
  folder_id: z.uuid("Invalid folder_id UUID").optional(),
  search: z
    .string()
    .trim()
    .max(100, "Search query cannot exceed 100 characters")
    .transform((val) => (val.length > 0 ? val : undefined))
    .optional(),
  page: z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .default(1),
  limit: z.coerce
    .number()
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(100, "Limit cannot exceed 100")
    .default(20),
});

export const itemIdParamSchema = z.object({
  id: z.uuid("Invalid item ID format"),
});

export const createItemBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(255, "Title cannot exceed 255 characters"),
  description: z
    .string()
    .trim()
    .max(10000, "Description cannot exceed 10000 characters")
    .nullable()
    .optional(),
  release_date: z
    .union([
      z.null(),
      z.string().trim().min(1, "Invalid release_date").pipe(z.coerce.date()),
    ])
    .optional(),
  cover_image_url: z
    .union([
      z.null(),
      z
        .url("Invalid cover_image_url")
        .max(2048, "cover_image_url cannot exceed 2048 characters")
        .refine(
          (url) => url.startsWith("http://") || url.startsWith("https://"),
          "cover_image_url must use http:// or https://",
        ),
    ])
    .optional(),
  folder_id: z.uuid("Invalid folder_id UUID"),
});

export type GetItemsQuery = z.infer<typeof getItemsQuerySchema>;
export type ItemIdParam = z.infer<typeof itemIdParamSchema>;
export type CreateItemBody = z.infer<typeof createItemBodySchema>;
