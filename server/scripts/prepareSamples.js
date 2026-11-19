import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const SAMPLES_DIR = path.join(ROOT, 'samples')
const LABELS_FILE = path.join(ROOT, 'eval', 'labels.csv')
const EXT = new Set(['.jpg', '.jpeg', '.png', '.webp'])

// Keys are lowercase. Aliases are matched as substrings of the AI's answer.
// Avoid generic words like "blight" or "spot" that would match several classes.
const ALIASES = {
  'bacterial spot': 'bacterial spot|xanthomonas',
  'early blight': 'early blight|alternaria solani',
  'late blight': 'late blight|phytophthora infestans',
  'leaf mold': 'leaf mold|leaf mould|passalora|fulvia',
  'septoria leaf spot': 'septoria',
  'spider mites two-spotted spider mite': 'spider mite|tetranychus',
  'target spot': 'target spot|corynespora',
  'tomato yellow leaf curl virus': 'yellow leaf curl|tylcv|begomovirus',
  'tomato mosaic virus': 'mosaic|tomv|tobamovirus',
  'cercospora leaf spot gray leaf spot': 'gray leaf spot|grey leaf spot|cercospora',
  'common rust': 'common rust|puccinia sorghi',
  'northern leaf blight': 'northern corn leaf blight|northern leaf blight|exserohilum turcicum',
  'healthy': 'healthy|no pest|no disease|no visible|no signs',
}

// Usage: node scripts/prepareSamples.js "<datasetDir>" <Crop> [perClass=5]
const [datasetDir, crop, perClassArg = '5'] = process.argv.slice(2)
if (!datasetDir || !crop) {
  console.log('Usage: node scripts/prepareSamples.js "<datasetDir>" <Crop> [perClass]')
  process.exit(1)
}
const perClass = Number(perClassArg)

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(42)
const shuffle = (arr) => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const csvEscape = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

fs.mkdirSync(SAMPLES_DIR, { recursive: true })
fs.mkdirSync(path.dirname(LABELS_FILE), { recursive: true })
if (!fs.existsSync(LABELS_FILE)) fs.writeFileSync(LABELS_FILE, 'file,crop,truth,aliases,notes\n')
const labelsText = fs.readFileSync(LABELS_FILE, 'utf8')

const slug = crop.toLowerCase().replace(/\s+/g, '')
let counter = fs.readdirSync(SAMPLES_DIR)
  .map((f) => f.match(new RegExp(`^${slug}(\\d+)\\.`)))
  .filter(Boolean).map((m) => Number(m[1]))
  .reduce((a, b) => Math.max(a, b), 0)

const classes = fs.readdirSync(datasetDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.toLowerCase().includes(crop.toLowerCase()))
if (!classes.length) { console.log(`No folders containing "${crop}" in ${datasetDir}`); process.exit(1) }

const source = path.basename(datasetDir)
let added = 0
for (const dir of classes) {
  const files = fs.readdirSync(path.join(datasetDir, dir.name))
    .filter((f) => EXT.has(path.extname(f).toLowerCase()))
    .filter((f) => !labelsText.includes(`class=${dir.name}; orig=${f}`)) // skip photos already added
  const pick = shuffle(files).slice(0, perClass)

  const rawLabel = dir.name.split('___')[1] || dir.name
  let truth = rawLabel
    .replace(/^\([^)]+\)_*/i, '') // removes "(maize)_" or "(maize)___"
    .replace(/_/g, ' ')
    .trim()
  truth = truth.charAt(0).toUpperCase() + truth.slice(1)
  const aliases = ALIASES[truth.toLowerCase()] || ''
  if (!aliases) console.log(`  (no aliases defined for "${truth}", add them to ALIASES)`)

  for (const f of pick) {
    counter++
    const ext = path.extname(f).toLowerCase()
    const newName = `${slug}${String(counter).padStart(2, '0')}${ext}`
    fs.copyFileSync(path.join(datasetDir, dir.name, f), path.join(SAMPLES_DIR, newName))
    fs.appendFileSync(LABELS_FILE,
      [newName, crop, truth, aliases, `lab; src=${source}; class=${dir.name}; orig=${f}`]
        .map(csvEscape).join(',') + '\n')
    added++
  }
  console.log(`${truth}: ${pick.length} photo(s)`)
}
console.log(`\nAdded ${added} photos to samples/ and labels.csv`)