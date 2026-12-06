import { Router } from "express";
import {
  acceptFriendRequestHandler,
  getFriendsHandler,
  getPendingFriendRequestsHandler,
  sendFriendRequestHandler,
} from "../controllers/friend.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate";
import {
  acceptFriendRequestParamSchema,
  sendFriendRequestBodySchema,
} from "../schemas/friend.schema";

export const friendRouter = Router();

friendRouter.use(requireAuth);

friendRouter.get("/", getFriendsHandler);
friendRouter.get("/requests", getPendingFriendRequestsHandler);

friendRouter.post(
  "/request",
  validate({ body: sendFriendRequestBodySchema }),
  sendFriendRequestHandler,
);

friendRouter.put(
  "/accept/:id",
  validate({ params: acceptFriendRequestParamSchema }),
  acceptFriendRequestHandler,
);
