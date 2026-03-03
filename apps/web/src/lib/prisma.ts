import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 requires a driver adapter (dropped binary engines).
// PrismaPg creates a pg.Pool internally — pairs well with Supabase's
// pgBouncer pooled DATABASE_URL for serverless Next.js deployments.
// For migrations, use DIRECT_URL (bypasses pgBouncer) via db:migrate scripts.

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({ adapter });
}

// Prevent multiple PrismaClient instances during hot reload in development
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
