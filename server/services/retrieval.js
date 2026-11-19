import 'dotenv/config'
import { GoogleGenAI } from '@google/genai'
import { Pinecone } from '@pinecone-database/pinecone'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
let _index = null

export function retrievalConfigured() {
  return Boolean(process.env.PINECONE_API_KEY && process.env.PINECONE_INDEX && process.env.GEMINI_EMBED_MODEL)
}

export function getIndex() {
  if (_index) return _index
  const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY })
  let idx = pc.index(process.env.PINECONE_INDEX)
  if (process.env.PINECONE_NAMESPACE) idx = idx.namespace(process.env.PINECONE_NAMESPACE)
  _index = idx
  return _index
}

const CROP_ALIASES = {
  rice: ['rice', 'palay', 'bigas'],
  corn: ['corn', 'maize', 'mais'],
  tomato: ['tomato', 'kamatis'],
  banana: ['banana', 'saging', 'cavendish', 'saba'],
}

export function normalizeCrop(raw) {
  const s = String(raw ?? '').toLowerCase()
  for (const [key, names] of Object.entries(CROP_ALIASES)) {
    if (names.some((n) => s.includes(n))) return key
  }
  return null
}

export function buildQueryText({ crop, pestCategory, notes }) {
  return [
    `crop: ${crop}`,
    `issue: ${pestCategory}`,
    notes && notes !== 'none' ? `symptoms observed: ${notes}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function embedTexts(texts, taskType) {
  const config = {}
  if (process.env.EMBED_DIM) config.outputDimensionality = Number(process.env.EMBED_DIM)
  if (taskType && process.env.EMBED_USE_TASK_TYPE !== 'false') config.taskType = taskType
  const res = await ai.models.embedContent({
    model: process.env.GEMINI_EMBED_MODEL,
    contents: texts,
    config,
  })
  const vectors = (res.embeddings || []).map((e) => e.values)
  if (vectors.length !== texts.length || vectors.some((v) => !v?.length)) {
    throw new Error('Embedding response did not match the request')
  }
  return vectors
}

export async function retrieveProfiles({ crop, pestCategory, notes }) {
  if (!retrievalConfigured()) return { profiles: [], grounded: false, reason: 'retrieval not configured' }
  try {
    const [vector] = await embedTexts([buildQueryText({ crop, pestCategory, notes })], 'RETRIEVAL_QUERY')
    const cropKey = normalizeCrop(crop)
    const res = await getIndex().query({
      vector,
      topK: Number(process.env.RETRIEVAL_TOP_K) || 3,
      includeMetadata: true,
      ...(cropKey ? { filter: { crop: { $eq: cropKey } } } : {}),
    })
    const minScore = Number(process.env.RETRIEVAL_MIN_SCORE) || 0
    const profiles = []
    const hits = []

    for (const match of res.matches || []) {
      if ((match.score ?? 0) < minScore) continue
      const rawJson = match.metadata?.profileJson
      if (typeof rawJson === 'string') {
        try {
          const parsed = JSON.parse(rawJson)
          profiles.push(parsed)
          hits.push({ id: match.id, score: match.score, name: parsed.name })
        } catch {
          // skip malformed metadata entry
        }
      }
    }

    return { profiles, grounded: profiles.length > 0, hits }
  } catch (err) {
    return { profiles: [], grounded: false, reason: err.message }
  }
}