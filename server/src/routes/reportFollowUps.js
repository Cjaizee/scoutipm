import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { privateResponse } from '../middleware/reportVisibility.js'

import { getSettings } from '../config/settingsStore.js'
import { caseAttention } from '../config/caseAttention.js'

const router = Router()

function withAttention(monitoring) {
  return { ...monitoring, attention: caseAttention(monitoring, getSettings().severityAlertLevel) }
}
const followUpSchema = z.object({
  status: z.enum(['OPEN', 'MONITORING', 'RESOLVED']),
  observation: z.string().trim().min(1).max(2000),
  actionTaken: z.string().trim().max(1000).optional(),
  severity: z.number().int().min(1).max(5).nullable(),
  updatedAt: z.iso.datetime(),
  nextVisitDate: z.iso.date().nullish(),
})

function reportWhere(req) {
  return {
    id: req.params.id,
    ...(req.user.role === 'ADMIN' ? {} : { scoutId: req.user.id }),
  }
}

const monitoringSelect = {
  caseStatus: true,
  severity: true,
  resolvedAt: true,
  updatedAt: true,
  followUps: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
}

router.get('/:id/follow-ups', privateResponse, requireAuth, async (req, res) => {
  const monitoring = await prisma.report.findFirst({ where: reportWhere(req), select: monitoringSelect })
  if (!monitoring) throw new AppError(404, 'NOT_FOUND', 'Report not found.')
  res.json({ monitoring: withAttention(monitoring) })
})

router.post('/:id/follow-ups', privateResponse, requireAuth, async (req, res) => {
  const { status, observation, actionTaken, severity, updatedAt, nextVisitDate } = followUpSchema.parse(req.body)
  const where = reportWhere(req)
  const monitoring = await prisma.$transaction(async tx => {
    const report = await tx.report.findFirst({ where, select: { id: true, resolvedAt: true } })
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.')

    const now = new Date()
    const updated = await tx.report.updateMany({
      where: { ...where, updatedAt: new Date(updatedAt) },
      data: {
        caseStatus: status,
        resolvedAt: status === 'RESOLVED' ? report.resolvedAt ?? now : null,
      },
    })
    if (!updated.count) throw new AppError(409, 'REPORT_CHANGED', 'This report changed. Reload the monitoring history and try again.')

    await tx.reportFollowUp.create({
      data: { reportId: report.id, status, observation, actionTaken: actionTaken || null, severity, nextVisitDate: status !== 'RESOLVED' && nextVisitDate ? new Date(nextVisitDate) : null, recordedByName: req.user.name, createdAt: now },
    })
    return tx.report.findUnique({ where: { id: report.id }, select: monitoringSelect })
  })
  res.status(201).json({ monitoring: withAttention(monitoring) })
})

export default router
