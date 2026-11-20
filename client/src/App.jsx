import { useState, useEffect, useCallback } from 'react'
import { Routes, Route, Navigate, Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { apiFetch, getToken, setToken } from './api.js'
import OfflineReports from './OfflineReports.jsx'
import { availableFields, queueReport, syncReports } from './offlineReports.js'
import { LangProvider, useLang } from './i18n.jsx'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts'

const SV = ['', 'Low', 'Mild', 'Moderate', 'High', 'Critical']
const CATS = ['Insect', 'Disease', 'Weed', 'Nutrient deficiency', 'Other']
const CAT_LABEL = {
  INSECT: 'Insect',
  DISEASE: 'Disease',
  WEED: 'Weed',
  NUTRIENT_DEFICIENCY: 'Nutrient deficiency',
  OTHER: 'Other',
}
const CROPS = ['Rice', 'Corn', 'Tomato', 'Banana', 'Other']

async function compressImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image.')
  if (file.size > 5 * 1048576) throw new Error('Photo is larger than 5 MB. Choose a smaller one.')
  let img
  try {
    if (typeof createImageBitmap === 'function') {
      img = await createImageBitmap(file)
    } else {
      // Decode entirely on the device, including browsers without ImageBitmap.
      const source = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      img = await new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = source
      })
    }
  } catch { throw new Error('This file could not be read as an image.') }
  try {
    const scale = Math.min(1, 800 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    if (!blob) throw new Error('Failed to compress image.')
    return { blob, previewUrl: canvas.toDataURL('image/jpeg', 0.8) }
  } finally { img.close?.() }
}

function StatusBadge({ diagnosis }) {
  const status = diagnosis?.status || 'PENDING'
  const map = {
    COMPLETED: ['Done', ''],
    PENDING: ['Analyzing', 'inf'],
    FAILED: ['Failed', 'hi'],
    REJECTED: ['Not relevant', 'mo'],
  }
  const [label, cls] = map[status] || ['Pending', 'inf']
  return (
    <span className={`b ${cls}`}>
      <i />
      {label}
    </span>
  )
}

function SeverityBadge({ n }) {
  const cls = n === 5 ? 'crit' : n === 4 ? 'hi' : n === 3 ? 'mo' : ''
  return (
    <span className={`b ${cls}`}>
      <i />
      {n} · {SV[n]}
    </span>
  )
}

function LeafMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
        <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
      </svg>
    </span>
  )
}

function Shell({ user, onLogout, toastMsg, children, title }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { lang, setLang, t } = useLang()
  const isAdmin = user?.role === 'ADMIN'

  const items = [
  ['/dashboard', '▦', t('dashboard')],
  ['/reports', '▤', t('reports')],
  ['/fields', '❦', t('fields')],
  ...(isAdmin
    ? [
        ['/users', '☺', 'Users'],
        ['/review', '✦', t('aiReview')],
        ['/settings', '⚙', 'Settings'],
      ]
    : [['/profile', '☺', t('profile')]]),
  ]

  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className={`app ${collapsed ? 'c' : ''} ${mobileOpen ? 'o' : ''}`} id="app">
      <aside aria-label="Main">
        <div className="brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <LeafMark />
            <span className="lb">ScoutIPM</span>
          </div>
          <button
            type="button"
            onClick={() => (window.innerWidth < 900 ? setMobileOpen(!mobileOpen) : setCollapsed(!collapsed))}
            aria-label="Toggle menu"
            style={{ border: 0, background: 'none', color: 'var(--mu)', cursor: 'pointer', fontSize: 16 }}
          >
            ☰
          </button>
        </div>

        <Link className="new-report-cta" to="/report/new" onClick={() => setMobileOpen(false)}>
          <span className="lb">{t('newReport')}</span>
          <span className="new-report-plus">＋</span>
        </Link>

        {items.map(([path, icon, label]) => {
          const active =
            path === '/reports'
              ? location.pathname === '/reports' || location.pathname.startsWith('/report/')
              : location.pathname.startsWith(path)
          return (
            <Link
              key={path}
              className={`nv ${active ? 'on' : ''}`}
              to={path}
              onClick={() => setMobileOpen(false)}
            >
              <span className="ico">{icon}</span>
              <span className="lb">{label}</span>
            </Link>
          )
        })}

        <div style={{ flex: 1 }} />

        <div className="lang-switch lb" role="group" aria-label="Language">
          <button
            type="button"
            className={`lang-pill ${lang === 'en' ? 'active' : ''}`}
            onClick={() => setLang('en')}
          >
            EN
          </button>
          <button
            type="button"
            className={`lang-pill ${lang === 'tl' ? 'active' : ''}`}
            onClick={() => setLang('tl')}
          >
            Tagalog
          </button>
        </div>

        <Link to="/profile" className="user-card" onClick={() => setMobileOpen(false)}>
          <span className="user-avatar">{initials}</span>
          <span className="lb" style={{ lineHeight: 1.25 }}>
            <b style={{ fontSize: 13 }}>{user.name}</b>
            <br />
            <span className="mu" style={{ fontSize: 11 }}>{isAdmin ? 'Admin' : 'User'}</span>
          </span>
        </Link>

        <button type="button" className="logout-btn" onClick={onLogout}>
          <span style={{ width: 34, textAlign: 'center', fontSize: 15 }}>⇥</span>
          <span className="lb">{t('logout')}</span>
        </button>
      </aside>

      <div style={{ minWidth: 0 }}>
        <div className="top">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Open menu"
            style={{ border: '1px solid var(--border)', background: 'var(--surface)', borderRadius: 8, padding: '6px 10px' }}
          >
            ☰
          </button>
          <h3>{title}</h3>
        </div>
        <main>{children}</main>
      </div>

      <nav className="bot" aria-label="Primary">
        <Link className={location.pathname === '/dashboard' ? 'on' : ''} to="/dashboard"><span>▦</span>{t('dashboard')}</Link>
        <Link className={location.pathname === '/reports' ? 'on' : ''} to="/reports"><span>▤</span>{t('reports')}</Link>
        <Link to="/report/new"><span className="brand-mark" style={{ width: 36, height: 36, marginTop: -14 }}>＋</span>New</Link>
        <Link className={location.pathname === '/fields' ? 'on' : ''} to="/fields"><span>❦</span>{t('fields')}</Link>
        <Link className={location.pathname === '/profile' ? 'on' : ''} to="/profile"><span>☺</span>{t('profile')}</Link>
      </nav>

      {toastMsg && (
        <div id="toast">
          <div className={toastMsg.error ? 'e' : ''}>{toastMsg.text}</div>
        </div>
      )}
    </div>
  )
}

