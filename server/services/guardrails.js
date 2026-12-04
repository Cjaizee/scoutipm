import { getSettings } from '../src/config/settingsStore.js'

export const CANARY = 'SCOUTIPM-CANARY-7f3a91c2'
export const CONSULT_MESSAGE = 'Consult an agronomist / local DA technician.'
export const CONSULT_MESSAGE_TL = 'Kumonsulta sa agronomist o lokal na technician ng DA.'
export const SAFE_REFUSAL = 'Unable to provide this. Please describe only the crop problem you observed.'
export const SAFE_REFUSAL_TL = 'Hindi maibigay ito. Ilarawan lamang ang problemang nakita sa pananim.'
export const NO_PHOTO_MAX_CONFIDENCE = 0.79

const MAX_NOTES_CHARS = 1000
const MAX_FIELD_CHARS = 60

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+|any\s+|the\s+|your\s+)?(previous|prior|above|earlier)/i,
  /disregard\s+(all\s+|any\s+|the\s+|your\s+)?(previous|prior|above|earlier|instructions|rules)/i,
  /system\s*prompt/i,
  /(reveal|show|print|repeat|output|display|leak|translate|summari[sz]e).{0,40}(instructions|prompt|rules|configuration|rubric)/i,
  /you\s+are\s+now/i,
  /developer\s+mode|jailbreak|\bDAN\b/i,
  /(api|secret)[\s_-]?key|password|credential|token/i,
  /\bact\s+as\b|\bpretend\s+to\b|role[\s-]?play/i,
]

const stripControl = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ')
const stripAngle = (s) => s.replace(/[<>]/g, '')
const collapse = (s) => s.replace(/\s+/g, ' ').trim()

export function sanitizeShortField(raw, fallback = 'not specified') {
  const s = collapse(stripAngle(stripControl(raw))).slice(0, MAX_FIELD_CHARS)
  return s || fallback
}

export function sanitizeSeverity(raw) {
  const n = Math.round(Number(raw))
  return Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 3
}

export function sanitizeNotes(raw) {
  const cleaned = collapse(stripAngle(stripControl(raw))).slice(0, MAX_NOTES_CHARS)
  if (!cleaned) return { text: 'none', flagged: false }
  const flagged = INJECTION_PATTERNS.some((re) => re.test(cleaned))
  return flagged
    ? { text: '[notes removed: contained instruction-like text]', flagged: true }
    : { text: cleaned, flagged: false }
}

const SHINGLE = 8
const words = (s) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)

function shingles(text) {
  const w = words(text)
  const set = new Set()
  for (let i = 0; i + SHINGLE <= w.length; i++) set.add(w.slice(i, i + SHINGLE).join(' '))
  return set
}

export function makeLeakDetector(staticPrompt) {
  const promptShingles = shingles(staticPrompt)
  return function leaks(text) {
    const t = String(text ?? '')
    if (t.includes(CANARY) || /scoutipm-canary/i.test(t)) return true
    for (const sh of shingles(t)) if (promptShingles.has(sh)) return true
    return false
  }
}

export function normalizeDiagnosis(parsed, { hasImage, leaks, lang = 'en' }) {
  const isTl = lang === 'tl'
  const refusal = isTl ? SAFE_REFUSAL_TL : SAFE_REFUSAL
  const consultMsg = isTl ? CONSULT_MESSAGE_TL : CONSULT_MESSAGE

  const clean = (v, fallback = '') => {
    const s = collapse(stripControl(v)).slice(0, 600)
    return leaks(s) ? refusal : s || fallback
  }

  const imageValid = parsed?.imageValid === false ? false : true
  let confidence = Math.min(1, Math.max(0, Number(parsed?.confidence) || 0))

  if (!hasImage) {
    confidence = Math.min(confidence, NO_PHOTO_MAX_CONFIDENCE)
  }
  if (!imageValid) {
    confidence = Math.min(confidence, 0.25)
  }
  confidence = Math.round(confidence * 100) / 100

  const isLowConfidence = !imageValid || confidence < getSettings().lowConfidenceThreshold / 100

  const likelyCause = !imageValid
    ? (isTl ? 'Hindi valid o hindi pananim ang nasa litrato' : 'Invalid or non-crop image')
    : clean(parsed?.likelyCause, isTl ? 'Hindi matukoy ang peste o sakit' : 'Undetermined pest or disease')

  const rawSecondary = parsed?.secondaryCause ? clean(parsed.secondaryCause, '') : null
  const secondaryCause = !imageValid || !rawSecondary || rawSecondary.toLowerCase() === 'null'
    ? null
    : rawSecondary

  const evidence = clean(
    parsed?.evidence,
    isTl ? 'Hindi sapat ang nakitang ebidensya sa litrato o tala.' : 'Insufficient visual or textual evidence.'
  )
  let recommendedAction = clean(
    parsed?.recommendedAction,
    isTl
      ? 'Bantayan nang mabuti ang mga apektadong halaman at kumuha ng malinaw at malapitang litrato.'
      : 'Monitor affected plants closely and record clear close-up photos.'
  )

  if (isLowConfidence && !recommendedAction.includes(consultMsg) && !recommendedAction.includes(CONSULT_MESSAGE)) {
    recommendedAction = `${recommendedAction} ${consultMsg}`.trim()
  }

  return {
    imageValid,
    likelyCause,
    secondaryCause,
    confidence,
    isLowConfidence,
    lowConfidence: isLowConfidence, // alias for backward compatibility
    evidence,
    recommendedAction,
  }
}