import fs from 'node:fs'
import path from 'node:path'
import { diagnoseReport } from '../services/aiService.js'

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Usage: node scripts/testDiagnose.js samples/a.jpg samples/b.jpg
const files = process.argv.slice(2)

if (files.length === 0) {
  const result = await diagnoseReport({
    crop: 'Tomato',
    pestCategory: 'Insect - chewing/leaf damage',
    severity: 3,
    notes: 'Holes in leaves, some green caterpillars seen in the morning.',
  })
  console.log(result)
} else {
  for (const file of files) {
    const mimeType = MIME[path.extname(file).toLowerCase()]
    if (!mimeType) { console.log(`Skipping ${file}: unsupported type`); continue }
    const result = await diagnoseReport({
      crop: 'Tomato',
      pestCategory: 'Not sure',
      severity: 3,
      notes: '',
      image: { buffer: fs.readFileSync(file), mimeType },
    })
    console.log(file, result)
    await sleep(7000) // stay under free-tier rate limits
  }
}