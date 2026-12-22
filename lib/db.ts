import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
const globalDB = globalThis as unknown as { campus?: PrismaClient };
export const prisma = (globalDB.campus ??= new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 8000,
  }),
}));
