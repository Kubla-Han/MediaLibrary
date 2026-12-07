import { Router } from "express";
import { getFeedHandler } from "../controllers/feed.controller";
import { requireAuth } from "../middlewares/auth.middleware";

export const feedRouter = Router();

feedRouter.get("/", requireAuth, getFeedHandler);
