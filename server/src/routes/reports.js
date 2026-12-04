import { Router } from 'express'
import { reportVisibilityWhere, privateResponse } from '../middleware/reportVisibility.js'
import { getSettings } from '../config/settingsStore.js'
import { validatePhoto } from '../validators/photo.js'
import { withReportPhoto, failureCode } from '../config/reportPhotos.js'
import multer from 'multer'
import crypto from 'crypto'
import { z } from 'zod'
import { prisma } from '../config/prisma.js'
import { supabase } from '../config/supabase.js'
import { requireAuth, requireAdmin, requireOwnerOrAdmin } from '../middleware/auth.js'
import { diagnoseLimiter } from '../middleware/rateLimiter.js'
import { AppError } from '../middleware/errorHandler.js'
import { diagnoseReport } from '../../services/aiService.js'

const router = Router()
const BUCKET = process.env.SUPABASE_BUCKET || 'report-photos'

function sendReport(res, report) {
  res.json({ report: withReportPhoto(report) })
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) cb(null, true)
    else cb(new AppError(422, 'VALIDATION_ERROR', 'Use a JPG, PNG, or WebP image.'))
  },
})

const CATEGORY_MAP = {
  Insect: 'INSECT',
  Disease: 'DISEASE',
  Weed: 'WEED',
  'Nutrient deficiency': 'NUTRIENT_DEFICIENCY',
  Other: 'OTHER',
  INSECT: 'INSECT',
  DISEASE: 'DISEASE',
  WEED: 'WEED',
  NUTRIENT_DEFICIENCY: 'NUTRIENT_DEFICIENCY',
  OTHER: 'OTHER',
}

const coordinate = limit => z.preprocess(
  value => typeof value === 'string' && !value.trim() ? null : value,
  z.union([z.number(), z.string().trim().min(1).pipe(z.coerce.number())])
    .pipe(z.number().min(-limit).max(limit)).nullish()
)

const createReportSchema = z.object({
  clientRequestId: z.string().uuid().optional(),
  fieldId: z.string().uuid('Invalid field selection'),
  pestCategory: z.string().transform((v, ctx) => {
    const mapped = CATEGORY_MAP[v]
    if (!mapped) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid pest category' })
      return z.NEVER
    }
    return mapped
  }),
  severity: z.coerce.number().int().min(1).max(5),
  notes: z.string().trim().max(500).optional().nullable(),
  latitude: coordinate(90),
  longitude: coordinate(180),
  lang: z.enum(['en', 'tl']).optional(),
}).refine(data => (data.latitude == null) === (data.longitude == null), {
  message: 'Provide both latitude and longitude or leave both empty.',
})

const updateReportSchema = z.object({
  severity: z.coerce.number().int().min(1).max(5).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
})

const reportInclude = {
  scout: { select: { id: true, name: true, email: true } },
  field: { select: { id: true, name: true, crop: true, location: true } },
  diagnosis: true,
}

async function executeAndSaveDiagnosis({ reportId, crop, pestCategory, severity, notes, image, lang = 'en' }) {
  try {
    const aiResult = await diagnoseReport({
      crop,
      pestCategory,
      severity,
      notes: notes || '',
      image,
      lang,
    })

    if (!aiResult.imageValid) {
      return await prisma.diagnosis.update({
        where: { reportId },
        data: {
          status: 'REJECTED',
          likelyCause: null,
          confidence: aiResult.confidence ?? 0,
          recommendedAction: null,
          lowConfidence: true,
          model: aiResult.model,
          rawResponse: aiResult.rawResponse,
        },
      })
    }

    return await prisma.diagnosis.update({
      where: { reportId },
      data: {
        status: 'COMPLETED',
        likelyCause: aiResult.likelyCause,
        confidence: aiResult.confidence,
        recommendedAction: aiResult.recommendedAction,
        lowConfidence: Boolean(aiResult.lowConfidence),
        model: aiResult.model,
        rawResponse: aiResult.rawResponse,
      },
    })
  } catch (err) {
    console.error(`[AI Diagnosis Failed] reportId=${reportId}:`, failureCode(err))
    return await prisma.diagnosis.update({
      where: { reportId },
      data: {
        status: 'FAILED',
        rawResponse: { code: failureCode(err) },
      },
    })
  }
}

