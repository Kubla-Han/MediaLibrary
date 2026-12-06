import type { Request, Response } from "express";
import {
  getAuthenticatedUser,
  getOptionalAuthenticatedUser,
} from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import {
  type CreateFolderBody,
  type FolderIdParam,
  type FolderSlugParam,
  slugifyFolderName,
  type UpdateFolderBody,
} from "../schemas/folder.schema";
import { AppError } from "../utils/appError";

const FOLDER_INCLUDE = {
  user: {
    select: { id: true, username: true },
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
 * folders owned by the authenticated user.
 */
export async function getFoldersHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getOptionalAuthenticatedUser(res);

  const folders = await prisma.folder.findMany({
    where: currentUser
      ? {
          OR: [{ is_public: true }, { user_id: currentUser.id }],
        }
      : { is_public: true },
    orderBy: [{ created_at: "desc" }, { id: "asc" }],
    include: FOLDER_INCLUDE,
  });

  res.status(200).json({ data: folders });
}

/**
 * Handles GET /api/folders/:slug, returning a visible folder matching the slug.
 * Prefers the authenticated user's own folder if multiple users share the slug.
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
