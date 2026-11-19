import 'dotenv/config'
import { IPM_PROFILES } from '../data/ipmProfiles.js'
import { embedTexts, getIndex, retrievalConfigured } from '../services/retrieval.js'

const MAX_VECTORS = 100

async function run() {
  if (!retrievalConfigured()) {
    throw new Error('Missing PINECONE_API_KEY, PINECONE_INDEX, or GEMINI_EMBED_MODEL in .env')
  }
  if (IPM_PROFILES.length > MAX_VECTORS) {
    throw new Error(`Profile count (${IPM_PROFILES.length}) exceeds Pinecone cap of ${MAX_VECTORS}`)
  }

  console.log(`Embedding ${IPM_PROFILES.length} IPM profiles...`)
  const texts = IPM_PROFILES.map(
    (p) => `${p.name} | Crop: ${p.crop} | Category: ${p.category}\nSymptoms: ${p.symptoms}\nIPM: ${p.cultural} ${p.biological}`
  )

  const vectors = await embedTexts(texts, 'RETRIEVAL_DOCUMENT')

  const records = IPM_PROFILES.map((profile, i) => ({
    id: profile.id,
    values: vectors[i],
    metadata: {
      crop: profile.crop,
      category: profile.category,
      name: profile.name,
      profileJson: JSON.stringify(profile),
    },
  }))

  const index = getIndex()
  await index.upsert({ records })

  console.log(`Successfully upserted ${records.length}/${MAX_VECTORS} vectors to Pinecone.`)
}

run().catch((err) => {
  console.error('Ingestion failed:', err)
  process.exit(1)
})