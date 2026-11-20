import { useState, useEffect, useCallback } from 'react'
import { Routes, Route, Navigate, Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { apiFetch, getToken, setToken } from './api.js'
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

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      return reject(new Error('Use a JPG, PNG or WebP image.'))
    }
    if (file.size > 5 * 1048576) {
      return reject(new Error('Photo is larger than 5 MB. Choose a smaller one.'))
    }
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Failed to compress image.'))
          resolve({
            blob,
            previewUrl: URL.createObjectURL(blob),
          })
        },
        'image/jpeg',
        0.8
      )
    }
    img.onerror = () => reject(new Error('This file could not be read as an image.'))
    img.src = url
  })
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
      ? [['/review', '✦', t('aiReview')]]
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

function LoginPage({ onAuth, showToast }) {
  const [isRegister, setIsRegister] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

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
      navigate('/reports')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lg">
      <div className="brand"><span className="ico">❦</span>ScoutIPM</div>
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
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="em" role="alert">{error}</div>}
        <button className="btn w" type="submit" disabled={busy} style={{ marginTop: 16 }}>
          {busy ? 'Please wait...' : isRegister ? 'Register' : 'Log in'}
        </button>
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
      </form>
    </div>
  )
}

function ReportsPage({ onlyReview = false }) {
  const [reports, setReports] = useState([])
  const [q, setQ] = useState('')
  const [crop, setCrop] = useState('All crops')
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (crop !== 'All crops') params.set('crop', crop)
      if (q.trim()) params.set('q', q.trim())
      const data = await apiFetch(`/reports?${params.toString()}`)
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
    } finally {
      setLoading(false)
    }
  }, [crop, q, onlyReview])

  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <h1>{onlyReview ? 'AI Review Queue' : 'Reports'}</h1>
          <div className="mu">
            {onlyReview
              ? 'Reports where AI failed, rejected the photo, or flagged low confidence'
              : 'Shared activity log backed by Supabase & Gemini RAG'}
          </div>
        </div>
        <Link className="btn" to="/report/new">＋ New Report</Link>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by field, diagnosis, notes, or scout..."
          style={{ flex: 1, minWidth: 220, margin: 0 }}
        />
        <select value={crop} onChange={(e) => setCrop(e.target.value)} style={{ width: 180, margin: 0 }}>
          {['All crops', ...CROPS].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="card" style={{ padding: 8 }}>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>PHOTO</th>
                <th>FIELD</th>
                <th>CROP</th>
                <th>DIAGNOSIS</th>
                <th>SEVERITY</th>
                <th>AI STATUS</th>
                <th>SCOUT</th>
                <th>DATE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="mu" style={{ textAlign: 'center', padding: 24 }}>Loading reports...</td></tr>
              ) : reports.length === 0 ? (
                <tr><td colSpan={8} className="mu" style={{ textAlign: 'center', padding: 24 }}>No reports found.</td></tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="k" onClick={() => navigate(`/report/${r.id}`)}>
                    <td>
                      {r.photoUrl ? <img className="th" src={r.photoUrl} alt="" /> : <span className="th" />}
                    </td>
                    <td>{r.field?.name}</td>
                    <td>{r.field?.crop}</td>
                    <td>{r.diagnosis?.likelyCause || 'Pending'}</td>
                    <td><SeverityBadge n={r.severity} /></td>
                    <td><StatusBadge diagnosis={r.diagnosis} /></td>
                    <td>{r.scout?.name}</td>
                    <td>{new Date(r.createdAt).toLocaleDateString()}</td>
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

function NewReportPage({ showToast }) {
  const [fields, setFields] = useState([])
  const [fieldId, setFieldId] = useState('')
  const [pestCategory, setPestCategory] = useState('Disease')
  const [severity, setSeverity] = useState(3)
  const [notes, setNotes] = useState('')
  const [coords, setCoords] = useState({ latitude: '', longitude: '' })
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    apiFetch('/fields').then((d) => {
      setFields(d.fields || [])
      if (d.fields?.[0]) setFieldId(d.fields[0].id)
    })
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          setCoords({
            latitude: pos.coords.latitude.toFixed(5),
            longitude: pos.coords.longitude.toFixed(5),
          }),
        () => {}
      )
    }
  }, [])

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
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
      const formData = new FormData()
      formData.append('photo', photo.blob, 'scout-photo.jpg')
      formData.append('fieldId', fieldId)
      formData.append('pestCategory', pestCategory)
      formData.append('severity', String(severity))
      if (notes.trim()) formData.append('notes', notes.trim())
      if (coords.latitude) formData.append('latitude', coords.latitude)
      if (coords.longitude) formData.append('longitude', coords.longitude)

      const data = await apiFetch('/reports', { method: 'POST', body: formData })
      showToast('Report saved & AI diagnosis complete!')
      navigate(`/report/${data.report.id}`)
    } catch (err) {
      setError(err.message)
      showToast(err.message, true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <h1>New Report</h1>
      <p className="mu">Upload a crop photo to run Gemini + Pinecone IPM RAG diagnosis</p>

      <form className="g" style={{ maxWidth: 760, marginTop: 16 }} onSubmit={handleSubmit}>
        <div className="card">
          <h3>1. Photo (required)</h3>
          <label className="drop" style={{ marginTop: 12 }}>
            {photo ? (
              <img src={photo.previewUrl} alt="Preview" />
            ) : (
              <>
                <b>Take a photo or choose from gallery</b>
                <div className="mu sm">JPG, PNG or WebP · max 5 MB</div>
              </>
            )}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={handleFileChange} />
          </label>
        </div>

        <div className="card">
          <h3>2. Report details</h3>
          <label style={{ marginTop: 12 }}>
            Field *
            <select value={fieldId} onChange={(e) => setFieldId(e.target.value)} required>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.crop} {f.location ? `· ${f.location}` : ''}
                </option>
              ))}
            </select>
          </label>
          <Link to="/fields" className="sm" style={{ color: 'var(--f)' }}>＋ Add or manage fields</Link>

          <div style={{ marginTop: 16 }}>
            <label>Pest category *</label>
            <div className="seg" style={{ marginTop: 4 }}>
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
            <div className="seg" style={{ marginTop: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n}>
                  <input type="radio" name="sev" checked={severity === n} onChange={() => setSeverity(n)} />
                  {n} {SV[n]}
                </label>
              ))}
            </div>
          </div>

          <label style={{ marginTop: 16 }}>
            Field notes (optional)
            <textarea rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe symptoms, spread, or plant stage..." />
          </label>
        </div>

        {error && <div className="al d">{error}</div>}

        <button className="btn w" type="submit" disabled={submitting}>
          {submitting ? 'Uploading & Running AI RAG Diagnosis...' : 'Submit & Analyze'}
        </button>
      </form>
    </>
  )
}

