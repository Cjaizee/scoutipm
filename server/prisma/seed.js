import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Creates default system admin on initial database setup
async function main() {
  console.log('Starting database seed...')

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@scoutipm.ph'
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminScout2026!'
  const adminName = process.env.ADMIN_NAME || 'System Administrator'

  const passwordHash = await bcrypt.hash(adminPassword, 10)

  // Upsert ensures running seed multiple times won't create duplicate records
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: 'ADMIN',
      isActive: true,
    },
  })

  console.log(`Admin user seeded: ${admin.email} (${admin.role})`)
}

main()
  .catch((e) => {
    console.error('Seeding failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
