import { Router } from "express";
import {
  addCollaboratorHandler,
  createFolderHandler,
  deleteFolderHandler,
  getFolderBySlugHandler,
  getFoldersHandler,
  removeCollaboratorHandler,
  reorderFolderItemsHandler,
  updateFolderHandler,
} from "../controllers/folder.controller";
import { optionalAuth, requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  addCollaboratorBodySchema,
  createFolderBodySchema,
  folderCollaboratorParamsSchema,
  folderIdParamSchema,
  folderSlugParamSchema,
  reorderFolderItemsBodySchema,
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

folderRouter.post(
  "/:id/collaborators",
  requireAuth,
  validate({
    params: folderIdParamSchema,
    body: addCollaboratorBodySchema,
  }),
  addCollaboratorHandler,
);

folderRouter.delete(
  "/:id/collaborators/:userId",
  requireAuth,
  validate({ params: folderCollaboratorParamsSchema }),
  removeCollaboratorHandler,
);

folderRouter.put(
  "/:id/reorder",
  requireAuth,
  validate({
    params: folderIdParamSchema,
    body: reorderFolderItemsBodySchema,
  }),
  reorderFolderItemsHandler,
);
