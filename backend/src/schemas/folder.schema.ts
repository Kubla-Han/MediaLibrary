import slugify from "slugify";
import { z } from "zod";
import { AppError } from "../utils/appError";

const SLUGIFY_OPTIONS = {
  lower: true,
  strict: true,
  locale: "ru",
  trim: true,
} as const;

const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder name is required")
  .max(100, "Folder name cannot exceed 100 characters")
  .refine(
    (value) => slugify(value, SLUGIFY_OPTIONS).length > 0,
    "Folder name must contain at least one alphanumeric or Cyrillic character",
  );

/**
 * Converts a user-supplied folder name (including Cyrillic) into a URL-friendly Latin slug.
 */
export function slugifyFolderName(name: string): string {
  const transliterated = slugify(name, SLUGIFY_OPTIONS);
  const slug = transliterated.slice(0, 100).replace(/^-+|-+$/g, "");

  if (slug.length === 0) {
    throw new AppError(
      400,
      "Folder name must contain at least one alphanumeric or Cyrillic character.",
      "INVALID_FOLDER_NAME",
    );
  }

  return slug;
}

export const createFolderBodySchema = z.object({
  name: folderNameSchema,
  is_public: z.boolean().default(true),
});

export const updateFolderBodySchema = z.object({
  name: folderNameSchema,
  is_public: z.boolean().optional(),
});

export const folderIdParamSchema = z.object({
  id: z.uuid("Invalid folder ID UUID"),
});

export const folderSlugParamSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Folder slug is required")
    .max(100, "Folder slug cannot exceed 100 characters"),
});

export const addCollaboratorBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username is required")
    .max(50, "Username cannot exceed 50 characters"),
});

export const folderCollaboratorParamsSchema = z.object({
  id: z.uuid("Invalid folder ID UUID"),
  userId: z.uuid("Invalid user ID UUID"),
});

export const reorderFolderItemsBodySchema = z.object({
  item_ids: z
    .array(z.uuid("Invalid item ID UUID"))
    .min(1, "At least one item ID is required")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Duplicate item IDs are not allowed",
    ),
});

export type CreateFolderBody = z.infer<typeof createFolderBodySchema>;
export type UpdateFolderBody = z.infer<typeof updateFolderBodySchema>;
export type FolderIdParam = z.infer<typeof folderIdParamSchema>;
export type FolderSlugParam = z.infer<typeof folderSlugParamSchema>;
export type AddCollaboratorBody = z.infer<typeof addCollaboratorBodySchema>;
export type FolderCollaboratorParams = z.infer<
  typeof folderCollaboratorParamsSchema
>;
export type ReorderFolderItemsBody = z.infer<
  typeof reorderFolderItemsBodySchema
>;
