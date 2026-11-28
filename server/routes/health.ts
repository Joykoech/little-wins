import { Router, Request, Response } from "express";
import { prisma } from "../db";

export const healthRouter = Router();

healthRouter.get("/health", async (req: Request, res: Response) => {
  let dbStatus = "disconnected";

  try {
    // Quick query to check database responsiveness
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = "connected";
  } catch (error) {
    // The reason (e.g. a missing setting) is only shown in development; it's always logged
    console.error("[health] database check failed:", error);
    dbStatus =
      process.env.NODE_ENV === "development"
        ? `unavailable (${(error as Error).message})`
        : "unavailable";
  }

  res.json({
    success: true,
    service: "little-wins-api",
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbStatus,
  });
});
