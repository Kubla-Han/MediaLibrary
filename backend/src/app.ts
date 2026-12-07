import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { UPLOADS_ROOT_DIR } from "./controllers/upload.controller";
import { errorMiddleware } from "./middlewares/error.middleware";
import { authRouter } from "./routes/auth.routes";
import { feedRouter } from "./routes/feed.routes";
import { folderRouter } from "./routes/folder.routes";
import { friendRouter } from "./routes/friend.routes";
import { healthRouter } from "./routes/health.routes";
import { itemRouter } from "./routes/item.routes";
import { metadataRouter } from "./routes/metadata.routes";
import { reviewRouter } from "./routes/review.routes";
import { searchRouter } from "./routes/search.routes";
import { statusRouter } from "./routes/status.routes";
import { tierListRouter } from "./routes/tierlist.routes";
import { uploadRouter } from "./routes/upload.routes";
import { userRouter } from "./routes/user.routes";
import { AppError } from "./utils/appError";

export function createApp(): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use("/uploads", express.static(UPLOADS_ROOT_DIR));

  app.use("/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/feed", feedRouter);
  app.use("/api/folders", folderRouter);
  app.use("/api/items", itemRouter);
  app.use("/api/items", statusRouter);
  app.use("/api/metadata", metadataRouter);
  app.use("/api/reviews", reviewRouter);
  app.use("/api/search", searchRouter);
  app.use("/api/upload", uploadRouter);
  app.use("/api/users", userRouter);
  app.use("/api/friends", friendRouter);
  app.use("/api/tierlists", tierListRouter);

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(
      new AppError(
        404,
        `Route ${req.method} ${req.originalUrl} not found.`,
        "ROUTE_NOT_FOUND",
      ),
    );
  });

  app.use(errorMiddleware);

  return app;
}
