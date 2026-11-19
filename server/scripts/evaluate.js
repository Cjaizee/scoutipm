import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { diagnoseReport } from '../services/aiService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const SAMPLES_DIR = path.join(ROOT, 'samples')
const LABELS_FILE = path.join(ROOT, 'eval', 'labels.csv')
const RESULTS_DIR = path.join(ROOT, 'eval', 'results')

const DELAY_MS = 5000                 // stay under free-tier rate limits
const MAX_BYTES = 10 * 1024 * 1024    // skip huge photos (resize them first)
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const COLUMNS = ['file', 'crop', 'truth', 'predicted', 'confidence', 'lowConfidence',
  'model', 'auto_correct', 'manual_correct', 'recommendedAction']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- CSV helpers (no dependencies) ----------
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '')
  const rows = []
  let row = [], field = '', inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') inQuotes = false
      else field += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (c !== '\r') field += c
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  const clean = rows.filter((r) => r.some((x) => x.trim() !== ''))
  const [header, ...data] = clean
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

function csvEscape(v) {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const toLine = (obj) => COLUMNS.map((c) => csvEscape(obj[c])).join(',') + '\n'

// ---------- Matching ----------
function autoCorrect(predicted, truth, aliases) {
  const p = predicted.toLowerCase()
  const terms = [truth, ...(aliases || '').split('|')]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return terms.some((t) => p.includes(t))
}

// ---------- RUN: call the AI on every labeled photo ----------
async function run(tag) {
  if (!fs.existsSync(LABELS_FILE)) throw new Error(`Missing ${LABELS_FILE}`)
  fs.mkdirSync(RESULTS_DIR, { recursive: true })
  const outFile = path.join(RESULTS_DIR, `${tag}.csv`)

  const labels = parseCsv(fs.readFileSync(LABELS_FILE, 'utf8'))
  const done = new Set()
  if (fs.existsSync(outFile)) {
    parseCsv(fs.readFileSync(outFile, 'utf8')).forEach((r) => done.add(r.file))
  } else {
    fs.writeFileSync(outFile, COLUMNS.join(',') + '\n')
  }

  const todo = labels.filter((l) => !done.has(l.file))
  console.log(`Tag "${tag}": ${labels.length} labeled, ${done.size} already done, ${todo.length} to run`)

  const failed = []
  for (const [i, l] of todo.entries()) {
    const filePath = path.join(SAMPLES_DIR, l.file)
    const mimeType = MIME[path.extname(l.file).toLowerCase()]
    if (!fs.existsSync(filePath)) { failed.push(`${l.file} (file not found)`); continue }
    if (!mimeType) { failed.push(`${l.file} (unsupported type)`); continue }
    const buffer = fs.readFileSync(filePath)
    if (buffer.length > MAX_BYTES) { failed.push(`${l.file} (over 10MB, resize it)`); continue }

    try {
      const r = await diagnoseReport({
        crop: l.crop,
        pestCategory: 'Not sure',
        severity: 3,
        notes: l.notes || '',
        image: { buffer, mimeType },
      })
      fs.appendFileSync(outFile, toLine({
        file: l.file, crop: l.crop, truth: l.truth,
        predicted: r.likelyCause, confidence: r.confidence, lowConfidence: r.lowConfidence,
        model: r.model,
        auto_correct: autoCorrect(r.likelyCause, l.truth, l.aliases) ? 'yes' : 'no',
        manual_correct: '',
        recommendedAction: r.recommendedAction,
      }))
      console.log(`[${i + 1}/${todo.length}] ${l.file} -> ${r.likelyCause} (${r.confidence})`)
    } catch (err) {
      failed.push(`${l.file} (${err.message})`)
      console.log(`[${i + 1}/${todo.length}] ${l.file} FAILED: ${err.message}`)
    }
    await sleep(DELAY_MS)
  }

  console.log(`\nSaved to ${outFile}`)
  if (failed.length) {
    console.log(`\n${failed.length} failed (re-run the same command to retry only these):`)
    failed.forEach((f) => console.log(' -', f))
  }
  console.log('\nNext: open the CSV, review every row, and fill manual_correct with yes/no where auto_correct is wrong.')
}

// ---------- REPORT: accuracy, calibration, mistakes ----------
function isYes(v) { return ['yes', 'y', '1', 'true'].includes(String(v).toLowerCase()) }

function loadResults(tag) {
  const file = path.join(RESULTS_DIR, `${tag}.csv`)
  if (!fs.existsSync(file)) throw new Error(`No results for "${tag}" (${file})`)

  const labelMap = new Map()
  if (fs.existsSync(LABELS_FILE)) {
    parseCsv(fs.readFileSync(LABELS_FILE, 'utf8')).forEach((l) => labelMap.set(l.file, l))
  }

  return parseCsv(fs.readFileSync(file, 'utf8')).map((r) => {
    const label = labelMap.get(r.file)
    const truth = label ? label.truth : r.truth
    const aliases = label ? label.aliases : ''
    const isAutoCorrect = label ? autoCorrect(r.predicted, truth, aliases) : isYes(r.auto_correct)

    return {
      ...r,
      truth,
      confidence: Number(r.confidence),
      correct: r.manual_correct !== '' ? isYes(r.manual_correct) : isAutoCorrect,
      reviewed: r.manual_correct !== '',
      lowConfidence: String(r.lowConfidence).toLowerCase() === 'true',
    }
  })
}

const pct = (x) => (x * 100).toFixed(1) + '%'
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)

