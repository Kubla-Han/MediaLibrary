import type { Request, Response } from "express";
import { getValidated } from "../middlewares/validate";
import type { LoginBody, RegisterBody } from "../schemas/auth.schema";
import { loginUser, registerUser } from "../services/auth.service";

/**
 * Handles POST /api/auth/register to create a new user account and issue a JWT.
 */
export async function registerHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { body } = getValidated<RegisterBody>(res);
  const result = await registerUser(body);
  res.status(201).json({ data: result });
}

/**
 * Handles POST /api/auth/login to verify credentials and issue a JWT.
 */
export async function loginHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  const { body } = getValidated<LoginBody>(res);
  const result = await loginUser(body);
  res.status(200).json({ data: result });
}
