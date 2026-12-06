import { z } from "zod";

export const createTierListBodySchema = z.object({
  folder_id: z.uuid("Invalid folder_id UUID"),
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title cannot exceed 120 characters"),
});

export const updateTierListTitleBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title cannot exceed 120 characters"),
});

export const tierListFolderParamSchema = z.object({
  folderId: z.uuid("Invalid folder ID UUID"),
});

export const tierListIdParamSchema = z.object({
  id: z.uuid("Invalid tier list ID UUID"),
});

export const tierEntryInputSchema = z.object({
  item_id: z.uuid("Invalid item_id UUID"),
  tier_rank: z
    .string()
    .trim()
    .min(1, "tier_rank is required")
    .max(10, "tier_rank cannot exceed 10 characters"),
});

const tierEntriesArraySchema = z
  .array(tierEntryInputSchema)
  .max(200, "A tier list cannot contain more than 200 entries")
  .refine(
    (entries) =>
      new Set(entries.map((entry) => entry.item_id)).size === entries.length,
    {
      message: "Duplicate item_id entries are not allowed in the same tier list.",
    },
  );

export const updateTierEntriesBodySchema = z.union([
  z.object({
    entries: tierEntriesArraySchema,
  }),
  tierEntriesArraySchema.transform((entries) => ({ entries })),
]);

export type CreateTierListBody = z.infer<typeof createTierListBodySchema>;
export type UpdateTierListTitleBody = z.infer<
  typeof updateTierListTitleBodySchema
>;
export type TierListFolderParam = z.infer<typeof tierListFolderParamSchema>;
export type TierListIdParam = z.infer<typeof tierListIdParamSchema>;
export type TierEntryInput = z.infer<typeof tierEntryInputSchema>;
export type UpdateTierEntriesBody = z.infer<typeof updateTierEntriesBodySchema>;
