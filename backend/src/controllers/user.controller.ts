import type { Request, Response } from "express";
import {
  FriendshipStatus,
  ProfileVisibility,
} from "../generated/prisma/client";
import {
  getAuthenticatedUser,
  getOptionalAuthenticatedUser,
} from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type {
  GetUserItemsQuery,
  UpdateSettingsBody,
  UpdateThemeBody,
  UserUsernameParam,
} from "../schemas/user.schema";
import { AppError } from "../utils/appError";

const SAFE_ME_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  theme: true,
  custom_bg_url: true,
  avatar_url: true,
  bio: true,
  profile_visibility: true,
  color_theme: true,
  bg_theme: true,
  default_layout: true,
  created_at: true,
  updated_at: true,
} as const;

async function assertCanViewProfile(
  targetUserId: string,
  visibility: ProfileVisibility,
  viewerId?: string,
): Promise<void> {
  if (viewerId === targetUserId) return;

  if (visibility === ProfileVisibility.PRIVATE) {
    throw new AppError(403, "This profile is private.", "PROFILE_PRIVATE");
  }

  if (visibility === ProfileVisibility.FRIENDS_ONLY) {
    if (!viewerId) {
      throw new AppError(
        403,
        "This profile is visible to friends only.",
        "PROFILE_FRIENDS_ONLY",
      );
    }

    const acceptedFriendship = await prisma.friendship.findFirst({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requester_id: targetUserId, addressee_id: viewerId },
          { requester_id: viewerId, addressee_id: targetUserId },
        ],
      },
      select: { id: true },
    });

    if (!acceptedFriendship) {
      throw new AppError(
        403,
        "This profile is visible to friends only.",
        "PROFILE_FRIENDS_ONLY",
      );
    }
  }
}

/**
 * Handles GET /api/users/me, returning the authenticated user's profile and preferences.
 * Never exposes password_hash.
 */
export async function getMyProfileHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);

  const user = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: SAFE_ME_USER_SELECT,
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
    select: SAFE_ME_USER_SELECT,
  });

  res.status(200).json({ data: updatedUser });
}

/**
 * Handles PUT /api/users/me/settings, updating profile, appearance, layout, and privacy preferences.
 */
export async function updateMySettingsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<UpdateSettingsBody>(res);

  const updatedUser = await prisma.user.update({
    where: { id: currentUser.id },
    data: {
      ...(body.theme !== undefined ? { theme: body.theme } : {}),
      ...(body.custom_bg_url !== undefined
        ? { custom_bg_url: body.custom_bg_url }
        : {}),
      ...(body.avatar_url !== undefined ? { avatar_url: body.avatar_url } : {}),
      ...(body.bio !== undefined ? { bio: body.bio } : {}),
      ...(body.profile_visibility !== undefined
        ? { profile_visibility: body.profile_visibility }
        : {}),
      ...(body.color_theme !== undefined
        ? { color_theme: body.color_theme }
        : {}),
      ...(body.bg_theme !== undefined ? { bg_theme: body.bg_theme } : {}),
      ...(body.default_layout !== undefined
        ? { default_layout: body.default_layout }
        : {}),
    },
    select: SAFE_ME_USER_SELECT,
  });

  res.status(200).json({ data: updatedUser });
}

/**
 * Handles GET /api/users/:username, enforcing privacy visibility and returning public details + stats.
 * Never exposes email or password_hash.
 */
export async function getUserProfileHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<unknown, unknown, UserUsernameParam>(res);
  const viewer = getOptionalAuthenticatedUser(res);

  const user = await prisma.user.findUnique({
    where: { username: params.username },
    select: {
      id: true,
      username: true,
      avatar_url: true,
      bio: true,
      profile_visibility: true,
      created_at: true,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found.", "USER_NOT_FOUND");
  }

  await assertCanViewProfile(user.id, user.profile_visibility, viewer?.id);

  const [reviewAggregation, statusGroups, ratingGroups] = await Promise.all([
    prisma.review.aggregate({
      where: { user_id: user.id },
      _count: { id: true },
      _avg: { rating: true },
    }),
    prisma.itemStatus.groupBy({
      by: ["status"],
      where: { user_id: user.id },
      _count: { _all: true },
    }),
    prisma.review.groupBy({
      by: ["rating"],
      where: { user_id: user.id },
      _count: { _all: true },
      orderBy: { rating: "asc" },
    }),
  ]);

  const rawAvg = reviewAggregation._avg.rating;
  const averageRatingGiven =
    rawAvg !== null ? Math.round(rawAvg * 100) / 100 : null;

  const statusDistribution = statusGroups.map((entry) => ({
    status: entry.status,
    count: entry._count._all,
  }));

  const ratingDistribution = ratingGroups.map((entry) => ({
    rating: entry.rating,
    count: entry._count._all,
  }));

  res.status(200).json({
    data: {
      id: user.id,
      username: user.username,
      avatar_url: user.avatar_url,
      bio: user.bio,
      profile_visibility: user.profile_visibility,
      created_at: user.created_at,
      stats: {
        total_reviews: reviewAggregation._count.id,
        average_rating_given: averageRatingGiven,
        status_distribution: statusDistribution,
        rating_distribution: ratingDistribution,
      },
    },
  });
}

/**
 * Handles GET /api/users/:username/items, returning items matching a user's tracking
 * status or review rating while enforcing profile and folder visibility rules.
 */
export async function getUserItemsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params, query } = getValidated<
    unknown,
    GetUserItemsQuery,
    UserUsernameParam
  >(res);
  const viewer = getOptionalAuthenticatedUser(res);

  const user = await prisma.user.findUnique({
    where: { username: params.username },
    select: {
      id: true,
      profile_visibility: true,
    },
  });

  if (!user) {
    throw new AppError(404, "User not found.", "USER_NOT_FOUND");
  }

  await assertCanViewProfile(user.id, user.profile_visibility, viewer?.id);

  const folderVisibilityWhere =
    viewer?.id === user.id
      ? undefined
      : viewer
        ? {
            OR: [
              { is_public: true },
              { user_id: viewer.id },
              { collaborators: { some: { user_id: viewer.id } } },
            ],
          }
        : { is_public: true };

  if (query.status !== undefined) {
    const statusRows = await prisma.itemStatus.findMany({
      where: {
        user_id: user.id,
        status: query.status,
        ...(folderVisibilityWhere
          ? { item: { folder: folderVisibilityWhere } }
          : {}),
      },
      orderBy: [{ updated_at: "desc" }, { id: "asc" }],
      select: {
        status: true,
        item: {
          select: {
            id: true,
            title: true,
            cover_image_url: true,
            folder: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    });

    res.status(200).json({ data: statusRows });
    return;
  }

  const reviewRows = await prisma.review.findMany({
    where: {
      user_id: user.id,
      rating: query.rating,
      ...(folderVisibilityWhere
        ? { item: { folder: folderVisibilityWhere } }
        : {}),
    },
    orderBy: [{ updated_at: "desc" }, { id: "asc" }],
    select: {
      rating: true,
      text: true,
      item: {
        select: {
          id: true,
          title: true,
          cover_image_url: true,
          folder: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
    },
  });

  res.status(200).json({
    data: reviewRows.map((row) => ({
      rating: row.rating,
      review_text: row.text,
      item: row.item,
    })),
  });
}
