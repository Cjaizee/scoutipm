import { Router } from 'express'
import { prisma } from '../config/prisma.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { crop, from, to } = req.query
    const where = {}
    if (crop && crop !== 'All crops') where.field = { crop: String(crop) }
    if (from || to) {
      where.createdAt = {}
      if (from) where.createdAt.gte = new Date(`${from}T00:00:00.000Z`)
      if (to) where.createdAt.lte = new Date(`${to}T23:59:59.999Z`)
    }

    const reports = await prisma.report.findMany({
      where,
      include: {
        scout: { select: { id: true, name: true } },
        field: { select: { id: true, name: true, crop: true, location: true } },
        diagnosis: true,
      },
      orderBy: { createdAt: 'desc' },
    })

    const completed = reports.filter((r) => r.diagnosis?.status === 'COMPLETED')
    const avgConfidence = completed.length
      ? Math.round(
          (completed.reduce((acc, r) => acc + (r.diagnosis?.confidence || 0), 0) / completed.length) *
            100
        )
      : 0

    res.json({
      summary: {
        totalReports: reports.length,
        highSeverity: reports.filter((r) => r.severity >= 4).length,
        activeScouts: new Set(reports.map((r) => r.scoutId)).size,
        avgConfidence,
        lowConfidence: completed.filter((r) => r.diagnosis?.lowConfidence).length,
        failedDiagnoses: reports.filter((r) => r.diagnosis?.status === 'FAILED').length,
      },
      reports,
    })
  } catch (err) {
    next(err)
  }
})

export default router