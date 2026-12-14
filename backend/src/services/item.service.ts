import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../prisma/client";
import type { CreateItemBody, GetItemsQuery } from "../schemas/item.schema";
import { AppError } from "../utils/appError";

export interface PaginatedItemsResult {
  data: unknown[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

/**
 * Fetches a paginated list of media items, optionally filtered by folder_id
 * and case-insensitive title search. Includes `user_status` when `currentUserId` is provided.
 */
export async function listItems(
  query: GetItemsQuery,
  currentUserId?: string,
): Promise<PaginatedItemsResult> {
  const { folder_id, search, page, limit } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.ItemWhereInput = {
    ...(folder_id ? { folder_id } : {}),
    ...(search
      ? {
          title: {
            contains: search,
            mode: "insensitive",
          },
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.item.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ position: "asc" }, { created_at: "desc" }, { id: "asc" }],
      include: {
        folder: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        ...(currentUserId
          ? {
              itemStatuses: {
                where: { user_id: currentUserId },
                take: 1,
              },
            }
          : {}),
      },
    }),
    prisma.item.count({ where }),
  ]);

  const enrichedItems = items.map((item) => {
    const maybeStatuses = (
      item as typeof item & { itemStatuses?: unknown[] }
    ).itemStatuses;
    const { itemStatuses: _ignored, ...rest } = item as typeof item & {
      itemStatuses?: unknown[];
    };
    return {
      ...rest,
      user_status: maybeStatuses?.[0] ?? null,
    };
  });

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    data: enrichedItems,
    meta: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

/**
 * Fetches a single media item by UUID along with its folder, average rating,
 * latest 5 reviews, and optional current user's tracking status.
 */
export async function getItemById(id: string, currentUserId?: string) {
  const [item, ratingStats] = await prisma.$transaction([
    prisma.item.findUnique({
      where: { id },
      include: {
        folder: {
          select: {
            id: true,
            name: true,
            slug: true,
            is_public: true,
          },
        },
        reviews: {
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          take: 5,
          include: {
            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        },
      },
    }),
    prisma.review.aggregate({
      where: { item_id: id },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

  if (!item) {
    throw new AppError(404, "Item not found.", "ITEM_NOT_FOUND");
  }

  const userStatus = currentUserId
    ? await prisma.itemStatus.findUnique({
        where: {
          user_id_item_id: {
            user_id: currentUserId,
            item_id: id,
          },
        },
      })
    : null;

  const rawAvg = ratingStats._avg.rating;
  const average_rating =
    rawAvg !== null ? Math.round(rawAvg * 100) / 100 : null;

  return {
    ...item,
    average_rating,
    review_count: ratingStats._count.rating,
    user_status: userStatus,
  };
}

/**
 * Creates a new media item inside the specified Folder (owner or collaborator only).
 */
export async function createItem(input: CreateItemBody, currentUserId: string) {
  const folder = await prisma.folder.findUnique({
    where: { id: input.folder_id },
    select: {
      id: true,
      user_id: true,
      collaborators: {
        where: { user_id: currentUserId },
        select: { id: true },
      },
    },
  });

  if (!folder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  if (folder.user_id !== currentUserId && folder.collaborators.length === 0) {
    throw new AppError(
      403,
      "Only the folder owner or collaborators can add items to this folder.",
      "FORBIDDEN",
    );
  }

  const maxPositionAgg = await prisma.item.aggregate({
    where: { folder_id: input.folder_id },
    _max: { position: true },
  });

  const nextPosition = (maxPositionAgg._max.position ?? -1) + 1;

  return prisma.item.create({
    data: {
      title: input.title,
      description: input.description ?? null,
      release_date: input.release_date ?? null,
      cover_image_url: input.cover_image_url ?? null,
      position: nextPosition,
      folder_id: input.folder_id,
    },
    include: {
      folder: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  });
}
