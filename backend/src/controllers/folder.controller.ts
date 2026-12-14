import type { Request, Response } from "express";
import {
  getAuthenticatedUser,
  getOptionalAuthenticatedUser,
} from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import {
  type AddCollaboratorBody,
  type CreateFolderBody,
  type FolderCollaboratorParams,
  type FolderIdParam,
  type FolderSlugParam,
  type ReorderFolderItemsBody,
  slugifyFolderName,
  type UpdateFolderBody,
} from "../schemas/folder.schema";
import { AppError } from "../utils/appError";

const FOLDER_INCLUDE = {
  user: {
    select: { id: true, username: true },
  },
  collaborators: {
    orderBy: { created_at: "asc" as const },
    select: {
      id: true,
      folder_id: true,
      user_id: true,
      created_at: true,
      user: {
        select: { id: true, username: true, avatar_url: true },
      },
    },
  },
  _count: {
    select: { items: true, tierLists: true },
  },
} as const;

async function assertFolderOwner(folderId: string, userId: string) {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId },
    select: {
      id: true,
      user_id: true,
      slug: true,
    },
  });

  if (!folder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  if (folder.user_id !== userId) {
    throw new AppError(
      403,
      "You do not have permission to modify this folder.",
      "FORBIDDEN",
    );
  }

  return folder;
}

async function assertFolderEditor(folderId: string, userId: string) {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId },
    select: {
      id: true,
      user_id: true,
      collaborators: {
        where: { user_id: userId },
        select: { id: true },
      },
    },
  });

  if (!folder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  if (folder.user_id !== userId && folder.collaborators.length === 0) {
    throw new AppError(
      403,
      "Only the folder owner or collaborators can edit items in this folder.",
      "FORBIDDEN",
    );
  }

  return folder;
}

/**
 * Handles POST /api/folders to create a custom folder for the authenticated user.
 */
export async function createFolderHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<CreateFolderBody>(res);

  const slug = slugifyFolderName(body.name);

  const existing = await prisma.folder.findUnique({
    where: {
      user_id_slug: {
        user_id: currentUser.id,
        slug,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      `You already have a folder with slug "${slug}".`,
      "FOLDER_ALREADY_EXISTS",
    );
  }

  const folder = await prisma.folder.create({
    data: {
      user_id: currentUser.id,
      name: body.name,
      slug,
      is_public: body.is_public,
    },
    include: FOLDER_INCLUDE,
  });

  res.status(201).json({ data: folder });
}

/**
 * Handles GET /api/folders, returning all public folders as well as any private
 * folders owned by or shared with the authenticated user.
 */
export async function getFoldersHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getOptionalAuthenticatedUser(res);

  const folders = await prisma.folder.findMany({
    where: currentUser
      ? {
          OR: [
            { is_public: true },
            { user_id: currentUser.id },
            { collaborators: { some: { user_id: currentUser.id } } },
          ],
        }
      : { is_public: true },
    orderBy: [{ created_at: "desc" }, { id: "asc" }],
    include: FOLDER_INCLUDE,
  });

  res.status(200).json({ data: folders });
}

/**
 * Handles GET /api/folders/:slug, returning a visible folder matching the slug.
 * Prefers the authenticated user's own folder, then collaborated folders, then public.
 */
export async function getFolderBySlugHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getOptionalAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, FolderSlugParam>(res);

  if (currentUser) {
    const ownFolder = await prisma.folder.findUnique({
      where: {
        user_id_slug: {
          user_id: currentUser.id,
          slug: params.slug,
        },
      },
      include: FOLDER_INCLUDE,
    });

    if (ownFolder) {
      res.status(200).json({ data: ownFolder });
      return;
    }

    const collaboratedFolder = await prisma.folder.findFirst({
      where: {
        slug: params.slug,
        collaborators: { some: { user_id: currentUser.id } },
      },
      orderBy: { created_at: "asc" },
      include: FOLDER_INCLUDE,
    });

    if (collaboratedFolder) {
      res.status(200).json({ data: collaboratedFolder });
      return;
    }
  }

  const publicFolder = await prisma.folder.findFirst({
    where: {
      slug: params.slug,
      is_public: true,
    },
    orderBy: { created_at: "asc" },
    include: FOLDER_INCLUDE,
  });

  if (!publicFolder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  res.status(200).json({ data: publicFolder });
}

/**
 * Handles PUT /api/folders/:id to rename an owned folder and regenerate its slug.
 */
