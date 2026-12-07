import { Router } from "express";
import {
  uploadAvatarHandler,
  uploadAvatarMiddleware,
  uploadBackgroundHandler,
  uploadBackgroundMiddleware,
} from "../controllers/upload.controller";
import { requireAuth } from "../middlewares/auth.middleware";

export const uploadRouter = Router();

uploadRouter.post(
  "/background",
  requireAuth,
  uploadBackgroundMiddleware,
  uploadBackgroundHandler,
);

uploadRouter.post(
  "/avatar",
  requireAuth,
  uploadAvatarMiddleware,
  uploadAvatarHandler,
);