// GET /api/reports
router.get('/', requireAuth, privateResponse, async (req, res, next) => {
  try {
    const { fieldId, crop, severity, status, from, to, q, scope } = req.query
    const where = reportVisibilityWhere(req.user)

    if (fieldId) where.fieldId = String(fieldId)
    if (crop) where.field = { crop: String(crop) }
    if (severity) where.severity = Number(severity)
    if (status) where.diagnosis = { status: String(status) }

    if (from || to) {
      where.createdAt = {}
      if (from) where.createdAt.gte = new Date(`${from}T00:00:00.000Z`)
      if (to) where.createdAt.lte = new Date(`${to}T23:59:59.999Z`)
    }

    if (q) {
      const term = String(q).trim()
      where.OR = [
        { notes: { contains: term, mode: 'insensitive' } },
        { field: { name: { contains: term, mode: 'insensitive' } } },
        { scout: { name: { contains: term, mode: 'insensitive' } } },
        { diagnosis: { likelyCause: { contains: term, mode: 'insensitive' } } },
      ]
    }

    // My reports is scoped to the authenticated scout.
    if (req.user.role !== 'ADMIN' && scope === 'mine') {
      where.scoutId = req.user.id
    }

    const reports = await prisma.report.findMany({
      where,
      include: reportInclude,
      orderBy: { createdAt: 'desc' },
    })

    const settings = getSettings()
    res.json({ reports: reports.map(report => withReportPhoto(report, settings)) })
  } catch (err) {
    next(err)
  }
})

router.get('/:id/photo', privateResponse, requireAuth, async (req, res, next) => {
  try {
    const report = await prisma.report.findFirst({
      where: { AND: [{ id: req.params.id }, reportVisibilityWhere(req.user)] },
      select: { photoPublicId: true },
    })
    if (!report?.photoPublicId) throw new AppError(404, 'NOT_FOUND', 'Photo not found.')

    const { data, error } = await supabase.storage.from(BUCKET).download(report.photoPublicId)
    if (error || !data || !['image/jpeg', 'image/png', 'image/webp'].includes(data.type)) {
      throw new AppError(502, 'STORAGE_ERROR', 'Could not retrieve report photo.')
    }
    res.type(data.type).send(Buffer.from(await data.arrayBuffer()))
  } catch (err) {
    next(err)
  }
})

// GET /api/reports/:id
router.get('/:id', requireAuth, privateResponse, async (req, res, next) => {
  try {
    const report = await prisma.report.findFirst({
      where: {
        AND: [{ id: req.params.id }, reportVisibilityWhere(req.user)],
      },
      include: reportInclude,
    })
    // Same response for a missing report and one this account cannot view.
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.')
    sendReport(res, report)
  } catch (err) {
    next(err)
  }
})

