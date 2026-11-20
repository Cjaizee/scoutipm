import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SETTINGS_PATH = path.resolve(__dirname, '../../settings.json')

const DEFAULTS = {
  lowConfidenceThreshold: 60,
  severityAlertLevel: 4,
  defaultInterfaceLang: 'en',
  aiDiagnosisLang: 'same',
  allowRegistrations: true,
}

export function getSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
      return { ...DEFAULTS, ...raw }
    }
  } catch {
    
  }
  return { ...DEFAULTS }
}

export function updateSettings(patch) {
  const next = { ...getSettings(), ...patch }
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf8')
  return next
}