import { Router } from 'express'
import { reportVisibilityWhere, privateResponse } from '../middleware/reportVisibility.js'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'

const router = Router()

const fieldSchema = z.object({
  name: z.string().trim().min(2, 'Field name is required').max(120),
  crop: z.string().trim().min(2, 'Crop is required').max(60),
  location: z.string().trim().max(200).optional().nullable(),
})

router.get('/', requireAuth, privateResponse, async (req, res, next) => {
  try {
    const fields = await prisma.field.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, name: true } },
        _count: { select: { reports: { where: reportVisibilityWhere(req.user) } } },
      },
    })
    res.json({ fields })
  } catch (err) {
    next(err)
  }
})

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = fieldSchema.parse(req.body)
    const field = await prisma.field.create({
      data: {
        name: data.name,
        crop: data.crop,
        location: data.location || null,
        createdById: req.user.id,
      },
      include: {
        createdBy: { select: { id: true, name: true } },
        _count: { select: { reports: { where: reportVisibilityWhere(req.user) } } },
      },
    })
    res.status(201).json({ field })
  } catch (err) {
    next(err)
  }
})

router.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const data = fieldSchema.partial().parse(req.body)
    const field = await prisma.field.update({
      where: { id: req.params.id },
      data,
      include: {
        createdBy: { select: { id: true, name: true } },
        _count: { select: { reports: { where: reportVisibilityWhere(req.user) } } },
      },
    })
    res.json({ field })
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const count = await prisma.report.count({ where: { fieldId: req.params.id } })
    if (count > 0) {
      throw new AppError(409, 'CONFLICT', 'This field has reports and cannot be deleted.')
    }
    await prisma.field.delete({ where: { id: req.params.id } })
    res.json({ deleted: true })
  } catch (err) {
    next(err)
  }
})

export default router