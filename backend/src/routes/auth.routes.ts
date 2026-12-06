import { Router } from "express";
import { loginHandler, registerHandler } from "../controllers/auth.controller";
import { validate } from "../middlewares/validate";
import { loginBodySchema, registerBodySchema } from "../schemas/auth.schema";

export const authRouter = Router();

authRouter.post(
  "/register",
  validate({ body: registerBodySchema }),
  registerHandler,
);

authRouter.post(
  "/login",
  validate({ body: loginBodySchema }),
  loginHandler,
);