function ReportDetailPage({ user, showToast }) {
  const { id } = useParams()
  const [report, setReport] = useState(null)
  const [retrying, setRetrying] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const data = await apiFetch(`/reports/${id}`)
    setReport(data.report)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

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

  return (
    <>
      <Link to="/reports" className="sm" style={{ color: 'var(--f)' }}>← Back to reports</Link>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '12px 0 20px' }}>
        <div>
          <h1>{report.field?.name} · {report.field?.crop}</h1>
          <div className="mu">By {report.scout?.name} · {new Date(report.createdAt).toLocaleString()}</div>
        </div>
        {canModify && (
          <button className="btn s" onClick={handleDelete} style={{ color: 'var(--hi)', borderColor: 'var(--hi)' }}>
            Delete
          </button>
        )}
      </div>

      <div className="g g3" style={{ alignItems: 'start' }}>
        <div className="card">
          {report.photoUrl && (
            <img src={report.photoUrl} alt="Report" style={{ width: '100%', borderRadius: 12, marginBottom: 12 }} />
          )}
          <div className="g" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div><div className="cap mu">Category</div>{CAT_LABEL[report.pestCategory] || report.pestCategory}</div>
            <div><div className="cap mu">Severity</div><SeverityBadge n={report.severity} /></div>
          </div>
          <div className="cap mu" style={{ marginTop: 12 }}>Notes</div>
          <div>{report.notes || <span className="mu">No notes provided.</span>}</div>
        </div>

        <div className="card" style={{ gridColumn: 'span 2' }}>
          <h3 style={{ marginBottom: 12 }}>AI RAG Diagnosis ({diag?.model || 'Gemini'})</h3>

          {diag?.status === 'REJECTED' && (
            <div className="al w">
              <b>Photo Rejected:</b> Image did not show the reported crop or a valid plant/pest condition.
            </div>
          )}

          {diag?.status === 'FAILED' && (
            <div className="al d">
              <b>Diagnosis Failed:</b> {diag?.rawResponse?.error || 'Request timed out.'}
              <div style={{ marginTop: 12 }}>
                <button className="btn" onClick={handleRetry} disabled={retrying}>
                  {retrying ? 'Retrying...' : 'Retry AI Analysis'}
                </button>
              </div>
            </div>
          )}

          {diag?.status === 'COMPLETED' && (
            <>
              <div className="cap mu">LIKELY CAUSE</div>
              <h2 style={{ marginTop: 4 }}>{diag.likelyCause}</h2>
              {rawOut.secondaryCause && (
                <div className="sm mu" style={{ marginTop: 4 }}>Runner-up: {rawOut.secondaryCause}</div>
              )}

              <div style={{ margin: '16px 0' }}>
                <div className="cap mu">CONFIDENCE · {confPct}%</div>
                <div className="bar" style={{ marginTop: 4 }}>
                  <div style={{ width: `${confPct}%`, background: diag.lowConfidence ? 'var(--mo)' : 'var(--f)' }} />
                </div>
              </div>

              {diag.lowConfidence && (
                <div className="al w" style={{ marginBottom: 12 }}>
                  Low confidence diagnosis. Consult your municipal agriculturist before applying chemical controls.
                </div>
              )}

              {rawOut.evidence && (
                <div style={{ marginBottom: 12 }}>
                  <div className="cap mu">VISUAL EVIDENCE</div>
                  <p className="sm">{rawOut.evidence}</p>
                </div>
              )}

              <div className="cap mu">RECOMMENDED IPM ACTION</div>
              <p>{diag.recommendedAction}</p>
            </>
          )}
        </div>
      </div>
    </>
  )
}