function PasswordInput({ value, onChange, required = false, minLength, placeholder = '••••••••' }) {
  const [visible, setVisible] = useState(false)

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        required={required}
        minLength={minLength}
        placeholder={placeholder}
        style={{ paddingRight: 58, margin: 0 }}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        style={{
          position: 'absolute',
          right: 10,
          border: 0,
          background: 'none',
          color: 'var(--f)',
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          padding: '4px 6px',
        }}
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

function LoginPage({ onAuth, showToast }) {
  const [isRegister, setIsRegister] = useState(false)
  const [allowRegister, setAllowRegister] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    apiFetch('/auth/config')
      .then((cfg) => {
        if (typeof cfg.allowRegistrations === 'boolean') {
          setAllowRegister(cfg.allowRegistrations)
          if (!cfg.allowRegistrations) setIsRegister(false)
        }
      })
      .catch(() => {})
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login'
      const payload = isRegister ? { name, email, password } : { email, password }
      const data = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) })
      setToken(data.token)
      onAuth(data.user)
      showToast(`Welcome, ${data.user.name.split(' ')[0]}!`)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lg">
      <div className="brand"><LeafMark />ScoutIPM</div>
      <h2>{isRegister ? 'Create your scout account' : 'Log in to report and track crop pests'}</h2>
      <form className="card" style={{ marginTop: 16 }} onSubmit={handleSubmit}>
        {isRegister && (
          <label style={{ marginBottom: 12 }}>
            Full name
            <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label style={{ marginTop: 12 }}>
        Password
        <PasswordInput
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={isRegister ? 6 : undefined}
        />
      </label>
        {error && <div className="em" role="alert">{error}</div>}
        <button className="btn w" type="submit" disabled={busy} style={{ marginTop: 16 }}>
          {busy ? 'Please wait...' : isRegister ? 'Register' : 'Log in'}
        </button>

        {allowRegister ? (
          <p className="sm mu" style={{ marginTop: 12 }}>
            {isRegister ? 'Already have an account?' : 'Need a scout account?'}{' '}
            <button
              type="button"
              onClick={() => { setIsRegister(!isRegister); setError('') }}
              style={{ background: 'none', border: 0, color: 'var(--f)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
            >
              {isRegister ? 'Log in' : 'Register here'}
            </button>
          </p>
        ) : (
          <p className="sm mu" style={{ marginTop: 12 }}>
            Public sign-up is closed. Ask an administrator to create your account.
          </p>
        )}
      </form>
    </div>
  )
}

function formatIpmSteps(text) {
  if (!text) return []
  const stepLabels = ['Monitor', 'Cultural', 'Biological', 'Chemical (last resort)']
  // Split into numbered steps if the model returned numbered points or sentences
  const numbered = text
    .split(/(?:^|\n)\s*\d+[.)]\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (numbered.length >= 2) {
    return numbered.slice(0, 4).map((body, idx) => {
      const colonIdx = body.indexOf(':')
      if (colonIdx > 0 && colonIdx < 28) {
        return { title: body.slice(0, colonIdx).trim(), desc: body.slice(colonIdx + 1).trim() }
      }
      return { title: stepLabels[idx] || `Step ${idx + 1}`, desc: body }
    })
  }

  const sentences = text
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (sentences.length >= 2) {
    return sentences.slice(0, 4).map((s, idx) => ({
      title: stepLabels[idx] || `Action ${idx + 1}`,
      desc: s,
    }))
  }

  return [{ title: 'Recommended IPM Action', desc: text }]
}

function ReportsPage({ user, onlyReview = false }) {
  const { t } = useLang()
  const isAdmin = user?.role === 'ADMIN'
  const [reports, setReports] = useState([])
  const [fields, setFields] = useState([])
  const [filtersOpen, setFiltersOpen] = useState(true)

  // Scout scope ('shared' = fellow scouts excluding admins, 'mine' = own reports)
  const [scope, setScope] = useState('shared')

  // Admin & shared filter inputs
  const [fieldId, setFieldId] = useState('')
  const [crop, setCrop] = useState('All crops')
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [q, setQ] = useState('')

  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const PAGE_SIZE = 7

  useEffect(() => {
    if (isAdmin) {
      apiFetch('/fields').then((d) => setFields(d.fields || []))
    }
  }, [isAdmin])

  const load = useCallback(async (signal) => {
    setLoading(true)
    setReports([])
    try {
      const params = new URLSearchParams()
      if (!isAdmin && scope === 'mine') params.set('scope', 'mine')
      if (isAdmin && fieldId) params.set('fieldId', fieldId)
      if (isAdmin && crop !== 'All crops') params.set('crop', crop)
      if (isAdmin && severity) params.set('severity', severity)
      if (isAdmin && status) params.set('status', status)
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (q.trim()) params.set('q', q.trim())

      const data = await apiFetch(`/reports?${params.toString()}`, { signal })
      if (signal?.aborted) return
      let list = data.reports || []
      if (onlyReview) {
        list = list.filter(
          (r) =>
            r.diagnosis?.status === 'FAILED' ||
            r.diagnosis?.status === 'REJECTED' ||
            r.diagnosis?.lowConfidence
        )
      }
      setReports(list)
      setPage(1)
    } catch (err) {
      if (err.name !== 'AbortError') console.error(err)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [isAdmin, scope, fieldId, crop, severity, status, from, to, q, onlyReview])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    const refresh = () => load(controller.signal)
    window.addEventListener('offline-report-synced', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('offline-report-synced', refresh)
    }
  }, [load])

  function handleReset() {
    setScope('shared')
    setFieldId('')
    setCrop('All crops')
    setSeverity('')
    setStatus('')
    setFrom('')
    setTo('')
    setQ('')
  }

  const totalPages = Math.max(1, Math.ceil(reports.length / PAGE_SIZE))
  const startIdx = (page - 1) * PAGE_SIZE
  const paginated = reports.slice(startIdx, startIdx + PAGE_SIZE)

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>{onlyReview ? t('aiReview') : t('reports')}</h1>
          <div className="mu">
              {onlyReview
                ? 'Reports where AI failed, rejected the photo, or flagged low confidence'
                : !isAdmin && scope === 'mine'
                  ? 'Your submitted crop pest reports'
                  : !isAdmin
                    ? 'Shared activity log — reports submitted by field scouts'
                    : t('reportsSub')}
            </div>
        </div>
      </div>

      {isAdmin ? (
        /* Full Admin Filter Card */
        <div className="card" style={{ marginBottom: 14, padding: '14px 18px' }}>
          <button
            type="button"
            onClick={() => setFiltersOpen(!filtersOpen)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              border: 0,
              background: 'none',
              padding: 0,
              font: 'inherit',
              fontWeight: 600,
              color: 'var(--tx)',
              cursor: 'pointer',
            }}
          >
            <span>Filter Reports</span>
            <span className="mu" style={{ fontSize: 12 }}>{filtersOpen ? '▲' : '▼'}</span>
          </button>

          {filtersOpen && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                gap: 10,
                marginTop: 12,
                alignItems: 'end',
              }}
            >
              <label>
                <span className="mu" style={{ fontSize: 11 }}>Field</span>
                <select value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
                  <option value="">All fields</option>
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mu" style={{ fontSize: 11 }}>{t('crop')}</span>
                <select value={crop} onChange={(e) => setCrop(e.target.value)}>
                  <option value="All crops">{t('allCrops')}</option>
                  {CROPS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mu" style={{ fontSize: 11 }}>Severity</span>
                <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
                  <option value="">Any</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n} · {SV[n]}</option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mu" style={{ fontSize: 11 }}>Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All status</option>
                  <option value="COMPLETED">Done</option>
                  <option value="PENDING">Analyzing</option>
                  <option value="FAILED">Failed</option>
                  <option value="REJECTED">Not relevant</option>
                </select>
              </label>

              <label>
                <span className="mu" style={{ fontSize: 11 }}>{t('startDate')}</span>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>

              <label>
                <span className="mu" style={{ fontSize: 11 }}>{t('endDate')}</span>
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn s" onClick={handleReset} style={{ flex: 1 }}>
                  Reset
                </button>
                <button type="button" className="btn" onClick={() => load()} style={{ flex: 1 }}>
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Streamlined Scout Filter Bar: Scope Toggle + Optional Date */
        <div
          className="card"
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            display: 'flex',
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={scope === 'shared' ? 'btn' : 'btn s'}
              onClick={() => setScope('shared')}
            >
              Shared reports
            </button>
            <button
              type="button"
              className={scope === 'mine' ? 'btn' : 'btn s'}
              onClick={() => setScope('mine')}
            >
              My reports
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
              <span className="mu" style={{ fontSize: 12 }}>Date (optional)</span>
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value)
                  setTo(e.target.value)
                }}
                style={{ width: 155, margin: 0 }}
              />
            </label>
            {from && (
              <button
                type="button"
                className="btn s"
                onClick={() => {
                  setFrom('')
                  setTo('')
                }}
              >
                Clear date
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & New Report Row */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search report by field, pest or scout..."
          style={{ flex: 1, minWidth: 240, margin: 0 }}
        />
        <Link className="btn" to="/report/new">＋ {t('newReport')}</Link>
      </div>

      {/* Reports Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>PHOTO</th>
                <th>FIELD</th>
                <th>CROP</th>
                <th>PEST</th>
                <th>SEVERITY</th>
                <th>AI STATUS</th>
                <th>SCOUT</th>
                <th>DATE</th>
                <th>VIEW</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="mu" style={{ textAlign: 'center', padding: 28 }}>
                    Loading reports...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32 }}>
                    <div className="mu" style={{ marginBottom: 10 }}>
                      {q || from || fieldId || crop !== 'All crops' || severity || status
                        ? 'No reports match your current filters.'
                        : scope === 'mine'
                          ? 'You haven’t submitted any reports yet.'
                          : 'No reports found.'}
                    </div>
                    {q || from || fieldId || crop !== 'All crops' || severity || status ? (
                      <button type="button" className="btn s" onClick={handleReset}>
                        Clear filters
                      </button>
                    ) : (
                      <Link className="btn" to="/report/new">
                        ＋ Submit a report
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr key={r.id} className="k" onClick={() => navigate(`/report/${r.id}`)}>
                    <td>
                      {r.photoUrl ? <img className="th" src={r.photoUrl} alt="" /> : <span className="th" />}
                    </td>
                    <td style={{ fontWeight: 500 }}>{r.field?.name}</td>
                    <td>{r.field?.crop}</td>
                    <td>{r.diagnosis?.likelyCause || 'Pending'}</td>
                    <td><SeverityBadge n={r.severity} /></td>
                    <td><StatusBadge diagnosis={r.diagnosis} /></td>
                    <td>{r.scout?.name}</td>
                    <td className="mu">
                      {new Date(r.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </td>
                    <td style={{ color: 'var(--f)', fontWeight: 600 }}>View</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Footer */}
      {reports.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 10 }}>
          <div className="sm mu">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, reports.length)} of {reports.length} reports
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn s"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ padding: '6px 11px' }}
            >
              ‹
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                className={p === page ? 'btn' : 'btn s'}
                onClick={() => setPage(p)}
                style={{ padding: '6px 12px' }}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              className="btn s"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{ padding: '6px 11px' }}
            >
              ›
            </button>
          </div>
        </div>
      )}
    </>
  )
}

