import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  datasourceUrl: process.env.DATABASE_URL || "file:./dev.db",
});

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
