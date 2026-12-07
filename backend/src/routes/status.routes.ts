import { Router } from "express";
import {
  deleteItemStatusHandler,
  upsertItemStatusHandler,
} from "../controllers/status.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import { itemIdParamSchema } from "../schemas/item.schema";
import { upsertItemStatusBodySchema } from "../schemas/status.schema";

export const statusRouter = Router();

statusRouter.put(
  "/:id/status",
  requireAuth,
  validate({
    params: itemIdParamSchema,
    body: upsertItemStatusBodySchema,
  }),
  upsertItemStatusHandler,
);

statusRouter.delete(
  "/:id/status",
  requireAuth,
  validate({ params: itemIdParamSchema }),
  deleteItemStatusHandler,
);
