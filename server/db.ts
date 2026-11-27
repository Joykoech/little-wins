import { PrismaClient } from '@prisma/client';

// In development, hot-reloading can create multiple PrismaClient instances
// and exhaust the database connection pool. Storing the instance on globalThis
// ensures a single reusable connection across module reloads.

declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}
