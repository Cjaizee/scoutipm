import 'dotenv/config'
import { GoogleGenAI } from '@google/genai'
import { SYSTEM_PROMPT, PROMPT_VERSION, responseSchema, buildUserText } from './prompts.js'
import {
  sanitizeNotes, sanitizeShortField, sanitizeSeverity,
  makeLeakDetector, normalizeDiagnosis,
} from './guardrails.js'
import { retrieveProfiles } from './retrieval.js'

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { apiVersion: 'v1beta' },
})
const TIMEOUT_MS = 60000
const leaks = makeLeakDetector(SYSTEM_PROMPT)

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI request timed out')), ms)),
  ])
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function generateWithFallback(request) {
  const models = [process.env.GEMINI_MODEL || 'gemini-2.5-flash', process.env.GEMINI_FALLBACK_MODEL].filter(Boolean)
  let lastError
  for (const model of models) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await withTimeout(ai.models.generateContent({ ...request, model }), TIMEOUT_MS)
        return { res, model }
      } catch (err) {
        lastError = err
        if (err.status === 429 && /PerDay/i.test(err.message)) break
        const retryable =
          err.status === 503 || err.status === 429 ||
          /timed out|fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/i.test(
            err.message + ' ' + (err.cause?.code || '')
          )
        if (!retryable) throw err
        await sleep(4000 * attempt)
      }
    }
  }
  throw lastError
}

export async function diagnoseReport({ crop, pestCategory, severity, notes, image }) {
  const started = Date.now()
  const safeCrop = sanitizeShortField(crop)
  const safeCategory = sanitizeShortField(pestCategory)
  const safeSeverity = sanitizeSeverity(severity)
  const safeNotes = sanitizeNotes(notes)

  const retrieval = await retrieveProfiles({
    crop: safeCrop,
    pestCategory: safeCategory,
    notes: safeNotes.text,
  })

  const parts = []
  if (image) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.buffer.toString('base64') } })
  }
  parts.push({
    text: buildUserText({
      crop: safeCrop,
      pestCategory: safeCategory,
      severity: safeSeverity,
      notes: safeNotes.text,
      hasImage: Boolean(image),
      profiles: retrieval.profiles,
    }),
  })

  let out
  try {
    out = await generateWithFallback({
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0.2,
      },
    })
  } catch (err) {
    throw new Error(`AI diagnosis failed: ${err.message}`)
  }

  const rawText = out.res.text ?? '{}'
  let parsed = {}
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('AI returned invalid JSON')
  }

  const normalized = normalizeDiagnosis(parsed, {
    hasImage: Boolean(image),
    leaks,
  })

  const latencyMs = Date.now() - started

  return {
    ...normalized,
    model: out.model,
    rawResponse: {
      promptVersion: PROMPT_VERSION,
      model: out.model,
      latencyMs,
      notesFlagged: safeNotes.flagged,
      retrieval: {
        grounded: retrieval.grounded,
        hits: retrieval.hits || [],
        reason: retrieval.reason || null,
      },
      modelOutput: parsed,
    },
  }
}