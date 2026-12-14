import { z } from "zod";
import { trackingStatusEnumSchema } from "./status.schema";

export const COLOR_THEMES = ["indigo", "emerald", "amber", "rose"] as const;
export const BG_THEMES = [
  "slate",
  "mocha",
  "sage",
  "lavender",
  "dusty-blue",
] as const;
export const PROFILE_VISIBILITIES = [
  "PUBLIC",
  "FRIENDS_ONLY",
  "PRIVATE",
] as const;
export const VIEW_LAYOUTS = ["GRID", "LIST"] as const;

const uploadedOrHttpUrlSchema = z
  .string()
  .trim()
  .min(1, "URL cannot be empty")
  .max(2048, "URL cannot exceed 2048 characters")
  .refine(
    (val) =>
      val.startsWith("/uploads/") ||
      val.startsWith("http://") ||
      val.startsWith("https://"),
    "URL must be a valid /uploads/ path or http(s) URL",
  );

export const userUsernameParamSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username is required")
    .max(50, "Username cannot exceed 50 characters"),
});

export const getUserItemsQuerySchema = z
  .object({
    status: trackingStatusEnumSchema.optional(),
    rating: z.coerce
      .number()
      .int("Rating must be an integer")
      .min(1, "Rating must be at least 1")
      .max(10, "Rating cannot exceed 10")
      .optional(),
  })
  .refine(
    (val) => val.status !== undefined || val.rating !== undefined,
    "At least one of 'status' or 'rating' query parameter is required",
  );

export const updateThemeBodySchema = z.object({
  theme: z
    .string()
    .trim()
    .min(1, "Theme is required")
    .max(50, "Theme cannot exceed 50 characters"),
  custom_bg_url: z.union([z.null(), uploadedOrHttpUrlSchema]).optional(),
});

export const updateSettingsBodySchema = z.object({
  theme: z
    .enum(["dark", "light"], {
      error: "Theme must be 'dark' or 'light'",
    })
    .optional(),
  custom_bg_url: z.union([z.null(), uploadedOrHttpUrlSchema]).optional(),
  avatar_url: z.union([z.null(), uploadedOrHttpUrlSchema]).optional(),
  bio: z
    .string()
    .trim()
    .max(500, "Bio cannot exceed 500 characters")
    .optional(),
  profile_visibility: z
    .enum(PROFILE_VISIBILITIES, {
      error: "Visibility must be PUBLIC, FRIENDS_ONLY, or PRIVATE",
    })
    .optional(),
  color_theme: z
    .enum(COLOR_THEMES, {
      error: "Color theme must be one of: indigo, emerald, amber, rose",
    })
    .optional(),
  bg_theme: z
    .enum(BG_THEMES, {
      error:
        "Background theme must be one of: slate, mocha, sage, lavender, dusty-blue",
    })
    .optional(),
  default_layout: z
    .enum(VIEW_LAYOUTS, {
      error: "Default layout must be GRID or LIST",
    })
    .optional(),
});

export type UserUsernameParam = z.infer<typeof userUsernameParamSchema>;
export type GetUserItemsQuery = z.infer<typeof getUserItemsQuerySchema>;
export type UpdateThemeBody = z.infer<typeof updateThemeBodySchema>;
export type UpdateSettingsBody = z.infer<typeof updateSettingsBodySchema>;
