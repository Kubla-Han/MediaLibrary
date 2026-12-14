import type { Request, Response } from "express";
import {
  ActivityActionType,
  FriendshipStatus,
  ProfileVisibility,
} from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type {
  ActivityIdParam,
  CommentIdParam,
  CreateActivityCommentBody,
} from "../schemas/feed.schema";
import { AppError } from "../utils/appError";

const FEED_LIMIT = 50;

function pairKey(userId: string, itemId: string): string {
  return `${userId}:${itemId}`;
}

async function assertCanViewActivity(activityId: string, viewerId: string) {
  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    select: {
      id: true,
      user_id: true,
      user: {
        select: {
          id: true,
          profile_visibility: true,
        },
      },
    },
  });

  if (!activity) {
    throw new AppError(404, "Activity not found.", "ACTIVITY_NOT_FOUND");
  }

  if (activity.user_id === viewerId) {
    return activity;
  }

  if (activity.user.profile_visibility === ProfileVisibility.PRIVATE) {
    throw new AppError(
      403,
      "You do not have permission to interact with this activity.",
      "FORBIDDEN",
    );
  }

  const acceptedFriendship = await prisma.friendship.findFirst({
    where: {
      status: FriendshipStatus.ACCEPTED,
      OR: [
        { requester_id: viewerId, addressee_id: activity.user_id },
        { requester_id: activity.user_id, addressee_id: viewerId },
      ],
    },
    select: { id: true },
  });

  if (!acceptedFriendship) {
    throw new AppError(
      403,
      "You must be friends with this user to interact with their activity.",
      "FORBIDDEN",
    );
  }

  return activity;
}

/**
 * Handles GET /api/feed, returning recent activities for the authenticated user
 * and accepted non-private friends ordered newest-first, including likes and comments.
 */