export async function updateFolderHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    UpdateFolderBody,
    unknown,
    FolderIdParam
  >(res);

  const existingFolder = await assertFolderOwner(params.id, currentUser.id);
  const newSlug = slugifyFolderName(body.name);

  if (newSlug !== existingFolder.slug) {
    const conflict = await prisma.folder.findUnique({
      where: {
        user_id_slug: {
          user_id: currentUser.id,
          slug: newSlug,
        },
      },
      select: { id: true },
    });

    if (conflict && conflict.id !== existingFolder.id) {
      throw new AppError(
        409,
        `You already have a folder with slug "${newSlug}".`,
        "FOLDER_ALREADY_EXISTS",
      );
    }
  }

  const updatedFolder = await prisma.folder.update({
    where: { id: existingFolder.id },
    data: {
      name: body.name,
      slug: newSlug,
      ...(body.is_public !== undefined ? { is_public: body.is_public } : {}),
    },
    include: FOLDER_INCLUDE,
  });

  res.status(200).json({ data: updatedFolder });
}

/**
 * Handles DELETE /api/folders/:id to delete an owned folder (cascading items and tier lists).
 */
export async function deleteFolderHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, FolderIdParam>(res);

  const existingFolder = await assertFolderOwner(params.id, currentUser.id);

  await prisma.folder.delete({
    where: { id: existingFolder.id },
  });

  res.status(200).json({ data: { id: existingFolder.id } });
}

/**
 * Handles POST /api/folders/:id/collaborators (owner only) to add a user by username.
 */
export async function addCollaboratorHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    AddCollaboratorBody,
    unknown,
    FolderIdParam
  >(res);

  const folder = await assertFolderOwner(params.id, currentUser.id);

  const targetUser = await prisma.user.findUnique({
    where: { username: body.username },
    select: { id: true, username: true, avatar_url: true },
  });

  if (!targetUser) {
    throw new AppError(
      404,
      `User "${body.username}" not found.`,
      "USER_NOT_FOUND",
    );
  }

  if (targetUser.id === folder.user_id) {
    throw new AppError(
      400,
      "Folder owner cannot be added as a collaborator.",
      "CANNOT_ADD_OWNER",
    );
  }

  const existingCollab = await prisma.folderCollaborator.findUnique({
    where: {
      folder_id_user_id: {
        folder_id: folder.id,
        user_id: targetUser.id,
      },
    },
    select: { id: true },
  });

  if (existingCollab) {
    throw new AppError(
      409,
      `${targetUser.username} is already a collaborator on this folder.`,
      "COLLABORATOR_ALREADY_EXISTS",
    );
  }

  const collaborator = await prisma.folderCollaborator.create({
    data: {
      folder_id: folder.id,
      user_id: targetUser.id,
    },
    select: {
      id: true,
      folder_id: true,
      user_id: true,
      created_at: true,
      user: {
        select: { id: true, username: true, avatar_url: true },
      },
    },
  });

  res.status(201).json({ data: collaborator });
}

/**
 * Handles DELETE /api/folders/:id/collaborators/:userId.
 * Allows the folder owner to remove any collaborator, or a collaborator to leave the folder.
 */
export async function removeCollaboratorHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, FolderCollaboratorParams>(
    res,
  );

  const folder = await prisma.folder.findUnique({
    where: { id: params.id },
    select: { id: true, user_id: true },
  });

  if (!folder) {
    throw new AppError(404, "Folder not found.", "FOLDER_NOT_FOUND");
  }

  const isOwner = currentUser.id === folder.user_id;
  const isSelf = currentUser.id === params.userId;

  if (!isOwner && !isSelf) {
    throw new AppError(
      403,
      "Only the folder owner or the collaborator themselves can remove access.",
      "FORBIDDEN",
    );
  }

  const deleted = await prisma.folderCollaborator.deleteMany({
    where: {
      folder_id: params.id,
      user_id: params.userId,
    },
  });

  if (deleted.count === 0) {
    throw new AppError(
      404,
      "Collaborator record not found for this folder.",
      "COLLABORATOR_NOT_FOUND",
    );
  }

  res.status(200).json({
    data: {
      folder_id: params.id,
      user_id: params.userId,
    },
  });
}

/**
 * Handles PUT /api/folders/:id/reorder (owner or collaborator) to persist item positions.
 */
export async function reorderFolderItemsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    ReorderFolderItemsBody,
    unknown,
    FolderIdParam
  >(res);

  await assertFolderEditor(params.id, currentUser.id);

  const matchingItems = await prisma.item.findMany({
    where: {
      folder_id: params.id,
      id: { in: body.item_ids },
    },
    select: { id: true },
  });

  if (matchingItems.length !== body.item_ids.length) {
    throw new AppError(
      400,
      "One or more items do not belong to this folder.",
      "ITEMS_NOT_IN_FOLDER",
    );
  }

  await prisma.$transaction(
    body.item_ids.map((itemId, index) =>
      prisma.item.update({
        where: { id: itemId },
        data: { position: index },
      }),
    ),
  );

  res.status(200).json({
    data: {
      folder_id: params.id,
      item_ids: body.item_ids,
    },
  });
}
