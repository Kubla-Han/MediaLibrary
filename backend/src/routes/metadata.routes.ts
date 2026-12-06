import { Router } from "express";
import { searchMetadataHandler } from "../controllers/metadata.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import { searchMetadataQuerySchema } from "../schemas/metadata.schema";

export const metadataRouter = Router();

metadataRouter.get(
  "/search",
  requireAuth,
  validate({ query: searchMetadataQuerySchema }),
  searchMetadataHandler,
);
