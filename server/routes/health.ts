import { Router, Request, Response } from 'express';
import { prisma } from '../db';

export const healthRouter = Router();

healthRouter.get('/health', async (req: Request, res: Response) => {
  let dbStatus = 'disconnected';

  try {
    // Quick query to check database responsiveness
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch (error) {
    dbStatus = `unavailable (${(error as Error).message})`;
  }

  res.json({
    success: true,
    service: 'little-wins-api',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.processUptime ? process.processUptime() : process.uptime()),
    database: dbStatus,
  });
});
