import 'dotenv/config'
import { GoogleGenAI, Type } from '@google/genai'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
const LOW_CONFIDENCE_THRESHOLD = 0.5
const TIMEOUT_MS = 30000

//guardrail
const SYSTEM_PROMPT = `You are an agricultural extension assistant helping field scouts
in the Philippines do Integrated Pest Management (IPM) scouting.
Crops are commonly rice, corn, tomato, eggplant, banana and leafy vegetables.

Rules:
- Base your answer on the scout's notes and the photo (if provided).
- If the photo is unclear or the evidence is weak, say so and give LOW confidence.
- Never claim certainty. Suggest the most likely cause only.
- Recommend IPM-first actions: continued monitoring, field sanitation, cultural and
  biological controls. Mention chemical control only as a last resort and advise
  consulting a local agriculturist or the municipal agriculture office for it.
- Keep recommendedAction under 60 words, in plain language.`

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    likelyCause: { type: Type.STRING },
    confidence: { type: Type.NUMBER, description: '0 to 1' },
    recommendedAction: { type: Type.STRING },
  },
  required: ['likelyCause', 'confidence', 'recommendedAction'],
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('AI request timed out')), ms)
    ),
  ])
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function generateWithFallback(request) {
  const models = [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(Boolean)
  let lastError
  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await withTimeout(
          ai.models.generateContent({ ...request, model }),
          TIMEOUT_MS
        )
        return { res, model }
      } catch (err) {
        lastError = err
        // Daily quota is gone for this model: retrying is pointless, go to the next model
        if (err.status === 429 && /PerDay/i.test(err.message)) break
        const retryable =
          err.status === 503 || err.status === 429 ||
          /timed out|fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/i.test(
            err.message + ' ' + (err.cause?.code || '')
          )
        if (!retryable) throw err          // bad key, bad model ID, etc. Fail fast
        await sleep(2000 * attempt)        // short backoff, then retry
      }
    }
  }
  throw lastError
}

export async function diagnoseReport({ crop, pestCategory, severity, notes, field, image }) {
  // image (optional): { buffer: Buffer, mimeType: 'image/jpeg' }
  const parts = []
  if (image) {
    parts.push({
      inlineData: { mimeType: image.mimeType, data: image.buffer.toString('base64') },
    })
  }
  parts.push({
    text: `Crop: ${crop}
Field: ${field || 'not specified'}
Reported category: ${pestCategory}
Severity (1-5, scout's estimate): ${severity}
Scout notes: ${notes || 'none'}
${image ? 'A photo is attached.' : 'No photo provided.'}`,
  })

  let response, usedModel
  try {
    const out = await generateWithFallback({
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0.2,
      },
    })
    response = out.res
    usedModel = out.model
  } catch (err) {
    throw new Error(`AI diagnosis failed: ${err.message}`)
  }

  let parsed
  try {
    parsed = JSON.parse(response.text)
  } catch {
    throw new Error('AI returned invalid JSON')
  }

  // Validate and clamp. Don't trust the model for the flag.
  const confidence = Math.min(1, Math.max(0, Number(parsed.confidence) || 0))
  return {
    likelyCause: String(parsed.likelyCause || 'Unknown'),
    confidence,
    recommendedAction: String(parsed.recommendedAction || 'Consult a local agriculturist.'),
    lowConfidence: confidence < LOW_CONFIDENCE_THRESHOLD,
    model: usedModel,
  }
}