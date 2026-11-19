import { PrismaClient } from '@prisma/client'

// Singleton — one PrismaClient instance shared across the whole app.
// Prevents "too many DB connections" especially during nodemon hot-reloads in dev.
const globalForPrisma = globalThis

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
