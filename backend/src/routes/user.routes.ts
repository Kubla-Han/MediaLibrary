import { Router } from "express";
import {
  getMyProfileHandler,
  getUserProfileHandler,
  updateMyThemeHandler,
} from "../controllers/user.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  updateThemeBodySchema,
  userUsernameParamSchema,
} from "../schemas/user.schema";

export const userRouter = Router();

userRouter.get("/me", requireAuth, getMyProfileHandler);

userRouter.put(
  "/me/theme",
  requireAuth,
  validate({ body: updateThemeBodySchema }),
  updateMyThemeHandler,
);

userRouter.get(
  "/:username",
  validate({ params: userUsernameParamSchema }),
  getUserProfileHandler,
);