// POST /api/reports
router.post('/', requireAuth, privateResponse, diagnoseLimiter, upload.single('photo'), async (req, res, next) => {
  let clientRequestId
  let uploadedPath
  try {
    if (!req.file) {
      throw new AppError(422, 'VALIDATION_ERROR', 'A crop/pest photo is required.')
    }

    const parsed = createReportSchema.parse(req.body)
    clientRequestId = parsed.clientRequestId
    if (clientRequestId) {
      const existing = await prisma.report.findUnique({ where: { id: clientRequestId }, include: reportInclude })
      if (existing) {
        if (existing.scoutId !== req.user.id) throw new AppError(409, 'CONFLICT', 'This submission ID cannot be used.')
        return sendReport(res, existing)
      }
    }
    const field = await prisma.field.findUnique({ where: { id: parsed.fieldId } })
    if (!field) throw new AppError(404, 'NOT_FOUND', 'Selected field does not exist.')

    await validatePhoto(req.file)
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg'
    const storagePath = `${req.user.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '0',
        upsert: false,
      })

    if (uploadError) {
      throw new AppError(502, 'STORAGE_ERROR', `Photo upload failed: ${uploadError.message}`)
    }

    uploadedPath = storagePath

    const report = await prisma.report.create({
      data: {
        ...(clientRequestId ? { id: clientRequestId } : {}),
        scoutId: req.user.id,
        fieldId: field.id,
        pestCategory: parsed.pestCategory,
        severity: parsed.severity,
        notes: parsed.notes || null,
        photoUrl: '',
        photoPublicId: storagePath,
        latitude: parsed.latitude ?? null,
        longitude: parsed.longitude ?? null,
        diagnosis: {
          create: { status: 'PENDING' },
        },
      },
      include: reportInclude,
    })

    const diagnosis = await executeAndSaveDiagnosis({
    reportId: report.id,
    crop: field.crop,
    pestCategory: parsed.pestCategory,
    severity: parsed.severity,
    notes: parsed.notes,
    lang: parsed.lang || 'en',
    image: { buffer: req.file.buffer, mimeType: req.file.mimetype },
  })

    sendReport(res.status(201), { ...report, diagnosis })
  } catch (err) {
    // A retry racing with the original upload must return the same report.
    if (clientRequestId && err.code === 'P2002') {
      try {
        const existing = await prisma.report.findFirst({
          where: { id: clientRequestId, scoutId: req.user.id }, include: reportInclude,
        })
        if (uploadedPath) await supabase.storage.from(BUCKET).remove([uploadedPath])
        if (existing) return sendReport(res, existing)
      } catch (lookupError) { return next(lookupError) }
    }
    next(err)
  }
})

// POST /api/reports/:id/retry
router.post(
  '/:id/retry',
  requireAuth,
  privateResponse,
  diagnoseLimiter,
  requireOwnerOrAdmin(async (req) => {
    const r = await prisma.report.findUnique({ where: { id: req.params.id }, select: { scoutId: true } })
    return r?.scoutId
  }),
  async (req, res, next) => {
    try {
      const report = await prisma.report.findUnique({
        where: { id: req.params.id },
        include: reportInclude,
      })
      if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.')

      await prisma.diagnosis.upsert({
        where: { reportId: report.id },
        create: { reportId: report.id, status: 'PENDING' },
        update: { status: 'PENDING', reviewedAt: null, reviewedByName: null },
      })

      const { data: blob, error: dlError } = await supabase.storage
        .from(BUCKET)
        .download(report.photoPublicId)

      if (dlError || !blob) {
        throw new AppError(502, 'STORAGE_ERROR', 'Could not retrieve stored photo for retry.')
      }
      const requestedLang = (req.query?.lang || req.body?.lang) === 'tl' ? 'tl' : 'en'
      const buffer = Buffer.from(await blob.arrayBuffer())
      const diagnosis = await executeAndSaveDiagnosis({
        reportId: report.id,
        crop: report.field.crop,
        pestCategory: report.pestCategory,
        severity: report.severity,
        notes: report.notes,
        lang: requestedLang,
        image: { buffer, mimeType: blob.type || 'image/jpeg' },
      })

      sendReport(res, { ...report, diagnosis })
    } catch (err) {
      next(err)
    }
  }
)

router.post('/:id/review', requireAuth, requireAdmin, privateResponse, async (req, res, next) => {
  try {
    const { updatedAt } = z.object({ updatedAt: z.string().datetime() }).parse(req.body)
    const report = await prisma.report.findUnique({
      where: { id: req.params.id },
      include: reportInclude,
    })
    if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.')

    const current = report.diagnosis
    if (!current || current.status === 'PENDING' || current.updatedAt.toISOString() !== updatedAt) {
      throw new AppError(409, 'CONFLICT', 'The diagnosis changed. Refresh the report before reviewing.')
    }
    if (current.reviewedAt) return sendReport(res, report)

    const saved = await prisma.diagnosis.updateMany({
      where: { id: current.id, updatedAt: current.updatedAt, reviewedAt: null },
      data: { reviewedAt: new Date(), reviewedByName: req.user.name },
    })
    if (!saved.count) throw new AppError(409, 'CONFLICT', 'The diagnosis changed. Refresh the report before reviewing.')

    const updated = await prisma.report.findUnique({ where: { id: report.id }, include: reportInclude })
    if (!updated) throw new AppError(404, 'NOT_FOUND', 'Report not found.')
    sendReport(res, updated)
  } catch (err) {
    next(err)
  }
})

// PATCH /api/reports/:id
router.patch(
  '/:id',
  requireAuth,
  privateResponse,
  requireOwnerOrAdmin(async (req) => {
    const r = await prisma.report.findUnique({ where: { id: req.params.id }, select: { scoutId: true } })
    return r?.scoutId
  }),
  async (req, res, next) => {
    try {
      const data = updateReportSchema.parse(req.body)
      const report = await prisma.report.update({
        where: { id: req.params.id },
        data,
        include: reportInclude,
      })
      sendReport(res, report)
    } catch (err) {
      next(err)
    }
  }
)

// DELETE /api/reports/:id
router.delete(
  '/:id',
  requireAuth,
  privateResponse,
  requireOwnerOrAdmin(async (req) => {
    const r = await prisma.report.findUnique({ where: { id: req.params.id }, select: { scoutId: true } })
    return r?.scoutId
  }),
  async (req, res, next) => {
    try {
      const report = await prisma.report.findUnique({ where: { id: req.params.id } })
      if (!report) throw new AppError(404, 'NOT_FOUND', 'Report not found.')

      if (report.photoPublicId) {
        await supabase.storage.from(BUCKET).remove([report.photoPublicId])
      }

      await prisma.report.delete({ where: { id: req.params.id } })
      res.json({ deleted: true })
    } catch (err) {
      next(err)
    }
  }
)

export default router