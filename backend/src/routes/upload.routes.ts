import { Router } from "express";
import {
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
