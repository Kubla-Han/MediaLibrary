import type { Request, Response } from "express";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type {
  UpdateThemeBody,
  UserUsernameParam,
} from "../schemas/user.schema";
import { AppError } from "../utils/appError";

/**
 * Handles GET /api/users/me, returning the authenticated user's profile and theme preferences.
 * Never exposes password_hash.
 */
export async function getMyProfileHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);

  const user = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: {
      id: true,
      username: true,
      email: true,
      theme: true,
      custom_bg_url: true,
      created_at: true,
      updated_at: true,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found.", "USER_NOT_FOUND");
  }

  res.status(200).json({ data: user });
}

/**
 * Handles PUT /api/users/me/theme, updating the authenticated user's theme and custom background URL.
 */
export async function updateMyThemeHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<UpdateThemeBody>(res);

  const updatedUser = await prisma.user.update({
    where: { id: currentUser.id },
    data: {
      theme: body.theme,
      ...(body.custom_bg_url !== undefined
        ? { custom_bg_url: body.custom_bg_url }
        : {}),
    },
    select: {
      id: true,
      username: true,
      email: true,
      theme: true,
      custom_bg_url: true,
      created_at: true,
      updated_at: true,
    },
  });

  res.status(200).json({ data: updatedUser });
}

/**
 * Handles GET /api/users/:username, returning public profile details and review stats.
 * Never exposes email or password_hash.
 */
export async function getUserProfileHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<unknown, unknown, UserUsernameParam>(res);

  const user = await prisma.user.findUnique({
    where: { username: params.username },
    select: {
      id: true,
      username: true,
      created_at: true,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found.", "USER_NOT_FOUND");
  }

  const reviewAggregation = await prisma.review.aggregate({
    where: { user_id: user.id },
    _count: { id: true },
    _avg: { rating: true },
  });

  const rawAvg = reviewAggregation._avg.rating;
  const averageRatingGiven =
    rawAvg !== null ? Math.round(rawAvg * 100) / 100 : null;

  res.status(200).json({
    data: {
      id: user.id,
      username: user.username,
      created_at: user.created_at,
      stats: {
        total_reviews: reviewAggregation._count.id,
        average_rating_given: averageRatingGiven,
      },
    },
  });
}
