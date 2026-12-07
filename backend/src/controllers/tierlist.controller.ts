import type { Request, Response } from "express";
import { ActivityActionType } from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type {
  CreateTierListBody,
  TierListFolderParam,
  TierListIdParam,
  UpdateTierEntriesBody,
  UpdateTierListTitleBody,
} from "../schemas/tierlist.schema";
import { AppError } from "../utils/appError";

async function assertTierListOwner(tierListId: string, userId: string) {
  const existingList = await prisma.tierList.findUnique({
    where: { id: tierListId },
    select: {
      id: true,
      user_id: true,
      folder_id: true,
    },
  });

  if (!existingList) {
    throw new AppError(404, "Tier list not found.", "TIER_LIST_NOT_FOUND");
  }

  if (existingList.user_id !== userId) {
    throw new AppError(
      403,
      "You do not have permission to modify this tier list.",
      "FORBIDDEN",
    );
  }

  return existingList;
}

/**
 * Handles POST /api/tierlists to create a new empty Tier List inside a Folder.
 */
export async function createTierListHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<CreateTierListBody>(res);

  const folder = await prisma.folder.findUnique({
    where: { id: body.folder_id },
    select: { id: true },
  });

  if (!folder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  const tierList = await prisma.tierList.create({
    data: {
      user_id: currentUser.id,
      folder_id: body.folder_id,
      title: body.title,
    },
    include: {
      user: {
        select: { id: true, username: true },
      },
      folder: {
        select: { id: true, name: true, slug: true },
      },
      _count: {
        select: { entries: true },
      },
    },
  });

  await prisma.activity.create({
    data: {
      user_id: currentUser.id,
      action_type: ActivityActionType.CREATED_TIERLIST,
      tier_list_id: tierList.id,
    },
  });

  res.status(201).json({ data: tierList });
}

/**
 * Handles GET /api/tierlists/:folderId, returning folder tier lists sorted newest-first
 * with author info, folder info, and up to 4 thumbnail entries.
 */
export async function getTierListsByFolderHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<unknown, unknown, TierListFolderParam>(res);

  const tierLists = await prisma.tierList.findMany({
    where: { folder_id: params.folderId },
    orderBy: [{ created_at: "desc" }, { id: "asc" }],
    include: {
      user: {
        select: { id: true, username: true },
      },
      folder: {
        select: { id: true, name: true, slug: true },
      },
      _count: {
        select: { entries: true },
      },
      entries: {
        take: 4,
        orderBy: [{ tier_rank: "asc" }, { created_at: "asc" }],
        include: {
          item: {
            select: {
              id: true,
              title: true,
              cover_image_url: true,
              folder_id: true,
            },
          },
        },
      },
    },
  });

  res.status(200).json({ data: tierLists });
}

/**
 * Handles GET /api/tierlists/list/:id, returning full tier list details and nested items.
 */
export async function getTierListByIdHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<unknown, unknown, TierListIdParam>(res);

  const tierList = await prisma.tierList.findUnique({
    where: { id: params.id },
    include: {
      user: {
        select: { id: true, username: true },
      },
      folder: {
        select: { id: true, name: true, slug: true },
      },
      entries: {
        orderBy: [{ tier_rank: "asc" }, { created_at: "asc" }],
        include: {
          item: {
            select: {
              id: true,
              title: true,
              cover_image_url: true,
              folder_id: true,
              release_date: true,
            },
          },
        },
      },
    },
  });

  if (!tierList) {
    throw new AppError(404, "Tier list not found.", "TIER_LIST_NOT_FOUND");
  }

  res.status(200).json({ data: tierList });
}

/**
 * Handles PUT /api/tierlists/list/:id/entries, atomically replacing all entries
 * inside a Prisma transaction after verifying list ownership.
 */
export async function updateTierListEntriesHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    UpdateTierEntriesBody,
    unknown,
    TierListIdParam
  >(res);

  const existingList = await assertTierListOwner(params.id, currentUser.id);

  const updatedList = await prisma.$transaction(async (tx) => {
    if (body.entries.length > 0) {
      const requestedItemIds = body.entries.map((entry) => entry.item_id);
      const foundItems = await tx.item.findMany({
        where: { id: { in: requestedItemIds } },
        select: { id: true, folder_id: true },
      });

      if (foundItems.length !== requestedItemIds.length) {
        throw new AppError(
          400,
          "One or more referenced items do not exist.",
          "INVALID_ITEM_REFERENCE",
        );
      }

      const mismatchedFolder = foundItems.some(
        (item) => item.folder_id !== existingList.folder_id,
      );
      if (mismatchedFolder) {
        throw new AppError(
          400,
          "All items in this tier list must belong to the list's folder.",
          "FOLDER_MISMATCH",
        );
      }
    }

    await tx.tierEntry.deleteMany({
      where: { tier_list_id: existingList.id },
    });

    if (body.entries.length > 0) {
      await tx.tierEntry.createMany({
        data: body.entries.map((entry) => ({
          tier_list_id: existingList.id,
          item_id: entry.item_id,
          tier_rank: entry.tier_rank,
        })),
      });
    }

    return tx.tierList.findUniqueOrThrow({
      where: { id: existingList.id },
      include: {
        user: {
          select: { id: true, username: true },
        },
        folder: {
          select: { id: true, name: true, slug: true },
        },
        entries: {
          orderBy: [{ tier_rank: "asc" }, { created_at: "asc" }],
          include: {
            item: {
              select: {
                id: true,
                title: true,
                cover_image_url: true,
                folder_id: true,
                release_date: true,
              },
            },
          },
        },
      },
    });
  });

  res.status(200).json({ data: updatedList });
}

/**
 * Handles PUT /api/tierlists/list/:id to update the title of an owned Tier List.
 */
export async function updateTierListTitleHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    UpdateTierListTitleBody,
    unknown,
    TierListIdParam
  >(res);

  const existingList = await assertTierListOwner(params.id, currentUser.id);

  const updatedList = await prisma.tierList.update({
    where: { id: existingList.id },
    data: { title: body.title },
    include: {
      user: {
        select: { id: true, username: true },
      },
      folder: {
        select: { id: true, name: true, slug: true },
      },
      entries: {
        orderBy: [{ tier_rank: "asc" }, { created_at: "asc" }],
        include: {
          item: {
            select: {
              id: true,
              title: true,
              cover_image_url: true,
              folder_id: true,
              release_date: true,
            },
          },
        },
      },
    },
  });

  res.status(200).json({ data: updatedList });
}

/**
 * Handles DELETE /api/tierlists/list/:id to delete an owned Tier List and its cascaded entries.
 */
export async function deleteTierListHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, TierListIdParam>(res);

  const existingList = await assertTierListOwner(params.id, currentUser.id);

  await prisma.tierList.delete({
    where: { id: existingList.id },
  });

  res.status(200).json({ data: { id: existingList.id } });
}
