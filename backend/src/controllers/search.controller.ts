import type { Request, Response } from "express";
import { ProfileVisibility } from "../generated/prisma/client";
import { getOptionalAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type { GlobalSearchQuery } from "../schemas/search.schema";

const SEARCH_CATEGORY_LIMIT = 5;

/**
 * Handles GET /api/search?q=..., searching Users, Folders, and Items
 * (respecting folder/profile visibility) and capping each group at 5 results.
 */
export async function globalSearchHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<unknown, GlobalSearchQuery>(res);
  const viewer = getOptionalAuthenticatedUser(res);
  const q = query.q;

  const folderAccessFilter = viewer
    ? {
        OR: [
          { is_public: true },
          { user_id: viewer.id },
          { collaborators: { some: { user_id: viewer.id } } },
        ],
      }
    : { is_public: true };

  const userVisibilityFilter = viewer
    ? {
        OR: [
          { profile_visibility: { not: ProfileVisibility.PRIVATE } },
          { id: viewer.id },
        ],
      }
    : { profile_visibility: { not: ProfileVisibility.PRIVATE } };

  const [users, folders, items] = await Promise.all([
    prisma.user.findMany({
      where: {
        username: { contains: q, mode: "insensitive" },
        ...userVisibilityFilter,
      },
      take: SEARCH_CATEGORY_LIMIT,
      orderBy: { username: "asc" },
      select: {
        id: true,
        username: true,
        avatar_url: true,
        profile_visibility: true,
      },
    }),
    prisma.folder.findMany({
      where: {
        name: { contains: q, mode: "insensitive" },
        ...folderAccessFilter,
      },
      take: SEARCH_CATEGORY_LIMIT,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        is_public: true,
        user: {
          select: { id: true, username: true },
        },
      },
    }),
    prisma.item.findMany({
      where: {
        title: { contains: q, mode: "insensitive" },
        folder: folderAccessFilter,
      },
      take: SEARCH_CATEGORY_LIMIT,
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        cover_image_url: true,
        release_date: true,
        folder: {
          select: { id: true, name: true, slug: true },
        },
      },
    }),
  ]);

  res.status(200).json({
    data: {
      users,
      folders,
      items,
    },
  });
}
