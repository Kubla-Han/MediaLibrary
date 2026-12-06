import { Router } from "express";
import {
  createTierListHandler,
  deleteTierListHandler,
  getTierListByIdHandler,
  getTierListsByFolderHandler,
  updateTierListEntriesHandler,
  updateTierListTitleHandler,
} from "../controllers/tierlist.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  createTierListBodySchema,
  tierListFolderParamSchema,
  tierListIdParamSchema,
  updateTierEntriesBodySchema,
  updateTierListTitleBodySchema,
} from "../schemas/tierlist.schema";

export const tierListRouter = Router();

tierListRouter.post(
  "/",
  requireAuth,
  validate({ body: createTierListBodySchema }),
  createTierListHandler,
);

tierListRouter.get(
  "/list/:id",
  validate({ params: tierListIdParamSchema }),
  getTierListByIdHandler,
);

tierListRouter.put(
  "/list/:id",
  requireAuth,
  validate({
    params: tierListIdParamSchema,
    body: updateTierListTitleBodySchema,
  }),
  updateTierListTitleHandler,
);

tierListRouter.delete(
  "/list/:id",
  requireAuth,
  validate({ params: tierListIdParamSchema }),
  deleteTierListHandler,
);

tierListRouter.put(
  "/list/:id/entries",
  requireAuth,
  validate({
    params: tierListIdParamSchema,
    body: updateTierEntriesBodySchema,
  }),
  updateTierListEntriesHandler,
);

tierListRouter.get(
  "/:folderId",
  validate({ params: tierListFolderParamSchema }),
  getTierListsByFolderHandler,
);
