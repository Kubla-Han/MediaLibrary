import { Router } from "express";
import {
  createItemHandler,
  getItemByIdHandler,
  getItemsHandler,
} from "../controllers/item.controller";
import { validate } from "../middlewares/validate";
import {
  createItemBodySchema,
  getItemsQuerySchema,
  itemIdParamSchema,
} from "../schemas/item.schema";

export const itemRouter = Router();

itemRouter.get(
  "/",
  validate({ query: getItemsQuerySchema }),
  getItemsHandler,
);

itemRouter.get(
  "/:id",
  validate({ params: itemIdParamSchema }),
  getItemByIdHandler,
);

itemRouter.post(
  "/",
  validate({ body: createItemBodySchema }),
  createItemHandler,
);
