import { Router } from "express";
import {
  getMyProfileHandler,
  getUserItemsHandler,
  getUserProfileHandler,
  updateMySettingsHandler,
  updateMyThemeHandler,
} from "../controllers/user.controller";
import { optionalAuth, requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  getUserItemsQuerySchema,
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
  "/:username/items",
  optionalAuth,
  validate({
    params: userUsernameParamSchema,
    query: getUserItemsQuerySchema,
  }),
  getUserItemsHandler,
);

userRouter.get(
  "/:username",
  optionalAuth,
  validate({ params: userUsernameParamSchema }),
  getUserProfileHandler,
);
