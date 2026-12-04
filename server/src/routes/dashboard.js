import { Router } from 'express'
import { reportVisibilityWhere, privateResponse } from '../middleware/reportVisibility.js'
import { prisma } from '../config/prisma.js'
import { requireAuth } from '../middleware/auth.js'

import { getSettings } from '../config/settingsStore.js'
import { caseAttention } from '../config/caseAttention.js'
import { withReportPhoto } from '../config/reportPhotos.js'

const router = Router()

function summarize(reports, settings) {
  const completed = reports.filter((r) => r.diagnosis?.status === 'COMPLETED')
  const avgConfidence = completed.length
    ? Math.round(
        (completed.reduce((acc, r) => acc + (r.diagnosis?.confidence || 0), 0) / completed.length) *
          100
      )
    : 0

  return {
    totalReports: reports.length,
    highSeverity: reports.filter((r) => r.severity >= settings.severityAlertLevel).length,
    activeScouts: new Set(reports.map((r) => r.scoutId)).size,
    avgConfidence,
    lowConfidence: completed.filter(({ diagnosis }) => diagnosis.confidence == null || diagnosis.confidence < settings.lowConfidenceThreshold / 100).length,
    failedDiagnoses: reports.filter((r) => r.diagnosis?.status === 'FAILED').length,
  }
}

router.get('/', requireAuth, privateResponse, async (req, res, next) => {
  try {
    const { crop, from, to } = req.query
    const baseWhere = {
      ...reportVisibilityWhere(req.user),
      diagnosis: { isNot: { status: 'REJECTED' } },
    }
    if (crop && crop !== 'All crops') baseWhere.field = { crop: String(crop) }
    
    if (req.user.role !== 'ADMIN') {
       baseWhere.scout = { role: 'USER' }
    }

    const where = { ...baseWhere }
    let prevWhere = null

    if (from || to) {
      where.createdAt = {}
      if (from) where.createdAt.gte = new Date(`${from}T00:00:00.000Z`)
      if (to) where.createdAt.lte = new Date(`${to}T23:59:59.999Z`)

      if (from && to) {
        const startMs = new Date(`${from}T00:00:00.000Z`).getTime()
        const endMs = new Date(`${to}T23:59:59.999Z`).getTime()
        const span = Math.max(endMs - startMs, 86400000)
        prevWhere = {
          ...baseWhere,
          createdAt: {
            gte: new Date(startMs - span),
            lt: new Date(startMs),
          },
        }
      }
    }
    

    const [reports, prevReports] = await Promise.all([
      prisma.report.findMany({
        where,
        include: {
          scout: { select: { id: true, name: true } },
          field: { select: { id: true, name: true, crop: true, location: true } },
          diagnosis: true,
          ...(req.user.role === 'ADMIN' ? {
            followUps: {
              where: { severity: { not: null } },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: 2,
              select: { severity: true },
            },
          } : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
      prevWhere
        ? prisma.report.findMany({
            where: prevWhere,
            include: { diagnosis: true },
          })
        : Promise.resolve(null),
    ])

    const settings = getSettings()
    const summary = summarize(reports, settings)
    const prevSummary = prevReports ? summarize(prevReports, settings) : null

    const deltas = prevSummary
      ? {
          totalReportsPct: prevSummary.totalReports
            ? Math.round(((summary.totalReports - prevSummary.totalReports) / prevSummary.totalReports) * 100)
            : summary.totalReports > 0
              ? 100
              : 0,
          highSeverityDiff: summary.highSeverity - prevSummary.highSeverity,
          activeScoutsDiff: summary.activeScouts - prevSummary.activeScouts,
          avgConfidenceDiff: summary.avgConfidence - prevSummary.avgConfidence,
          lowConfidenceDiff: summary.lowConfidence - prevSummary.lowConfidence,
          failedDiagnosesDiff: summary.failedDiagnoses - prevSummary.failedDiagnoses,
        }
      : null

    const monitoringAlerts = req.user.role === 'ADMIN'
      ? reports.flatMap(report => {
          const attention = caseAttention(report, settings.severityAlertLevel)
          return attention ? [{ id: report.id, fieldName: report.field.name, ...attention }] : []
        })
      : []

    res.json({
      severityAlertLevel: settings.severityAlertLevel,
      summary,
      deltas,
      monitoringAlerts,
      reports: reports.map(({ followUps, ...report }) => withReportPhoto(report, settings)),
    })
  } catch (err) {
    next(err)
  }
})

export default router