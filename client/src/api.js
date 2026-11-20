const API_BASE = import.meta.env.VITE_API_URL || '/api'

export function getToken() {
  return localStorage.getItem('sipm.token') || ''
}

export function setToken(token) {
  if (token) localStorage.setItem('sipm.token', token)
  else localStorage.removeItem('sipm.token')
}

export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {})
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, cache: 'no-store', headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`)
  }
  return data
}