export async function getFeedHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);

  const friendships = await prisma.friendship.findMany({
    where: {
      status: FriendshipStatus.ACCEPTED,
      OR: [
        { requester_id: currentUser.id },
        { addressee_id: currentUser.id },
      ],
    },
    select: {
      requester_id: true,
      requester: {
        select: { id: true, profile_visibility: true },
      },
      addressee: {
        select: { id: true, profile_visibility: true },
      },
    },
  });

  const visibleUserIds = new Set<string>([currentUser.id]);
  for (const friendship of friendships) {
    const friend =
      friendship.requester_id === currentUser.id
        ? friendship.addressee
        : friendship.requester;
    if (friend.profile_visibility !== ProfileVisibility.PRIVATE) {
      visibleUserIds.add(friend.id);
    }
  }

  const activities = await prisma.activity.findMany({
    where: {
      user_id: { in: Array.from(visibleUserIds) },
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: FEED_LIMIT,
    include: {
      user: {
        select: { id: true, username: true, avatar_url: true },
      },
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
      tierList: {
        select: {
          id: true,
          title: true,
          folder_id: true,
          folder: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
      _count: {
        select: { likes: true },
      },
      likes: {
        where: { user_id: currentUser.id },
        select: { id: true },
        take: 1,
      },
      comments: {
        orderBy: [{ created_at: "asc" }, { id: "asc" }],
        select: {
          id: true,
          text: true,
          created_at: true,
          user: {
            select: { id: true, username: true, avatar_url: true },
          },
        },
      },
    },
  });

  const reviewPairs = activities
    .filter(
      (activity): activity is typeof activity & { item_id: string } =>
        activity.action_type === ActivityActionType.REVIEWED_ITEM &&
        activity.item_id !== null,
    )
    .map((activity) => ({
      user_id: activity.user_id,
      item_id: activity.item_id,
    }));

  const statusPairs = activities
    .filter(
      (activity): activity is typeof activity & { item_id: string } =>
        activity.action_type === ActivityActionType.CHANGED_STATUS &&
        activity.item_id !== null,
    )
    .map((activity) => ({
      user_id: activity.user_id,
      item_id: activity.item_id,
    }));

  const [reviews, statuses] = await Promise.all([
    reviewPairs.length > 0
      ? prisma.review.findMany({
          where: { OR: reviewPairs },
          select: { user_id: true, item_id: true, rating: true, text: true },
        })
      : Promise.resolve([]),
    statusPairs.length > 0
      ? prisma.itemStatus.findMany({
          where: { OR: statusPairs },
          select: { user_id: true, item_id: true, status: true },
        })
      : Promise.resolve([]),
  ]);

  const reviewByPair = new Map<string, { rating: number; text: string | null }>();
  for (const review of reviews) {
    reviewByPair.set(pairKey(review.user_id, review.item_id), {
      rating: review.rating,
      text: review.text,
    });
  }

  const statusByPair = new Map<string, string>();
  for (const entry of statuses) {
    statusByPair.set(pairKey(entry.user_id, entry.item_id), entry.status);
  }

  const enriched = activities.map(
    ({ _count, likes, comments, ...activity }) => {
      const key = activity.item_id
        ? pairKey(activity.user_id, activity.item_id)
        : null;

      return {
        ...activity,
        review:
          activity.action_type === ActivityActionType.REVIEWED_ITEM && key
            ? (reviewByPair.get(key) ?? null)
            : null,
        item_status:
          activity.action_type === ActivityActionType.CHANGED_STATUS && key
            ? (statusByPair.get(key) ?? null)
            : null,
        like_count: _count.likes,
        liked_by_me: likes.length > 0,
        comments,
      };
    },
  );

  res.status(200).json({ data: enriched });
}

/**
 * Handles POST /api/feed/:activityId/like, toggling the current user's like on an activity.
 */
export async function toggleActivityLikeHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, ActivityIdParam>(res);

  await assertCanViewActivity(params.activityId, currentUser.id);

  const existingLike = await prisma.activityLike.findUnique({
    where: {
      activity_id_user_id: {
        activity_id: params.activityId,
        user_id: currentUser.id,
      },
    },
    select: { id: true },
  });

  let liked: boolean;
  if (existingLike) {
    await prisma.activityLike.delete({
      where: { id: existingLike.id },
    });
    liked = false;
  } else {
    await prisma.activityLike.create({
      data: {
        activity_id: params.activityId,
        user_id: currentUser.id,
      },
    });
    liked = true;
  }

  const likeCount = await prisma.activityLike.count({
    where: { activity_id: params.activityId },
  });

  res.status(200).json({
    data: {
      activity_id: params.activityId,
      liked,
      like_count: likeCount,
    },
  });
}

/**
 * Handles POST /api/feed/:activityId/comments to add a comment to a visible activity.
 */
export async function createActivityCommentHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    CreateActivityCommentBody,
    unknown,
    ActivityIdParam
  >(res);

  await assertCanViewActivity(params.activityId, currentUser.id);

  const comment = await prisma.activityComment.create({
    data: {
      activity_id: params.activityId,
      user_id: currentUser.id,
      text: body.text,
    },
    select: {
      id: true,
      text: true,
      created_at: true,
      user: {
        select: { id: true, username: true, avatar_url: true },
      },
    },
  });

  res.status(201).json({ data: comment });
}

/**
 * Handles DELETE /api/feed/comments/:commentId.
 * Allows either the comment author or the parent activity owner to delete the comment.
 */
export async function deleteActivityCommentHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, CommentIdParam>(res);

  const comment = await prisma.activityComment.findUnique({
    where: { id: params.commentId },
    select: {
      id: true,
      activity_id: true,
      user_id: true,
      activity: {
        select: { user_id: true },
      },
    },
  });

  if (!comment) {
    throw new AppError(404, "Comment not found.", "COMMENT_NOT_FOUND");
  }

  const isCommentAuthor = comment.user_id === currentUser.id;
  const isActivityOwner = comment.activity.user_id === currentUser.id;

  if (!isCommentAuthor && !isActivityOwner) {
    throw new AppError(
      403,
      "You do not have permission to delete this comment.",
      "FORBIDDEN",
    );
  }

  await prisma.activityComment.delete({
    where: { id: comment.id },
  });

  res.status(200).json({
    data: {
      id: comment.id,
      activity_id: comment.activity_id,
    },
  });
}
