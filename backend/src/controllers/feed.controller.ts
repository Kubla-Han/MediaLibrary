import type { Request, Response } from "express";
import {
  ActivityActionType,
  FriendshipStatus,
  ProfileVisibility,
} from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { prisma } from "../prisma/client";

const FEED_LIMIT = 50;

function pairKey(userId: string, itemId: string): string {
  return `${userId}:${itemId}`;
}

/**
 * Handles GET /api/feed, returning recent activities for the authenticated user
 * and all accepted friends ordered newest-first.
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

  const enriched = activities.map((activity) => {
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
    };
  });

  res.status(200).json({ data: enriched });
}
