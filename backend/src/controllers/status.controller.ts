import type { Request, Response } from "express";
import { ActivityActionType } from "../generated/prisma/client";
import { getAuthenticatedUser } from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import { prisma } from "../prisma/client";
import type { ItemIdParam } from "../schemas/item.schema";
import type { UpsertItemStatusBody } from "../schemas/status.schema";
import { AppError } from "../utils/appError";

async function ensureItemExists(itemId: string): Promise<void> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true },
  });

  if (!item) {
    throw new AppError(404, "Item not found.", "ITEM_NOT_FOUND");
  }
}

/**
 * Handles PUT /api/items/:id/status to upsert the authenticated user's tracking status.
 */
export async function upsertItemStatusHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params, body } = getValidated<
    UpsertItemStatusBody,
    unknown,
    ItemIdParam
  >(res);

  await ensureItemExists(params.id);

  const itemStatus = await prisma.itemStatus.upsert({
    where: {
      user_id_item_id: {
        user_id: currentUser.id,
        item_id: params.id,
      },
    },
    create: {
      user_id: currentUser.id,
      item_id: params.id,
      status: body.status,
    },
    update: {
      status: body.status,
    },
  });

  await prisma.activity.create({
    data: {
      user_id: currentUser.id,
      action_type: ActivityActionType.CHANGED_STATUS,
      item_id: params.id,
    },
  });

  res.status(200).json({ data: itemStatus });
}

/**
 * Handles DELETE /api/items/:id/status to clear the authenticated user's tracking status.
 */
export async function deleteItemStatusHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { params } = getValidated<unknown, unknown, ItemIdParam>(res);

  await ensureItemExists(params.id);

  await prisma.itemStatus.deleteMany({
    where: {
      user_id: currentUser.id,
      item_id: params.id,
    },
  });

  res.status(200).json({ data: { item_id: params.id, user_status: null } });
}
