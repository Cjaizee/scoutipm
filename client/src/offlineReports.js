import { apiFetch, getToken } from './api.js'

const DB_NAME = 'scoutipm-offline-v1'
let database

function openDB() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('reports', { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { database = null; reject(request.error) }
  })
  return database
}

async function transaction(store, mode, operation) {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const request = operation(tx.objectStore(store))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error || new Error('Local storage transaction failed.'))
    tx.onerror = () => reject(tx.error)
  })
}

export async function saveLocalReport(report) {
  await transaction('reports', 'readwrite', store => store.put(report))
  window.dispatchEvent(new Event('offline-reports-changed'))
  return report
}

export async function localReports(userId) {
  const all = await transaction('reports', 'readonly', store => store.getAll())
  return all.filter(report => report.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Decode only to bind local data to a session. The server still verifies the JWT.
export function sessionUserId() {
  try {
    const part = getToken().split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(part)).sub || null
  } catch { return null }
}

// Field choices live only for this open app session, separately for each account.
const sessionFields = new Map()
export async function availableFields(userId) {
  try {
    const data = await apiFetch('/fields')
    sessionFields.set(userId, data.fields || [])
    return data.fields || []
  } catch (err) {
    if (err.status && err.status < 500) throw err
    const fields = sessionFields.get(userId)
    if (!fields) throw new Error('Load fields while online before saving offline reports. Keep this app open.')
    return fields
  }
}

export async function queueReport(userId, values) {
  if (!userId || sessionUserId() !== userId) throw new Error('Please sign in to save this report.')
  if (!(values.photo instanceof Blob) || !values.photo.size) throw new Error('A photo is required.')
  if (!values.fieldId) throw new Error('Please select a field.')
  const report = {
    ...values, id: crypto.randomUUID(), userId,
    createdAt: new Date().toISOString(), status: 'pending', message: 'Saved on this device. Waiting to sync.',
  }
  try { return await saveLocalReport(report) } catch {
    throw new Error('Could not save on this device. Storage may be full or unavailable. Keep this form open and try again.')
  }
}

export function reportFormData(report) {
  const form = new FormData()
  form.append('clientRequestId', report.id)
  form.append('photo', report.photo, 'scout-photo.jpg')
  for (const key of ['fieldId', 'pestCategory', 'severity', 'notes', 'latitude', 'longitude']) {
    if (report[key] !== '' && report[key] != null) form.append(key, String(report[key]))
  }
  return form
}

let activeSync = null
export function syncReports(userId) {
  if (activeSync) return activeSync
  const run = async () => {
    if (!navigator.onLine || sessionUserId() !== userId) return
    for (const report of await localReports(userId)) {
      if (report.status === 'synced' || report.status === 'failed') continue
      if (!navigator.onLine || sessionUserId() !== userId) break
      await saveLocalReport({ ...report, status: 'syncing', message: 'Uploading report. AI diagnosis runs online.' })
      // Saving to IndexedDB yields control; the account may have changed meanwhile.
      if (sessionUserId() !== userId) break
      try {
        const data = await apiFetch('/reports', {
          method: 'POST', body: reportFormData(report), signal: AbortSignal.timeout(120000),
        })
        if (!data.report?.id) throw new Error('The server did not confirm this report. It will be retried.')
        // Keep a receipt but release the locally stored photo only after acknowledgement.
        await saveLocalReport({
          ...report, photo: null, status: 'synced', serverId: data.report.id,
          message: data.report.diagnosis?.status === 'COMPLETED'
            ? 'Synced. AI diagnosis is available.'
            : 'Synced. Open the report to check the AI diagnosis status.',
        })
        window.dispatchEvent(new Event('offline-report-synced'))
      } catch (err) {
        const failed = err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status)
        await saveLocalReport({
          ...report, status: failed ? 'failed' : 'pending',
          message: err.status === 401 ? 'Sign in to the same account to resume sync.'
            : failed ? `Needs attention: ${err.message}`
              : err.status === 429 ? 'Sync limit reached. Your report is saved and will retry automatically.'
                : 'Saved on this device. Sync will retry when the connection is available.',
        })
        if (!failed) break
      }
    }
  }
  // A cross-tab lock avoids simultaneous upload attempts; report IDs also protect the server.
  const work = () => navigator.locks
    ? navigator.locks.request('scoutipm-report-sync', run)
    : run()
  activeSync = Promise.resolve().then(work).finally(() => { activeSync = null })
  return activeSync
}