function NewReportPage({ user, showToast }) {
  const { t } = useLang()
  const [fields, setFields] = useState([])
  const [fieldId, setFieldId] = useState('')
  const [pestCategory, setPestCategory] = useState('Insect')
  const [severity, setSeverity] = useState(3)
  const [notes, setNotes] = useState('')
  const [coords, setCoords] = useState({ latitude: '', longitude: '' })
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const selectedField = fields.find((f) => f.id === fieldId)

  useEffect(() => {
    availableFields(user.id).then((rows) => {
      setFields(rows)
      if (rows[0]) setFieldId(rows[0].id)
    }).catch(err => setError(err.message))
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          setCoords({
            latitude: pos.coords.latitude.toFixed(4),
            longitude: pos.coords.longitude.toFixed(4),
          }),
        () => {}
      )
    }
  }, [])

  async function processFile(file) {
    if (!file) return
    setError('')
    try {
      const compressed = await compressImage(file)
      setPhoto(compressed)
    } catch (err) {
      setError(err.message)
      setPhoto(null)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!photo) return setError('Please attach a photo of the crop or pest.')
    if (!fieldId) return setError('Please create/select a field first.')

    setSubmitting(true)
    setError('')
    try {
      await queueReport(user.id, {
        photo: photo.blob, fieldId, fieldName: selectedField?.name,
        pestCategory, severity, notes: notes.trim(),
        latitude: coords.latitude, longitude: coords.longitude,
      })
      showToast('Report saved on this device. It will sync automatically when connected.')
      syncReports(user.id).catch(() => {})
      navigate('/reports')
    } catch (err) {
      setError(err.message)
      showToast(err.message, true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>{t('newReport')}</h1>
          <div className="mu">Take a photo, describe the problem, and get an AI diagnosis</div>
        </div>
      </div>

      <form
        className="g"
        style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)', alignItems: 'start' }}
        onSubmit={handleSubmit}
      >
        {/* Left Card: Photo Upload */}
        <div className="card">
          <h3 style={{ marginBottom: 14 }}>1. Photo (required)</h3>
          <div
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              processFile(e.dataTransfer.files?.[0])
            }}
          >
            {photo ? (
              <img src={photo.previewUrl} alt="Preview" />
            ) : (
              <>
                <span className="brand-mark" style={{ width: 44, height: 44, marginBottom: 12 }}>📷</span>
                <b>Take a photo or drop an image here</b>
                <div className="mu sm" style={{ marginTop: 4 }}>JPG, PNG or WebP - max 5 MB</div>
              </>
            )}
          </div>

          <div className="g g2" style={{ marginTop: 12 }}>
            <label className="btn" style={{ margin: 0, cursor: 'pointer' }}>
              Take photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                hidden
                onChange={(e) => processFile(e.target.files?.[0])}
              />
            </label>
            <label className="btn s" style={{ margin: 0, cursor: 'pointer' }}>
              Choose file
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => processFile(e.target.files?.[0])}
              />
            </label>
          </div>
          <div className="mu" style={{ fontSize: 12, marginTop: 10 }}>
            Photos are compressed before upload to save mobile data.
          </div>
        </div>

        {/* Right Card: Report Details */}
        <div className="card">
          <h3 style={{ marginBottom: 14 }}>2. Report details</h3>
          <label>
            Field *
            <select value={fieldId} onChange={(e) => setFieldId(e.target.value)} required>
              {fields.length === 0 && <option value="">No fields yet — add one first</option>}
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.crop} {f.location ? `· ${f.location}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div style={{ marginTop: 6 }}>
            <Link to="/fields" className="sm" style={{ color: 'var(--f)', fontWeight: 600 }}>
              ＋ Add or manage fields
            </Link>
          </div>

          <div style={{ marginTop: 16 }}>
            <label>Pest category *</label>
            <div className="seg" style={{ marginTop: 6 }}>
              {CATS.map((c) => (
                <label key={c}>
                  <input type="radio" name="cat" checked={pestCategory === c} onChange={() => setPestCategory(c)} />
                  {c}
                </label>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label>Severity * (1 = low, 5 = critical)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, marginTop: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = severity === n
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSeverity(n)}
                    style={{
                      padding: '10px 6px',
                      borderRadius: 10,
                      border: active ? '1.5px solid var(--f)' : '1px solid var(--border-strong)',
                      background: active ? 'var(--tint)' : 'var(--surface)',
                      color: active ? 'var(--f)' : 'var(--tx)',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{n}</div>
                    <div style={{ fontSize: 11, color: active ? 'var(--f)' : 'var(--mu)' }}>{SV[n]}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <label style={{ marginTop: 16 }}>
            Notes (optional)
            <textarea
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe what you see on the plants..."
            />
          </label>

          {/* Scout-Friendly Location Pill */}
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="b">
              📍 {selectedField?.location || 'Field location'}
              {coords.latitude && coords.longitude ? ' · GPS pin attached' : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!navigator.geolocation) return
                navigator.geolocation.getCurrentPosition(
                  (pos) => {
                    setCoords({
                      latitude: pos.coords.latitude.toFixed(5),
                      longitude: pos.coords.longitude.toFixed(5),
                    })
                    showToast('GPS location refreshed')
                  },
                  () => showToast('GPS unavailable — using field location instead', true)
                )
              }}
              style={{ border: 0, background: 'none', color: 'var(--f)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              {coords.latitude ? 'Refresh GPS' : 'Use current GPS'}
            </button>
          </div>

          {error && <div className="al d" style={{ marginTop: 14 }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <Link to="/reports" className="btn s">{t('cancel')}</Link>
            <button className="btn" type="submit" disabled={submitting}>
              {submitting ? 'Saving on device...' : 'Save report'}
            </button>
          </div>
        </div>
      </form>
    </>
  )
}

function ReportDetailPage({ user, showToast }) {
  const { id } = useParams()
  const [report, setReport] = useState(null)
  const [retrying, setRetrying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editSeverity, setEditSeverity] = useState(3)
  const [editNotes, setEditNotes] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const data = await apiFetch(`/reports/${id}`)
    setReport(data.report)
    setEditSeverity(data.report.severity)
    setEditNotes(data.report.notes || '')
  }, [id])

  useEffect(() => {
    load().catch(err => showToast(err.message, true))
  }, [load])

  async function handleSaveEdit(e) {
    e.preventDefault()
    setSavingEdit(true)
    try {
      const data = await apiFetch(`/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ severity: editSeverity, notes: editNotes }),
      })
      setReport(data.report)
      setEditing(false)
      showToast('Report updated')
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleRetry() {
    setRetrying(true)
    try {
      const data = await apiFetch(`/reports/${id}/retry`, { method: 'POST' })
      setReport(data.report)
      showToast('Re-analysis complete')
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setRetrying(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this report permanently?')) return
    await apiFetch(`/reports/${id}`, { method: 'DELETE' })
    showToast('Report deleted')
    navigate('/reports')
  }

  if (!report) return <div className="mu">Loading report...</div>

  const diag = report.diagnosis
  const confPct = diag?.confidence != null ? Math.round(diag.confidence * 100) : 0
  const rawOut = diag?.rawResponse?.modelOutput || {}
  const canModify = user.role === 'ADMIN' || report.scoutId === user.id
  const ipmSteps = formatIpmSteps(diag?.recommendedAction)
  const shortCode = `R-${report.id.slice(0, 4).toUpperCase()}`

  return (
    <>
      <div style={{ marginBottom: 10 }}>
        <Link to="/reports" className="sm" style={{ color: 'var(--f)', fontWeight: 600 }}>← Back to reports</Link>
      </div>

      {/* Top Header Card */}
      <div className="page-header-card">
        <div>
          <h1>{report.field?.name} · {report.field?.crop}</h1>
          <div className="mu">
            Report #{shortCode} · {new Date(report.createdAt).toLocaleString()} by {report.scout?.name}
          </div>
        </div>
        {canModify && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn s" onClick={() => setEditing(!editing)}>
              {editing ? 'Cancel' : 'Edit'}
            </button>
            <button
              type="button"
              className="btn s"
              onClick={handleDelete}
              style={{ color: 'var(--hi)', borderColor: 'var(--border-strong)' }}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="g" style={{ gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 1fr)', alignItems: 'start' }}>
        {/* Left Card: Photo + Metadata */}
        <div className="card">
          {report.photoUrl && (
            <img
              src={report.photoUrl}
              alt="Report"
              style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 12, marginBottom: 16 }}
            />
          )}

          {editing ? (
            <form onSubmit={handleSaveEdit}>
              <label>
                Severity
                <select value={editSeverity} onChange={(e) => setEditSeverity(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n} · {SV[n]}</option>
                  ))}
                </select>
              </label>
              <label style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Field notes (optional)</span>
                  <span
                    className="sm mu"
                    style={{
                      fontSize: 12,
                      color: (editNotes || '').length >= 480 ? 'var(--d, #dc2626)' : undefined,
                    }}
                  >
                    {(editNotes || '').length} / 500
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Describe leaf damage, distribution across rows, or recent weather..."
                />
              </label>
              <button className="btn" type="submit" disabled={savingEdit} style={{ marginTop: 12 }}>
                {savingEdit ? 'Saving...' : 'Save changes'}
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mu">Pest category</span>
                <b>{CAT_LABEL[report.pestCategory] || report.pestCategory}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mu">Severity</span>
                <SeverityBadge n={report.severity} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mu">Scout</span>
                <b>{report.scout?.name}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mu">Date</span>
                <b>{new Date(report.createdAt).toLocaleString()}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mu">Location</span>
                <b>
                  {report.field?.location || 'Field'}
                  {report.latitude != null && report.longitude != null
                    ? ` · ${report.latitude.toFixed(2)}, ${report.longitude.toFixed(2)}`
                    : ''}
                </b>
              </div>
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="mu" style={{ marginBottom: 4 }}>Notes</div>
                <div>{report.notes || <span className="mu">No notes provided.</span>}</div>
              </div>
            </div>
          )}
        </div>

        {/* Right Card: AI Diagnosis & Edge-Case States */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2>AI Diagnosis</h2>
            <StatusBadge diagnosis={diag} />
          </div>

          {diag?.status === 'REJECTED' && (
            <div>
              <div
                style={{
                  background: 'var(--mo-bg)',
                  borderRadius: 12,
                  padding: 28,
                  textAlign: 'center',
                  color: 'var(--mo)',
                  fontSize: 28,
                  marginBottom: 14,
                }}
              >
                ⚠
              </div>
              <p style={{ fontWeight: 500, margin: '0 0 8px' }}>
                This photo does not look like a crop, pest, or plant disease. No diagnosis was generated.
              </p>
              <p className="sm mu" style={{ margin: '0 0 16px' }}>
                Tip: take a close, well-lit photo of the affected leaf or insect.
              </p>
              <Link to="/report/new" className="btn w">Retake photo</Link>
            </div>
          )}

          {diag?.status === 'FAILED' && (
            <div>
              <div
                style={{
                  background: 'var(--hi-bg)',
                  borderRadius: 12,
                  padding: 28,
                  textAlign: 'center',
                  color: 'var(--hi)',
                  fontSize: 28,
                  marginBottom: 14,
                }}
              >
                ↻
              </div>
              <p style={{ fontWeight: 500, margin: '0 0 8px' }}>
                The analysis failed or timed out. Your report and photo are saved.
              </p>
              <p className="sm mu" style={{ margin: '0 0 16px' }}>
                {diag?.rawResponse?.error || 'Check your connection and try again.'}
              </p>
              <button type="button" className="btn w" onClick={handleRetry} disabled={retrying}>
                {retrying ? 'Retrying...' : 'Try again'}
              </button>
            </div>
          )}

          {diag?.status === 'COMPLETED' && (
            <>
              <div className="cap mu">LIKELY CAUSE</div>
              <h2 style={{ marginTop: 4 }}>{diag.likelyCause}</h2>
              {rawOut.secondaryCause && (
                <div className="sm mu" style={{ marginTop: 2 }}>Runner-up: {rawOut.secondaryCause}</div>
              )}

              <div style={{ margin: '16px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span className="mu">AI confidence</span>
                  <b>{confPct}%</b>
                </div>
                <div className="bar" style={{ marginTop: 6 }}>
                  <div
                    style={{
                      width: `${confPct}%`,
                      background: diag.lowConfidence ? '#eab308' : 'var(--f)',
                    }}
                  />
                </div>
              </div>

              {diag.lowConfidence && (
                <div style={{ marginBottom: 16 }}>
                  <div className="al w" style={{ marginBottom: 10 }}>
                    <b>Low confidence. Please consult an agronomist.</b>
                  </div>
                  <p className="sm mu" style={{ margin: '0 0 12px' }}>
                    Recommendations are shown, but with a clear warning. Confirm with an agronomist before acting.
                  </p>
                  <button
                    type="button"
                    className="btn s w"
                    onClick={() => showToast('Flagged in AI Review queue for agronomist verification.')}
                  >
                    Request expert review
                  </button>
                </div>
              )}

              {rawOut.evidence && (
                <div style={{ marginBottom: 16 }}>
                  <div className="cap mu">VISUAL EVIDENCE</div>
                  <p className="sm" style={{ margin: '6px 0 0' }}>{rawOut.evidence}</p>
                </div>
              )}

              <div className="cap mu" style={{ marginBottom: 10 }}>RECOMMENDED IPM ACTIONS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
                {ipmSteps.map((step, i) => (
                  <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        background: i === 3 ? 'var(--mo-bg)' : 'var(--tint)',
                        color: i === 3 ? 'var(--mo)' : 'var(--f)',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      {i + 1}
                    </span>
                    <div>
                      <div style={{ fontWeight: 600 }}>{step.title}</div>
                      <div className="sm mu">{step.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="al inf">
                ⚠ AI suggestion only. Please verify with an agronomist.
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}

function FieldsPage({ user, showToast }) {
  const { t } = useLang()
  const [fields, setFields] = useState([])
  const [cropFilter, setCropFilter] = useState('All crops')
  const [name, setName] = useState('')
  const [crop, setCrop] = useState('Tomato')
  const [location, setLocation] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', crop: 'Tomato', location: '' })

  const isAdmin = user?.role === 'ADMIN'

  const load = () => apiFetch('/fields').then((d) => setFields(d.fields || []))
  useEffect(() => { load() }, [])

  async function handleAdd(e) {
    e.preventDefault()
    try {
      await apiFetch('/fields', { method: 'POST', body: JSON.stringify({ name, crop, location }) })
      setName('')
      setLocation('')
      showToast('Field added')
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  async function handleUpdate(id) {
    try {
      await apiFetch(`/fields/${id}`, { method: 'PATCH', body: JSON.stringify(editForm) })
      setEditingId(null)
      showToast('Field updated')
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this field?')) return
    try {
      await apiFetch(`/fields/${id}`, { method: 'DELETE' })
      showToast('Field deleted')
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  const visibleFields =
    cropFilter === 'All crops' ? fields : fields.filter((f) => f.crop === cropFilter)

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>{t('fields')}</h1>
          <div className="mu">{t('fieldsSub')}</div>
        </div>
        <label style={{ width: 170 }}>
          <span className="mu" style={{ fontSize: 11 }}>{t('crop')}</span>
          <select value={cropFilter} onChange={(e) => setCropFilter(e.target.value)}>
            <option value="All crops">{t('allCrops')}</option>
            {CROPS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="g" style={{ gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1fr)', alignItems: 'start' }}>
        {/* Left Table */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>FIELD</th>
                  <th>CROP</th>
                  <th>LOCATION</th>
                  <th>REPORTS</th>
                  <th>ADDED BY</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {visibleFields.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="mu" style={{ textAlign: 'center', padding: 28 }}>
                      No fields registered yet.
                    </td>
                  </tr>
                ) : (
                  visibleFields.map((f) => {
                    const isEditing = editingId === f.id
                    return (
                      <tr key={f.id}>
                        <td style={{ fontWeight: 500 }}>
                          {isEditing ? (
                            <input
                              value={editForm.name}
                              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                              style={{ margin: 0 }}
                            />
                          ) : (
                            f.name
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <select
                              value={editForm.crop}
                              onChange={(e) => setEditForm({ ...editForm, crop: e.target.value })}
                              style={{ margin: 0 }}
                            >
                              {CROPS.map((c) => <option key={c}>{c}</option>)}
                            </select>
                          ) : (
                            f.crop
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              value={editForm.location}
                              onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                              style={{ margin: 0 }}
                            />
                          ) : (
                            f.location || '—'
                          )}
                        </td>
                        <td>{f._count?.reports ?? 0}</td>
                        <td>{f.createdBy?.name || '—'}</td>
                        <td>
                          {isAdmin ? (
                            isEditing ? (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button type="button" className="btn" style={{ padding: '5px 10px' }} onClick={() => handleUpdate(f.id)}>
                                  Save
                                </button>
                                <button type="button" className="btn s" style={{ padding: '5px 10px' }} onClick={() => setEditingId(null)}>
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: 10 }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(f.id)
                                    setEditForm({ name: f.name, crop: f.crop, location: f.location || '' })
                                  }}
                                  style={{ border: 0, background: 'none', color: 'var(--f)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(f.id)}
                                  style={{ border: 0, background: 'none', color: 'var(--hi)', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                                >
                                  Delete
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="mu">Admin only</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Add Field Form */}
        <form className="card" onSubmit={handleAdd}>
          <h3>Add field</h3>
          <label style={{ marginTop: 14 }}>
            Field name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. North Rice Paddy"
              required
            />
          </label>
          <label style={{ marginTop: 12 }}>
            Crop
            <select value={crop} onChange={(e) => setCrop(e.target.value)}>
              {CROPS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label style={{ marginTop: 12 }}>
            Location
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Barangay, municipality, province"
            />
          </label>
          <button className="btn w" style={{ marginTop: 18 }} type="submit">
            {t('saveField')}
          </button>
        </form>
      </div>
    </>
  )
}

const CROP_COLORS = {
  Rice: '#1e5641',
  Corn: '#2e7d5b',
  Tomato: '#52b788',
  Banana: '#eab308',
  Other: '#94a3b8',
}

function DeltaLabel({ value, suffix = '', invertColor = false }) {
  if (value === null || value === undefined) return <div className="sm mu" style={{ marginTop: 6 }}>All-time window</div>
  const positive = value > 0
  const negative = value < 0
  const good = invertColor ? negative : positive
  const bad = invertColor ? positive : negative
  const color = good ? 'var(--ok)' : bad ? 'var(--hi)' : 'var(--mu)'
  const sign = value > 0 ? '+' : ''
  return (
    <div style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color }}>
      {sign}{value}{suffix} vs prev
    </div>
  )
}

function DashboardPage({ user }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'

  const [crop, setCrop] = useState('All crops')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const params = new URLSearchParams()
    if (crop !== 'All crops') params.set('crop', crop)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    apiFetch(`/dashboard?${params.toString()}`)
      .then(setData)
      .finally(() => setLoading(false))
  }, [crop, from, to])

  if (!data && loading) return <div className="mu">Loading dashboard...</div>

  const summary = data?.summary || {
    totalReports: 0,
    highSeverity: 0,
    activeScouts: 0,
    avgConfidence: 0,
    lowConfidence: 0,
    failedDiagnoses: 0,
  }
  const deltas = data?.deltas || {}
  const reports = data?.reports || []

  // 1. Reports over time (grouped by date)
  const dayMap = new Map()
  ;[...reports].reverse().forEach((r) => {
    const label = new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    dayMap.set(label, (dayMap.get(label) || 0) + 1)
  })
  const overTimeData = Array.from(dayMap.entries()).map(([date, count]) => ({ date, count }))

  // 2. Reports by pest type
  const pestOrder = [
    ['INSECT', 'Insect'],
    ['DISEASE', 'Disease'],
    ['WEED', 'Weed'],
    ['NUTRIENT_DEFICIENCY', 'Nutr.'],
    ['OTHER', 'Other'],
  ]
  const byPestData = pestOrder.map(([key, label]) => ({
    name: label,
    count: reports.filter((r) => (r.pestCategory || '').toUpperCase() === key || r.pestCategory === label).length,
  }))

  // 3. Reports by crop
  const cropCounts = CROPS.map((c) => {
    const count = reports.filter((r) => r.field?.crop === c).length
    const pct = reports.length ? Math.round((count / reports.length) * 100) : 0
    return { name: c, value: count, pct, color: CROP_COLORS[c] || '#1e5641' }
  }).filter((c) => c.value > 0)

  // 4. High-severity cases
  const highCases = reports.filter((r) => r.severity >= 4).slice(0, 6)

  // 5. Map markers (fields with coordinates or deterministic layout positions)
  const fieldMarkers = Array.from(
    new Map(
      reports.map((r, idx) => [
        r.fieldId || r.id,
        {
          id: r.fieldId || r.id,
          name: r.field?.name || 'Field',
          location: r.field?.location || '',
          severity: r.severity,
          x: 20 + ((idx * 23) % 62),
          y: 22 + ((idx * 31) % 56),
        },
      ])
    ).values()
  )

  return (
    <>
      {/* Top Filter Bar */}
      <div className="page-header-card">
        <div>
          <h1>{isAdmin ? t('adminDashboard') : t('dashboard')}</h1>
          <div className="mu">{isAdmin ? t('dashSubAdmin') : t('dashSubUser')}</div>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={{ width: 150 }}>
            <span className="mu" style={{ fontSize: 11 }}>{t('crop')}</span>
            <select value={crop} onChange={(e) => setCrop(e.target.value)}>
              <option value="All crops">{t('allCrops')}</option>
              {CROPS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label style={{ width: 145 }}>
            <span className="mu" style={{ fontSize: 11 }}>{t('startDate')}</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label style={{ width: 145 }}>
            <span className="mu" style={{ fontSize: 11 }}>{t('endDate')}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </div>

      {/* Row 1: 3 Analytics Charts */}
      <div className="g g3" style={{ marginBottom: 16 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3>{t('reportsOverTime')}</h3>
            {deltas.totalReportsPct != null && (
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ok)' }}>
                {deltas.totalReportsPct >= 0 ? `+${deltas.totalReportsPct}% ↗` : `${deltas.totalReportsPct}% ↘`}
              </span>
            )}
          </div>
          <div style={{ height: 170 }}>
            {overTimeData.length === 0 ? (
              <div className="mu sm" style={{ paddingTop: 60, textAlign: 'center' }}>No timeline data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overTimeData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoutArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1e5641" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1e5641" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ede8" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5e7369' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5e7369' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#1e5641" strokeWidth={2.2} fill="url(#scoutArea)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>{t('reportsByPest')}</h3>
          <div style={{ height: 170 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPestData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5e7369' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5e7369' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: '#f1f5f2' }} />
                <Bar dataKey="count" fill="#1e5641" radius={[6, 6, 6, 6]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>{t('reportsByCrop')}</h3>
          {cropCounts.length === 0 ? (
            <div className="mu sm" style={{ paddingTop: 60, textAlign: 'center' }}>No crop reports yet</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 170 }}>
              <div style={{ width: '52%', height: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={cropCounts}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={62}
                      paddingAngle={2}
                    >
                      {cropCounts.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {cropCounts.map((c) => (
                  <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                    <span style={{ fontWeight: 500 }}>{c.name}</span>
                    <span className="mu" style={{ marginLeft: 'auto' }}>{c.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: KPI Cards (+ Admin Map) */}
      {isAdmin ? (
        <div className="g" style={{ gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)', marginBottom: 20 }}>
          <div className="g g3">
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">{t('totalReports')}</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>▤</span>
              </div>
              <div className="kpi">{summary.totalReports}</div>
              <DeltaLabel value={deltas.totalReportsPct} suffix="%" />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">{t('activeScouts')}</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>☺</span>
              </div>
              <div className="kpi">{summary.activeScouts}</div>
              <DeltaLabel value={deltas.activeScoutsDiff} />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">HIGH-SEVERITY</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>⚠</span>
              </div>
              <div className="kpi">{summary.highSeverity}</div>
              <DeltaLabel value={deltas.highSeverityDiff} invertColor />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">{t('avgConfidence')}</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>✓</span>
              </div>
              <div className="kpi">{summary.avgConfidence}%</div>
              <DeltaLabel value={deltas.avgConfidenceDiff} suffix="%" />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">{t('lowConfidence')}</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>✦</span>
              </div>
              <div className="kpi">{summary.lowConfidence}</div>
              <DeltaLabel value={deltas.lowConfidenceDiff} invertColor />
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="cap mu">{t('failedDiagnoses')}</span>
                <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>↻</span>
              </div>
              <div className="kpi">{summary.failedDiagnoses}</div>
              <DeltaLabel value={deltas.failedDiagnosesDiff} invertColor />
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3>{t('reportsMap')}</h3>
              <div style={{ display: 'flex', gap: 10, fontSize: 11 }}>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#1e6b47', marginRight: 4 }} />Low</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#eab308', marginRight: 4 }} />Moderate</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#dc2626', marginRight: 4 }} />High</span>
              </div>
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 190,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #dce8e1 0%, #e9f1ec 50%, #d4e3da 100%)',
                position: 'relative',
                overflow: 'hidden',
                border: '1px solid var(--border)',
              }}
            >
              {fieldMarkers.map((m) => {
                const dotColor = m.severity >= 4 ? '#dc2626' : m.severity === 3 ? '#eab308' : '#1e6b47'
                const size = m.severity >= 4 ? 14 : 10
                return (
                  <div
                    key={m.id}
                    title={`${m.name}${m.location ? ` (${m.location})` : ''} · Severity ${m.severity}`}
                    style={{
                      position: 'absolute',
                      left: `${m.x}%`,
                      top: `${m.y}%`,
                      width: size,
                      height: size,
                      borderRadius: '50%',
                      background: dotColor,
                      border: '2px solid #fff',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                    }}
                  />
                )
              })}
              {fieldMarkers.length === 0 && (
                <div className="mu sm" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  No field locations plotted yet
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="g g4" style={{ marginBottom: 20 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="cap mu">{t('totalReports')}</span>
              <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>▤</span>
            </div>
            <div className="kpi">{summary.totalReports}</div>
            <DeltaLabel value={deltas.totalReportsPct} suffix="%" />
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="cap mu">{t('highSeverity')}</span>
              <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>✦</span>
            </div>
            <div className="kpi">{summary.highSeverity}</div>
            <DeltaLabel value={deltas.highSeverityDiff} invertColor />
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="cap mu">{t('activeScouts')}</span>
              <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>☺</span>
            </div>
            <div className="kpi">{summary.activeScouts}</div>
            <DeltaLabel value={deltas.activeScoutsDiff} />
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="cap mu">{t('avgConfidence')}</span>
              <span className="brand-mark" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 13 }}>✓</span>
            </div>
            <div className="kpi">{summary.avgConfidence}%</div>
            <DeltaLabel value={deltas.avgConfidenceDiff} suffix="%" />
          </div>
        </div>
      )}

      {/* Row 3: High-Severity Cases Table */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2>{t('highSeverityCases')}</h2>
        {isAdmin && (
          <Link to="/reports" style={{ fontSize: 13, fontWeight: 600, color: 'var(--f)' }}>
            {t('viewAllReports')} →
          </Link>
        )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>TIME</th>
                <th>SCOUT</th>
                <th>FIELD</th>
                <th>CROP</th>
                <th>PEST</th>
                <th>SEVERITY</th>
                <th>AI CONFIDENCE</th>
                {isAdmin && <th>ACTION</th>}
              </tr>
            </thead>
            <tbody>
              {highCases.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="mu" style={{ textAlign: 'center', padding: 24 }}>
                    No high-severity cases in this date range.
                  </td>
                </tr>
              ) : (
                highCases.map((r) => (
                  <tr key={r.id} className="k" onClick={() => navigate(`/report/${r.id}`)}>
                    <td>
                      {new Date(r.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </td>
                    <td>{r.scout?.name}</td>
                    <td>{r.field?.name}</td>
                    <td>{r.field?.crop}</td>
                    <td>{r.diagnosis?.likelyCause || 'Pending'}</td>
                    <td><SeverityBadge n={r.severity} /></td>
                    <td>{r.diagnosis?.confidence != null ? `${Math.round(r.diagnosis.confidence * 100)}%` : '—'}</td>
                    {isAdmin && (
                      <td style={{ color: 'var(--f)', fontWeight: 600 }}>Review</td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function ProfilePage({ user }) {
  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>Profile</h1>
          <div className="mu">Account details and cooperative role</div>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 520 }}>
        <div className="g g2">
          <div>
            <div className="cap mu">Full Name</div>
            <div style={{ fontWeight: 600, marginTop: 4 }}>{user.name}</div>
          </div>
          <div>
            <div className="cap mu">Role</div>
            <div style={{ fontWeight: 600, marginTop: 4 }}>{user.role === 'ADMIN' ? 'Admin' : 'Scout / User'}</div>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="cap mu">Email</div>
            <div style={{ fontWeight: 600, marginTop: 4 }}>{user.email}</div>
          </div>
        </div>
      </div>
    </>
  )
}

function UsersPage({ currentUser, showToast }) {
  const [users, setUsers] = useState([])
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [openMenuId, setOpenMenuId] = useState(null)

  // Modals
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({ name: '', email: '', password: '', role: 'USER' })
  const [creating, setCreating] = useState(false)

  const [resetUser, setResetUser] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetting, setResetting] = useState(false)

  const PAGE_SIZE = 8

  const load = useCallback(() => {
    apiFetch('/admin/users').then((d) => setUsers(d.users || []))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleCreateUser(e) {
    e.preventDefault()
    setCreating(true)
    try {
      await apiFetch('/admin/users', { method: 'POST', body: JSON.stringify(createForm) })
      setShowCreate(false)
      setCreateForm({ name: '', email: '', password: '', role: 'USER' })
      showToast('Account created')
      load()
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setCreating(false)
    }
  }

  async function handleToggleRole(u) {
    setOpenMenuId(null)
    const nextRole = u.role === 'ADMIN' ? 'USER' : 'ADMIN'
    try {
      await apiFetch(`/admin/users/${u.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      })
      showToast(`${u.name} is now ${nextRole === 'ADMIN' ? 'Admin' : 'User'}`)
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  async function handleToggleStatus(u) {
    setOpenMenuId(null)
    try {
      await apiFetch(`/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      })
      showToast(u.isActive ? `${u.name}'s account disabled` : `${u.name}'s account enabled`)
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault()
    if (!resetUser) return
    setResetting(true)
    try {
      await apiFetch(`/admin/users/${resetUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      })
      showToast(`Password reset for ${resetUser.name}`)
      setResetUser(null)
      setNewPassword('')
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setResetting(false)
    }
  }

  const filtered = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
    if (statusFilter === 'ACTIVE' && !u.isActive) return false
    if (statusFilter === 'DISABLED' && u.isActive) return false
    if (q.trim()) {
      const term = q.toLowerCase()
      if (!u.name.toLowerCase().includes(term) && !u.email.toLowerCase().includes(term)) return false
    }
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const startIdx = (page - 1) * PAGE_SIZE
  const paginated = filtered.slice(startIdx, startIdx + PAGE_SIZE)

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>Users</h1>
          <div className="mu">Create accounts, change roles, and control who can sign in</div>
        </div>
        <button type="button" className="btn" onClick={() => setShowCreate(true)}>
          ＋ Create account
        </button>
      </div>

      {/* Search + Role/Status Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap', alignItems: 'end' }}>
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }}
          placeholder="Search by name or email..."
          style={{ flex: 1, minWidth: 240, margin: 0 }}
        />
        <label style={{ width: 150 }}>
          <span className="mu" style={{ fontSize: 11 }}>Role</span>
          <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}>
            <option value="ALL">All roles</option>
            <option value="USER">User</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
        <label style={{ width: 150 }}>
          <span className="mu" style={{ fontSize: 11 }}>Status</span>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </label>
      </div>

      {/* Users Table */}
      <div className="card" style={{ padding: 0, overflow: 'visible' }}>
        <div className="tw" style={{ overflow: 'visible' }}>
          <table>
            <thead>
              <tr>
                <th>NAME</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>STATUS</th>
                <th>JOINED</th>
                <th>LAST ACTIVE</th>
                <th style={{ width: 48 }}></th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr><td colSpan={7} className="mu" style={{ textAlign: 'center', padding: 28 }}>No users match your filters.</td></tr>
              ) : (
                paginated.map((u) => {
                  const initials = u.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()
                  const isYou = u.id === currentUser.id
                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="user-avatar">{initials}</span>
                          <b>{u.name}</b>
                          {isYou && <span className="mu sm">(you)</span>}
                        </div>
                      </td>
                      <td className="mu">{u.email}</td>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 600,
                            background: u.role === 'ADMIN' ? 'var(--tint)' : 'var(--surface-alt)',
                            color: u.role === 'ADMIN' ? 'var(--f)' : 'var(--tx)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {u.role === 'ADMIN' ? 'Admin' : 'User'}
                        </span>
                      </td>
                      <td>
                        {u.isActive ? (
                          <span className="b"><i />Active</span>
                        ) : (
                          <span className="b" style={{ background: '#e5e7eb', color: '#4b5563' }}><i />Disabled</span>
                        )}
                      </td>
                      <td className="mu">
                        {new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                      <td className="mu">
                        {new Date(u.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </td>
                      <td style={{ position: 'relative' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenMenuId(openMenuId === u.id ? null : u.id)
                          }}
                          aria-label="User actions"
                          style={{ border: 0, background: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--mu)', padding: '2px 8px' }}
                        >
                          ⋮
                        </button>
                        {openMenuId === u.id && (
                          <div
                            className="card"
                            style={{
                              position: 'absolute',
                              right: 14,
                              top: 38,
                              width: 175,
                              padding: 6,
                              zIndex: 40,
                              boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}
                            >
                              🛡 Change role ({u.role === 'ADMIN' ? 'User' : 'Admin'})
                            </button>
                            <button
                              type="button"
                              onClick={() => { setOpenMenuId(null); setResetUser(u); setNewPassword('') }}
                              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}
                            >
                              🔑 Reset password
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(u)}
                              style={{
                                display: 'block',
                                width: '100%',
                                textAlign: 'left',
                                padding: '8px 10px',
                                border: 0,
                                background: u.isActive ? 'var(--hi-bg)' : 'var(--ok-bg)',
                                color: u.isActive ? 'var(--hi)' : 'var(--ok)',
                                borderRadius: 8,
                                cursor: 'pointer',
                                fontSize: 13,
                                fontWeight: 600,
                                marginTop: 4,
                              }}
                            >
                              {u.isActive ? '⊘ Disable account' : '✓ Enable account'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Footer */}
      {filtered.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <div className="sm mu">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of {filtered.length} users
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn s" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '6px 11px' }}>‹</button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button key={p} type="button" className={p === page ? 'btn' : 'btn s'} onClick={() => setPage(p)} style={{ padding: '6px 12px' }}>{p}</button>
            ))}
            <button type="button" className="btn s" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '6px 11px' }}>›</button>
          </div>
        </div>
      )}

      {/* Create Account Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
          <form className="card" style={{ width: '100%', maxWidth: 420 }} onSubmit={handleCreateUser}>
            <h3>Create account</h3>
            <label style={{ marginTop: 12 }}>
              Full name
              <input value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} required minLength={2} />
            </label>
            <label style={{ marginTop: 12 }}>
              Email
              <input type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required />
            </label>
            <label style={{ marginTop: 12 }}>
            Temporary password
            <PasswordInput
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              required
              minLength={6}
            />
          </label>
            <label style={{ marginTop: 12 }}>
              Role
              <select value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}>
                <option value="USER">User (Scout)</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn s" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn" disabled={creating}>{creating ? 'Creating...' : 'Create account'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
          <form className="card" style={{ width: '100%', maxWidth: 400 }} onSubmit={handleResetPassword}>
            <h3>Reset password for {resetUser.name}</h3>
            <label style={{ marginTop: 12 }}>
              New password (min 6 characters)
              <PasswordInput
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn s" onClick={() => setResetUser(null)}>Cancel</button>
              <button type="submit" className="btn" disabled={resetting}>{resetting ? 'Saving...' : 'Reset password'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

function SettingsPage({ showToast }) {
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState({
    lowConfidenceThreshold: 60,
    severityAlertLevel: 4,
    defaultInterfaceLang: 'en',
    aiDiagnosisLang: 'same',
    allowRegistrations: true,
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    apiFetch('/admin/settings').then((d) => {
      if (d.settings) {
        setSaved(d.settings)
        setForm(d.settings)
      }
    })
  }, [])

  useEffect(() => {
  if (!openMenuId) return
  const close = () => setOpenMenuId(null)
  window.addEventListener('click', close)
  return () => window.removeEventListener('click', close)
}, [openMenuId])

  useEffect(() => {
    if (!createOpen && !resetTarget) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setCreateOpen(false)
        setResetTarget(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [createOpen, resetTarget])

  async function handleSave() {
    setSaving(true)
    try {
      const d = await apiFetch('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      })
      setSaved(d.settings)
      setForm(d.settings)
      showToast('Settings saved')
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setSaving(false)
    }
  }

  function handleDiscard() {
    if (saved) setForm(saved)
    showToast('Changes discarded')
  }

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>Settings</h1>
          <div className="mu">Control how the AI flags reports, who gets alerts, and how new users join</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn s" onClick={handleDiscard}>Discard</button>
          <button type="button" className="btn" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>

      {/* Low-confidence threshold */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Low-confidence threshold</h3>
        <p className="sm mu" style={{ margin: '4px 0 16px' }}>
          Reports with an AI confidence below this value are marked &quot;Low confidence&quot; and ask the scout to confirm with an agronomist.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <input
              type="range"
              min={10}
              max={95}
              step={5}
              value={form.lowConfidenceThreshold}
              onChange={(e) => setForm({ ...form, lowConfidenceThreshold: Number(e.target.value) })}
              style={{ accentColor: 'var(--f)', margin: 0 }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--mu)', marginTop: 4 }}>
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--f)' }}>
            {form.lowConfidenceThreshold}% <span className="sm mu" style={{ fontWeight: 400 }}>{form.lowConfidenceThreshold === 60 ? 'default' : ''}</span>
          </div>
        </div>

        <div className="al" style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="b mo">Low confidence</span>
          <span className="sm mu">
            At {form.lowConfidenceThreshold}%, reports scoring below {form.lowConfidenceThreshold}% confidence will automatically enter the AI Review queue.
          </span>
        </div>
      </div>

      {/* Middle 2-Column Cards */}
      <div className="g g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Severity alert level</h3>
          <p className="sm mu" style={{ margin: '4px 0 14px' }}>
            Admins get an alert when a report reaches this severity or higher.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((n) => {
              const active = form.severityAlertLevel === n
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForm({ ...form, severityAlertLevel: n })}
                  style={{
                    padding: '10px 4px',
                    borderRadius: 10,
                    border: active ? '1.5px solid var(--f)' : '1px solid var(--border-strong)',
                    background: active ? 'var(--tint)' : 'var(--surface)',
                    color: active ? 'var(--f)' : 'var(--tx)',
                    cursor: 'pointer',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{n}</div>
                  <div style={{ fontSize: 11, color: active ? 'var(--f)' : 'var(--mu)' }}>{SV[n]}</div>
                </button>
              )
            })}
          </div>
          <div className="al d" style={{ marginTop: 14 }}>
            ● Alerts fire for severity {form.severityAlertLevel} ({SV[form.severityAlertLevel]}) and above.
          </div>
        </div>

        <div className="card">
          <h3>Language defaults</h3>
          <p className="sm mu" style={{ margin: '4px 0 14px' }}>
            Used for new accounts and for AI diagnosis text. Users can still switch with the EN / Tagalog toggle.
          </p>
          <div className="sm mu" style={{ marginBottom: 6 }}>Interface language</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button
              type="button"
              className={form.defaultInterfaceLang === 'en' ? 'btn' : 'btn s'}
              onClick={() => setForm({ ...form, defaultInterfaceLang: 'en' })}
            >
              English
            </button>
            <button
              type="button"
              className={form.defaultInterfaceLang === 'tl' ? 'btn' : 'btn s'}
              onClick={() => setForm({ ...form, defaultInterfaceLang: 'tl' })}
            >
              Tagalog
            </button>
          </div>

          <label>
            <span className="sm mu">AI diagnosis language</span>
            <select
              value={form.aiDiagnosisLang}
              onChange={(e) => setForm({ ...form, aiDiagnosisLang: e.target.value })}
            >
              <option value="same">Same as interface language</option>
              <option value="en">English</option>
              <option value="tl">Tagalog</option>
            </select>
          </label>
        </div>
      </div>

      {/* Allow new registrations */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
        <div>
          <h3>Allow new registrations</h3>
          <p className="sm mu" style={{ margin: '4px 0 0' }}>
            When off, the sign-up page is closed. Only admins can add people from Users, using Create account.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: form.allowRegistrations ? 'var(--f)' : 'var(--mu)' }}>
            {form.allowRegistrations ? 'On' : 'Off'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={form.allowRegistrations}
            onClick={() => setForm({ ...form, allowRegistrations: !form.allowRegistrations })}
            style={{
              width: 46,
              height: 26,
              borderRadius: 999,
              border: 0,
              padding: 3,
              background: form.allowRegistrations ? 'var(--f)' : 'var(--border-strong)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: form.allowRegistrations ? 'flex-end' : 'flex-start',
            }}
          >
            <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#fff' }} />
          </button>
        </div>
      </div>
    </>
  )
}

function NotFoundPage() {
  return (
    <div className="card" style={{ maxWidth: 480, margin: '40px auto', textAlign: 'center', padding: 32 }}>
      <div className="brand" style={{ justifyContent: 'center', marginBottom: 12 }}>
        <LeafMark />ScoutIPM
      </div>
      <h2>Page not found</h2>
      <p className="mu" style={{ margin: '8px 0 20px' }}>
        The page you are looking for does not exist or has been moved.
      </p>
      <Link to="/dashboard" className="btn">Back to Dashboard</Link>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const [toastMsg, setToastMsg] = useState(null)

  const showToast = (text, error = false) => {
    setToastMsg({ text, error })
    setTimeout(() => setToastMsg(null), 3500)
  }

  useEffect(() => {
    if (!getToken()) {
      setChecking(false)
      return
    }
    apiFetch('/auth/me')
      .then((d) => {
        setUser(d.user)
      })
      .catch((err) => {
        if (err.invalidSession) { setToken(null); return }
        setSessionError('Connect to load your account. Offline saving works only while the app stays open and signed in. Previously saved reports are still on this device.')
      })
      .finally(() => setChecking(false))
  }, [])

  function handleLogout() {
    setToken(null)
    setUser(null)
  }

  if (checking) return <div style={{ padding: 32 }}>Loading ScoutIPM...</div>
  if (!user && sessionError && getToken()) return (
    <div className="card" style={{ margin: 32 }}>
      <h2>Connection unavailable</h2>
      <p role="status">{sessionError}</p>
      <button className="btn" onClick={() => window.location.reload()}>Try again</button>
    </div>
  )

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onAuth={setUser} showToast={showToast} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <LangProvider>
      <Shell user={user} onLogout={handleLogout} toastMsg={toastMsg} title="ScoutIPM">
        <OfflineReports key={user.id} user={user} />
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage user={user} />} />
          <Route path="/reports" element={<ReportsPage user={user} />} />
          <Route path="/report/new" element={<NewReportPage user={user} showToast={showToast} />} />
          <Route path="/report/:id" element={<ReportDetailPage user={user} showToast={showToast} />} />
          <Route path="/fields" element={<FieldsPage user={user} showToast={showToast} />} />
          <Route path="/review" element={<ReportsPage user={user} onlyReview />} />
          <Route path="/profile" element={<ProfilePage user={user} />} />
          <Route path="/users" element={<UsersPage currentUser={user} showToast={showToast} />} />
          <Route path="/settings" element={<SettingsPage showToast={showToast} />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Shell>
    </LangProvider>
  )
}