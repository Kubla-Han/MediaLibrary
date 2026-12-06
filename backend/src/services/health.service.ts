import { prisma } from "../prisma/client";

export interface HealthStatus {
  status: "ok";
  database: "connected";
  timestamp: string;
}

/**
 * Checks database connectivity via a lightweight query.
 */
export async function checkHealth(): Promise<HealthStatus> {
  await prisma.$queryRaw`SELECT 1`;
  return {
    status: "ok",
    database: "connected",
    timestamp: new Date().toISOString(),
  };
}
