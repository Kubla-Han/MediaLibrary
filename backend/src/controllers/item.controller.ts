import type { Request, Response } from "express";
import {
  getAuthenticatedUser,
  getOptionalAuthenticatedUser,
} from "../middlewares/auth.middleware";
import { getValidated } from "../middlewares/validate";
import type {
  CreateItemBody,
  GetItemsQuery,
  ItemIdParam,
} from "../schemas/item.schema";
import {
  createItem,
  getItemById,
  listItems,
} from "../services/item.service";

/**
 * Handles GET /api/items with optional category filtering and pagination.
 */
export async function getItemsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { query } = getValidated<unknown, GetItemsQuery>(res);
  const currentUser = getOptionalAuthenticatedUser(res);
  const result = await listItems(query, currentUser?.id);
  res.status(200).json(result);
}

/**
 * Handles GET /api/items/:id, returning item details, average rating, and latest 5 reviews.
 */
export async function getItemByIdHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { params } = getValidated<unknown, unknown, ItemIdParam>(res);
  const currentUser = getOptionalAuthenticatedUser(res);
  const item = await getItemById(params.id, currentUser?.id);
  res.status(200).json({ data: item });
}

/**
 * Handles POST /api/items to create a new media item.
 */
export async function createItemHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const currentUser = getAuthenticatedUser(res);
  const { body } = getValidated<CreateItemBody>(res);
  const item = await createItem(body, currentUser.id);
  res.status(201).json({ data: item });
}
