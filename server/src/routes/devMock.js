import { Router } from 'express'
import { getSettings } from '../config/settingsStore.js'
import { validatePhoto } from '../validators/photo.js'
import { currentDiagnosis } from '../config/reportPhotos.js'
import multer from 'multer'
import crypto from 'crypto'
import { diagnoseReport } from '../../services/aiService.js'

const router = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })

const DEV_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Carl Scout (Dev)',
  email: 'dev@scoutipm.local',
  role: 'ADMIN',
  isActive: true,
}

const fields = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Tomato Plot A', crop: 'Tomato', location: 'Batangas City', _count: { reports: 0 } },
  { id: '22222222-2222-2222-2222-222222222222', name: 'North Rice Paddy', crop: 'Rice', location: 'Laguna', _count: { reports: 0 } },
  { id: '33333333-3333-3333-3333-333333333333', name: 'Block B Corn', crop: 'Corn', location: 'Nueva Ecija', _count: { reports: 0 } },
  { id: '44444444-4444-4444-4444-444444444444', name: 'Banana Grove', crop: 'Banana', location: 'Davao', _count: { reports: 0 } },
]

const reports = []

// Auth bypass for local testing
router.post('/auth/login', (_req, res) => res.json({ token: 'dev-local-token', user: DEV_USER }))
router.post('/auth/register', (req, res) =>
  res.status(201).json({ token: 'dev-local-token', user: { ...DEV_USER, name: req.body.name || DEV_USER.name, email: req.body.email || DEV_USER.email } })
)
router.get('/auth/me', (_req, res) => res.json({ user: DEV_USER }))

// Fields
router.get('/fields', (_req, res) => res.json({ fields }))
router.post('/fields', (req, res) => {
  const field = { id: crypto.randomUUID(), name: req.body.name, crop: req.body.crop, location: req.body.location || null, _count: { reports: 0 } }
  fields.unshift(field)
  res.status(201).json({ field })
})
router.delete('/fields/:id', (req, res) => {
  const idx = fields.findIndex((f) => f.id === req.params.id)
  if (idx >= 0) fields.splice(idx, 1)
  res.json({ deleted: true })
})

// Reports + REAL Gemini & Pinecone RAG Diagnosis
router.get('/reports', (req, res) => {
  const { crop, q } = req.query
  let list = [...reports]
  if (crop && crop !== 'All crops') list = list.filter((r) => r.field?.crop === crop)
  if (q) {
    const term = String(q).toLowerCase()
    list = list.filter((r) => `${r.field?.name} ${r.diagnosis?.likelyCause} ${r.notes} ${r.scout?.name}`.toLowerCase().includes(term))
  }
  res.json({ reports: list })
})

router.get('/reports/:id', (req, res) => {
  const report = reports.find((r) => r.id === req.params.id)
  if (!report) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Report not found.' } })
  res.json({ report })
})

router.post('/reports', upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(422).json({ error: { code: 'VALIDATION_ERROR', message: 'Photo is required.' } })

    const field = fields.find((f) => f.id === req.body.fieldId) || fields[0]
    await validatePhoto(req.file)
    const photoUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`

    const ai = await diagnoseReport({
      crop: field.crop,
      pestCategory: req.body.pestCategory || 'Disease',
      severity: Number(req.body.severity || 3),
      notes: req.body.notes || '',
      image: { buffer: req.file.buffer, mimeType: req.file.mimetype },
    })

    const report = {
      id: crypto.randomUUID(),
      scoutId: DEV_USER.id,
      scout: DEV_USER,
      fieldId: field.id,
      field,
      pestCategory: req.body.pestCategory || 'DISEASE',
      severity: Number(req.body.severity || 3),
      notes: req.body.notes || null,
      photoUrl,
      createdAt: new Date().toISOString(),
      diagnosis: {
        status: ai.imageValid ? 'COMPLETED' : 'REJECTED',
        likelyCause: ai.imageValid ? ai.likelyCause : null,
        confidence: ai.confidence,
        recommendedAction: ai.imageValid ? ai.recommendedAction : null,
        lowConfidence: Boolean(ai.lowConfidence),
        model: ai.model,
        rawResponse: ai.rawResponse,
      },
    }

    reports.unshift(report)
    field._count.reports += 1
    res.status(201).json({ report })
  } catch (err) {
    next(err)
  }
})

router.delete('/reports/:id', (req, res) => {
  const idx = reports.findIndex((r) => r.id === req.params.id)
  if (idx >= 0) reports.splice(idx, 1)
  res.json({ deleted: true })
})

// Dashboard
router.get('/dashboard', (_req, res) => {
  const settings = getSettings()
  const completed = reports.filter((r) => r.diagnosis?.status === 'COMPLETED')
  const avgConfidence = completed.length
    ? Math.round((completed.reduce((acc, r) => acc + (r.diagnosis?.confidence || 0), 0) / completed.length) * 100)
    : 0

  res.json({
    severityAlertLevel: settings.severityAlertLevel,
    summary: {
      totalReports: reports.length,
      highSeverity: reports.filter((r) => r.severity >= settings.severityAlertLevel).length,
      activeScouts: 1,
      avgConfidence,
      lowConfidence: completed.filter((r) => currentDiagnosis(r.diagnosis, settings).lowConfidence).length,
      failedDiagnoses: reports.filter((r) => r.diagnosis?.status === 'FAILED').length,
    },
    reports,
  })
})

export default router