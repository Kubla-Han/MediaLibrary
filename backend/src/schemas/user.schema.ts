import { z } from "zod";

export const userUsernameParamSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username is required")
    .max(50, "Username cannot exceed 50 characters"),
});

export const updateThemeBodySchema = z.object({
  theme: z
    .string()
    .trim()
    .min(1, "Theme is required")
    .max(50, "Theme cannot exceed 50 characters"),
  custom_bg_url: z
    .union([
      z.null(),
      z
        .string()
        .trim()
        .min(1, "custom_bg_url cannot be empty")
        .max(2048, "custom_bg_url cannot exceed 2048 characters")
        .refine(
          (val) =>
            val.startsWith("/uploads/") ||
            val.startsWith("http://") ||
            val.startsWith("https://"),
          "custom_bg_url must be a valid /uploads/ path or http(s) URL",
        ),
    ])
    .optional(),
});

export type UserUsernameParam = z.infer<typeof userUsernameParamSchema>;
export type UpdateThemeBody = z.infer<typeof updateThemeBodySchema>;
