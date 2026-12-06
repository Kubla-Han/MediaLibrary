import type { Request, Response } from "express";
import { FriendshipStatus } from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type {
  AcceptFriendRequestParam,
  SendFriendRequestBody,
} from "../schemas/friend.schema";
import { AppError } from "../utils/appError";

export interface FriendUserSummary {
  id: string;
  username: string;
}

/**
 * Handles POST /api/friends/request to create a PENDING friendship request.
 * Prevents self-requests and duplicate requests in either direction.
 */
export async function sendFriendRequestHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<SendFriendRequestBody>(res);

  if (body.addressee_id === currentUser.id) {
    throw new AppError(
      400,
      "You cannot send a friend request to yourself.",
      "SELF_FRIEND_REQUEST",
    );
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: body.addressee_id },
    select: { id: true },
  });

  if (!targetUser) {
    throw new AppError(404, "Target user not found.", "USER_NOT_FOUND");
  }

  const existingFriendship = await prisma.friendship.findFirst({
    where: {
      OR: [
        {
          requester_id: currentUser.id,
          addressee_id: body.addressee_id,
        },
        {
          requester_id: body.addressee_id,
          addressee_id: currentUser.id,
        },
      ],
    },
  });

  if (existingFriendship) {
    if (existingFriendship.status === FriendshipStatus.ACCEPTED) {
      throw new AppError(
        409,
        "You are already friends with this user.",
        "ALREADY_FRIENDS",
      );
    }

    throw new AppError(
      409,
      "A pending friend request already exists between you and this user.",
      "FRIEND_REQUEST_EXISTS",
    );
  }

  const friendship = await prisma.friendship.create({
    data: {
      requester_id: currentUser.id,
      addressee_id: body.addressee_id,
      status: FriendshipStatus.PENDING,
    },
    include: {
      addressee: {
        select: { id: true, username: true },
      },
    },
  });

  res.status(201).json({ data: friendship });
}

/**
 * Handles PUT /api/friends/accept/:id so only the addressee can accept a request.
 */
export async function acceptFriendRequestHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, AcceptFriendRequestParam>(
    res,
  );

  const friendship = await prisma.friendship.findUnique({
    where: { id: params.id },
  });

  if (!friendship) {
    throw new AppError(404, "Friend request not found.", "FRIENDSHIP_NOT_FOUND");
  }

  if (friendship.addressee_id !== currentUser.id) {
    throw new AppError(
      403,
      "Only the recipient can accept this friend request.",
      "FORBIDDEN",
    );
  }

  if (friendship.status === FriendshipStatus.ACCEPTED) {
    throw new AppError(
      409,
      "This friend request has already been accepted.",
      "ALREADY_ACCEPTED",
    );
  }

  const updated = await prisma.friendship.update({
    where: { id: friendship.id },
    data: { status: FriendshipStatus.ACCEPTED },
    include: {
      requester: {
        select: { id: true, username: true },
      },
      addressee: {
        select: { id: true, username: true },
      },
    },
  });

  res.status(200).json({ data: updated });
}

/**
 * Handles GET /api/friends, merging accepted sentFriendRequests and receivedFriendRequests.
 */
export async function getFriendsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);

  const userWithFriends = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: {
      sentFriendRequests: {
        where: { status: FriendshipStatus.ACCEPTED },
        select: {
          addressee: {
            select: { id: true, username: true },
          },
        },
      },
      receivedFriendRequests: {
        where: { status: FriendshipStatus.ACCEPTED },
        select: {
          requester: {
            select: { id: true, username: true },
          },
        },
      },
    },
  });

  if (!userWithFriends) {
    throw new AppError(404, "Authenticated user not found.", "USER_NOT_FOUND");
  }

  const friendMap = new Map<string, FriendUserSummary>();

  for (const sent of userWithFriends.sentFriendRequests) {
    friendMap.set(sent.addressee.id, sent.addressee);
  }

  for (const received of userWithFriends.receivedFriendRequests) {
    friendMap.set(received.requester.id, received.requester);
  }

  const friends = Array.from(friendMap.values()).sort((a, b) =>
    a.username.localeCompare(b.username),
  );

  res.status(200).json({ data: friends });
}

/**
 * Handles GET /api/friends/requests, listing PENDING incoming friend requests.
 */
export async function getPendingFriendRequestsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);

  const pendingRequests = await prisma.friendship.findMany({
    where: {
      addressee_id: currentUser.id,
      status: FriendshipStatus.PENDING,
    },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      status: true,
      created_at: true,
      requester: {
        select: { id: true, username: true },
      },
    },
  });

  res.status(200).json({ data: pendingRequests });
}
