// Cliente Prisma único (reaproveitado em desenvolvimento). Conecta com o papel restrito 'bertcruz_app', via DATABASE_URL.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Somente servidor. Conecta com o papel restrito bertcruz_app (sem DELETE em orders/pricing_settings).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
