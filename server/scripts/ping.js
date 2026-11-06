import 'dotenv/config'
import { GoogleGenAI } from '@google/genai'

console.log('model:', process.env.GEMINI_MODEL, '| key set:', !!process.env.GEMINI_API_KEY)

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
const t = Date.now()
try {
  const r = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL,
    contents: 'Say hello in 3 words',
  })
  console.log(r.text, `(${Date.now() - t}ms)`)
} catch (e) {
  console.error('ERROR:', e.status, e.message)
}