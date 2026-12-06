import { Router } from "express";
import {
  createFolderHandler,
  deleteFolderHandler,
  getFolderBySlugHandler,
  getFoldersHandler,
  updateFolderHandler,
} from "../controllers/folder.controller";
import { optionalAuth, requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  createFolderBodySchema,
  folderIdParamSchema,
  folderSlugParamSchema,
  updateFolderBodySchema,
} from "../schemas/folder.schema";

export const folderRouter = Router();

folderRouter.get("/", optionalAuth, getFoldersHandler);

folderRouter.get(
  "/:slug",
  optionalAuth,
  validate({ params: folderSlugParamSchema }),
  getFolderBySlugHandler,
);

folderRouter.post(
  "/",
  requireAuth,
  validate({ body: createFolderBodySchema }),
  createFolderHandler,
);

folderRouter.put(
  "/:id",
  requireAuth,
  validate({
    params: folderIdParamSchema,
    body: updateFolderBodySchema,
  }),
  updateFolderHandler,
);

folderRouter.delete(
  "/:id",
  requireAuth,
  validate({ params: folderIdParamSchema }),
  deleteFolderHandler,
);
