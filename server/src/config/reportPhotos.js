import { getSettings } from './settingsStore.js'

export function failureCode(error) {
  const status = Number(error?.cause?.status ?? error?.status)
  const message = String(error?.message ?? error)
  if (status === 429 || /429|quota|resource_exhausted/i.test(message)) return 'aiLimit'
  if (status === 404 || /404|model .*unavailable/i.test(message)) return 'aiModel'
  if (/timed? ?out|etimedout/i.test(message)) return 'aiTimeout'
  return 'aiUnavailable'
}

export function currentDiagnosis(diagnosis, settings) {
  if (diagnosis?.status === 'FAILED') {
    const raw = diagnosis.rawResponse
    const code = ['aiLimit', 'aiModel', 'aiTimeout'].includes(raw?.code) ? raw.code : failureCode(raw?.error)
    return { ...diagnosis, rawResponse: null, failureCode: code }
  }
  if (diagnosis?.status !== 'COMPLETED') return diagnosis
  const lowConfidence = diagnosis.confidence == null || diagnosis.confidence < settings.lowConfidenceThreshold / 100
  return { ...diagnosis, lowConfidence }
}

export function withReportPhoto({ photoPublicId, ...report }, settings = getSettings()) {
  if (report.diagnosis) report.diagnosis = currentDiagnosis(report.diagnosis, settings)
  return {
    ...report,
    photoUrl: photoPublicId ? `/api/reports/${encodeURIComponent(report.id)}/photo` : null,
  }
}
