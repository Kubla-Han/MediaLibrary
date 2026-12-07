import { Router } from "express";
import {
  getMyProfileHandler,
  getUserProfileHandler,
  updateMySettingsHandler,
  updateMyThemeHandler,
} from "../controllers/user.controller";
import { optionalAuth, requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  updateSettingsBodySchema,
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

userRouter.put(
  "/me/settings",
  requireAuth,
  validate({ body: updateSettingsBodySchema }),
  updateMySettingsHandler,
);

userRouter.get(
  "/:username",
  optionalAuth,
  validate({ params: userUsernameParamSchema }),
  getUserProfileHandler,
);
