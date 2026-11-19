import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { diagnoseReport } from '../services/aiService.js'

// Expected folder layout:
// server/eval/samples/
//   tomato/early_blight_01.jpg
//   rice/brown_planthopper_01.jpg
//   corn/fall_armyworm_01.jpg
//   banana/black_sigatoka_01.jpg
//   invalid/shoe_01.jpg

const SAMPLES_DIR = path.resolve('eval/samples')

function getMimeType(file) {
  const ext = path.extname(file).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  return 'image/jpeg'
}

async function run() {
  let folders
  try {
    folders = await fs.readdir(SAMPLES_DIR, { withFileTypes: true })
  } catch {
    console.error(`Create ${SAMPLES_DIR} with subfolders (tomato, rice, corn, banana, invalid) containing test images.`)
    process.exit(1)
  }

  const results = []

  for (const dirent of folders) {
    if (!dirent.isDirectory()) continue
    const cropFolder = dirent.name
    const folderPath = path.join(SAMPLES_DIR, cropFolder)
    const files = await fs.readdir(folderPath)

    for (const file of files) {
      if (!/\.(jpe?g|png|webp)$/i.test(file)) continue
      const filePath = path.join(folderPath, file)
      const buffer = await fs.readFile(filePath)
      const expectedLabel = path.parse(file).name.replace(/_\d+$/, '').replace(/_/g, ' ')

      const cropInput = cropFolder === 'invalid' ? 'tomato' : cropFolder
      const diagnosis = await diagnoseReport({
        crop: cropInput,
        pestCategory: 'pest or disease',
        severity: 3,
        notes: `Field check sample (${expectedLabel})`,
        image: { buffer, mimeType: getMimeType(file) },
      })

      results.push({
        crop: cropFolder,
        expected: expectedLabel,
        predicted: diagnosis.likelyCause,
        secondary: diagnosis.secondaryCause || '-',
        confidence: diagnosis.confidence,
        valid: diagnosis.imageValid,
        lowConf: diagnosis.isLowConfidence,
        ms: diagnosis.rawResponse.latencyMs,
      })

      // Small delay to respect free-tier RPM limits
      await new Promise((r) => setTimeout(r, 1500))
    }
  }

  console.table(results)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})