const API_BASE = import.meta.env.VITE_API_URL || '/api'

export function getToken() {
  return localStorage.getItem('sipm.token') || ''
}

export function setToken(token) {
  if (token) localStorage.setItem('sipm.token', token)
  else localStorage.removeItem('sipm.token')
}

export async function apiFetch(path, options = {}) {
  if (navigator.onLine === false) throw new TypeError('You are offline. Your session is kept on this device.')
  const headers = new Headers(options.headers || {})
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, cache: 'no-store', headers })
  if (res.ok && res.headers.get('content-type')?.startsWith('image/')) return res.blob()
  const data = await res.json().catch(() => ({}))

  const invalidSession = res.status === 401 && data?.error?.code === 'UNAUTHORIZED'
    && navigator.onLine !== false && token === getToken()
  if (invalidSession && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
    setToken('')
    if (path !== '/auth/me' && window.location.pathname !== '/login') {
      window.location.href = '/login'
    }
    const error = new Error('Session expired. Please log in again.')
    error.status = 401
    error.invalidSession = true
    throw error
  }

  if (!res.ok) {
    const error = new Error(data?.error?.message || `Request failed (${res.status})`)
    error.status = res.status
    throw error
  }
  return data
}
