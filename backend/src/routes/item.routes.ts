import { Router } from "express";
import {
  createItemHandler,
  getItemByIdHandler,
  getItemsHandler,
} from "../controllers/item.controller";
import { optionalAuth, requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  createItemBodySchema,
  getItemsQuerySchema,
  itemIdParamSchema,
} from "../schemas/item.schema";

export const itemRouter = Router();

itemRouter.get(
  "/",
  optionalAuth,
  validate({ query: getItemsQuerySchema }),
  getItemsHandler,
);

itemRouter.get(
  "/:id",
  optionalAuth,
  validate({ params: itemIdParamSchema }),
  getItemByIdHandler,
);

itemRouter.post(
  "/",
  requireAuth,
  validate({ body: createItemBodySchema }),
  createItemHandler,
);