function FieldsPage({ user, showToast }) {
  const [fields, setFields] = useState([])
  const [name, setName] = useState('')
  const [crop, setCrop] = useState('Tomato')
  const [location, setLocation] = useState('')

  const load = () => apiFetch('/fields').then((d) => setFields(d.fields || []))
  useEffect(() => { load() }, [])

  async function handleAdd(e) {
    e.preventDefault()
    await apiFetch('/fields', { method: 'POST', body: JSON.stringify({ name, crop, location }) })
    setName('')
    setLocation('')
    showToast('Field added')
    load()
  }

  async function handleDelete(id) {
    try {
      await apiFetch(`/fields/${id}`, { method: 'DELETE' })
      showToast('Field deleted')
      load()
    } catch (err) {
      showToast(err.message, true)
    }
  }

  return (
    <>
      <h1>Fields</h1>
      <p className="mu">Manage farm plots registered in ScoutIPM</p>

      <div className="card" style={{ padding: 8, marginTop: 16 }}>
        <div className="tw">
          <table>
            <thead>
              <tr><th>FIELD</th><th>CROP</th><th>LOCATION</th><th>REPORTS</th><th>ACTIONS</th></tr>
            </thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>{f.crop}</td>
                  <td>{f.location || '—'}</td>
                  <td>{f._count?.reports ?? 0}</td>
                  <td>
                    {user.role === 'ADMIN' ? (
                      <button className="btn s" onClick={() => handleDelete(f.id)}>Delete</button>
                    ) : (
                      <span className="mu">Scout</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form className="card" style={{ marginTop: 16, maxWidth: 520 }} onSubmit={handleAdd}>
        <h3>Add Field</h3>
        <label style={{ marginTop: 12 }}>Field name *<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label style={{ marginTop: 12 }}>
          Crop *
          <select value={crop} onChange={(e) => setCrop(e.target.value)}>
            {CROPS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label style={{ marginTop: 12 }}>Location<input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Barangay, Municipality" /></label>
        <button className="btn" style={{ marginTop: 16 }} type="submit">Save Field</button>
      </form>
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

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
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
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false))
  }, [])

  function handleLogout() {
    setToken(null)
    setUser(null)
  }

  if (checking) return <div style={{ padding: 32 }}>Loading ScoutIPM...</div>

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
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage user={user} />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/report/new" element={<NewReportPage showToast={showToast} />} />
          <Route path="/report/:id" element={<ReportDetailPage user={user} showToast={showToast} />} />
          <Route path="/fields" element={<FieldsPage user={user} showToast={showToast} />} />
          <Route path="/review" element={<ReportsPage onlyReview />} />
          <Route path="/profile" element={<ProfilePage user={user} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Shell>
    </LangProvider>
  )
}