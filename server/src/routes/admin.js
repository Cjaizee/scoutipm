import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { getSettings, updateSettings } from '../config/settingsStore.js'

const router = Router()

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['USER', 'ADMIN']).default('USER'),
})

const settingsSchema = z.object({
  lowConfidenceThreshold: z.number().int().min(10).max(95),
  severityAlertLevel: z.number().int().min(1).max(5),
  defaultInterfaceLang: z.enum(['en', 'tl']),
  aiDiagnosisLang: z.enum(['same', 'en', 'tl']),
  allowRegistrations: z.boolean(),
})

// GET /api/admin/users
router.get('/users', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { reports: true, fields: true } },
      },
      orderBy: { createdAt: 'asc' },
    })
    res.json({ users })
  } catch (err) {
    next(err)
  }
})

// POST /api/admin/users — Admin create account
router.post('/users', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body)
    const email = data.email.toLowerCase()
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.')
    }

    const passwordHash = await bcrypt.hash(data.password, 10)
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email,
        passwordHash,
        role: data.role,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    res.status(201).json({ user })
  } catch (err) {
    next(err)
  }
})

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { role } = z.object({ role: z.enum(['USER', 'ADMIN']) }).parse(req.body)
    if (req.params.id === req.user.id && role !== 'ADMIN') {
      throw new AppError(400, 'BAD_REQUEST', 'You cannot remove your own Admin role.')
    }
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { role },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true, updatedAt: true },
    })
    res.json({ user })
  } catch (err) {
    next(err)
  }
})

// PATCH /api/admin/users/:id/status
router.patch('/users/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body)
    if (req.params.id === req.user.id && !isActive) {
      throw new AppError(400, 'BAD_REQUEST', 'You cannot disable your own account.')
    }
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { isActive },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true, updatedAt: true },
    })
    res.json({ user })
  } catch (err) {
    next(err)
  }
})

router.delete('/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = req.params.id
    if (id === req.user.id) throw new AppError(400, 'BAD_REQUEST', 'You cannot remove your own account.')

    const { count } = await prisma.user.deleteMany({
      where: { id, isActive: false, reports: { none: {} }, fields: { none: {} } },
    })
    if (!count) {
      throw new AppError(409, 'ACCOUNT_NOT_REMOVABLE', 'Only disabled accounts with no reports or fields can be removed.')
    }
    res.status(204).end()
  } catch (err) {
    if (err.code === 'P2003') {
      return next(new AppError(409, 'ACCOUNT_NOT_REMOVABLE', 'This account has linked records and cannot be removed.'))
    }
    next(err)
  }
})

// POST /api/admin/users/:id/reset-password
router.post('/users/:id/reset-password', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { newPassword } = z.object({ newPassword: z.string().min(6, 'Minimum 6 characters') }).parse(req.body)
    const passwordHash = await bcrypt.hash(newPassword, 10)
    await prisma.user.update({
      where: { id: req.params.id },
      data: { passwordHash },
    })
    res.json({ reset: true })
  } catch (err) {
    next(err)
  }
})

// GET /api/admin/settings
router.get('/settings', requireAuth, requireAdmin, (_req, res) => {
  res.json({ settings: getSettings() })
})

// PUT /api/admin/settings
router.put('/settings', requireAuth, requireAdmin, (req, res, next) => {
  try {
    const parsed = settingsSchema.parse(req.body)
    const settings = updateSettings(parsed)
    res.json({ settings })
  } catch (err) {
    next(err)
  }
})

export default router