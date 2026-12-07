import { Router } from "express";
import { globalSearchHandler } from "../controllers/search.controller";
import { optionalAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import { globalSearchQuerySchema } from "../schemas/search.schema";

export const searchRouter = Router();

searchRouter.get(
  "/",
  optionalAuth,
  validate({ query: globalSearchQuerySchema }),
  globalSearchHandler,
);