function summarize(rows) {
  const n = rows.length
  const acc = mean(rows.map((r) => (r.correct ? 1 : 0)))
  const brier = mean(rows.map((r) => (r.confidence - (r.correct ? 1 : 0)) ** 2))

  const bins = [[0, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.0001]]
  let ece = 0
  const calibration = bins.map(([lo, hi]) => {
    const b = rows.filter((r) => r.confidence >= lo && r.confidence < hi)
    const a = mean(b.map((r) => (r.correct ? 1 : 0)))
    const c = mean(b.map((r) => r.confidence))
    if (b.length) ece += (b.length / n) * Math.abs(a - c)
    return {
      'stated confidence': `${lo.toFixed(1)} - ${Math.min(hi, 1).toFixed(1)}`,
      count: b.length,
      'avg stated': b.length ? c.toFixed(2) : '-',
      'actual accuracy': b.length ? pct(a) : '-',
    }
  })
  return { n, acc, brier, ece, calibration }
}

function groupBy(rows, key) {
  const m = {}
  rows.forEach((r) => { (m[r[key]] ||= []).push(r) })
  return Object.entries(m).map(([k, v]) => ({
    [key]: k, count: v.length, correct: v.filter((r) => r.correct).length,
    accuracy: pct(mean(v.map((r) => (r.correct ? 1 : 0)))),
  }))
}

function report(tags) {
  const overall = []
  for (const tag of tags) {
    const rows = loadResults(tag)
    const s = summarize(rows)
    const unreviewed = rows.filter((r) => !r.reviewed).length
    const low = rows.filter((r) => r.lowConfidence)
    const high = rows.filter((r) => !r.lowConfidence)

    console.log(`\n==================== ${tag} ====================`)
    console.log(`Photos: ${s.n}   Accuracy: ${pct(s.acc)}   Brier: ${s.brier.toFixed(3)}   ECE: ${s.ece.toFixed(3)}`)
    if (unreviewed) console.log(`Note: ${unreviewed} rows not manually reviewed (using auto_correct).`)
    console.log(`Flagged low-confidence: ${low.length} (accuracy ${low.length ? pct(mean(low.map((r) => (r.correct ? 1 : 0)))) : '-'})`)
    console.log(`Not flagged:           ${high.length} (accuracy ${high.length ? pct(mean(high.map((r) => (r.correct ? 1 : 0)))) : '-'})`)

    console.log('\nCalibration (is stated confidence honest?)')
    console.table(s.calibration)
    console.log('By crop')
    console.table(groupBy(rows, 'crop'))
    console.log('By true label')
    console.table(groupBy(rows, 'truth'))

    const wrong = rows.filter((r) => !r.correct)
    if (wrong.length) {
      console.log('Mistakes (truth -> predicted)')
      console.table(wrong.map((r) => ({ file: r.file, truth: r.truth, predicted: r.predicted, confidence: r.confidence })))
    }
    overall.push({ tag, photos: s.n, accuracy: pct(s.acc), brier: s.brier.toFixed(3), ece: s.ece.toFixed(3) })
  }
  if (tags.length > 1) {
    console.log('\n==================== COMPARISON ====================')
    console.table(overall)
  }
}

// ---------- CLI ----------
const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'run') await run(args[0] || 'baseline')
else if (cmd === 'report') report(args.length ? args : ['baseline'])
else console.log('Usage:\n  node scripts/evaluate.js run <tag>\n  node scripts/evaluate.js report <tag> [tag2 ...]')