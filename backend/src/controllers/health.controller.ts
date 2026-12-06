import type { NextFunction, Request, Response } from "express";
import { checkHealth } from "../services/health.service";

/**
 * Handles GET /health requests and reports API and database status.
 */
export async function getHealth(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await checkHealth();
    res.status(200).json(status);
  } catch (error) {
    next(error);
  }
}
