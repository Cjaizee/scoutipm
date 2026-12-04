import { useState, useEffect, useCallback, useRef } from 'react'
import { Routes, Route, Navigate, Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { apiFetch, getToken, setToken } from './api.js'
import ReportCaseMonitoring from './components/ReportCaseMonitoring.jsx'
import ReportPhoto from './ReportPhoto.jsx'
import OfflineReports from './OfflineReports.jsx'
import ReportsMap from './components/ReportsMap.jsx'
import { availableFields, queueReport, syncReports } from './offlineReports.js'
import { LangProvider, useLang } from './i18n.jsx'
import {
  IconDashboard,
  IconReports,
  IconFields,
  IconUsers,
  IconReview,
  IconSettings,
  IconProfile,
  IconLogout,
  IconCamera,
  IconPin,
  IconAlert,
  IconPlus,
  IconMenu,
  IconEdit,
  IconTrash,
  IconSun,
  IconMoon,
} from './components/Icons.jsx'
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

function reportNeedsAttention(r, alertIds) {
  if (!r) return false
  if (r.needsAttention === true) return true
  if (r.monitoring?.needsAttention === true) return true
  if (r.caseMonitoring?.needsAttention === true) return true
  if (r.latestFollowUp?.needsAttention === true) return true
  if (Array.isArray(r.followUps) && r.followUps.length > 0) {
    const latest = r.followUps[0]
    if (latest?.needsAttention && r.caseStatus !== 'RESOLVED' && latest?.status !== 'RESOLVED') {
      return true
    }
  }
  if (alertIds && alertIds.has(r.id)) return true
  return false
}

async function compressImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image.')
  if (file.size > 5 * 1048576) throw new Error('Photo is larger than 5 MB. Choose a smaller one.')
  let img
  try {
    if (typeof createImageBitmap === 'function') {
      img = await createImageBitmap(file)
    } else {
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
  } catch {
    throw new Error('This file could not be read as an image.')
  }
  try {
    const scale = Math.min(1, 800 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    if (!blob) throw new Error('Failed to compress image.')
    return { blob, previewUrl: canvas.toDataURL('image/jpeg', 0.8) }
  } finally {
    img.close?.()
  }
}

function StatusBadge({ diagnosis }) {
  const { t } = useLang()
  const status = diagnosis?.status || 'PENDING'
  const map = {
    COMPLETED: [t('statusDone'), ''],
    PENDING: [t('statusAnalyzing'), 'inf'],
    FAILED: [t('statusFailed'), 'hi'],
    REJECTED: [t('statusRejected'), 'mo'],
  }
  const [label, cls] = map[status] || [t('statusPending'), 'inf']
  return (
    <span className={`b ${cls}`}>
      <i />
      {label}
    </span>
  )
}

function NeedsAttentionBadge() {
  const { lang } = useLang()
  return (
    <span className="badge-attention" title={lang === 'tl' ? 'Kailangan ng agarang pansin' : 'Follow-up requires attention'}>
      <span className="badge-attention-dot" aria-hidden="true" />
      {lang === 'tl' ? 'Dapat tingnan' : 'Needs attention'}
    </span>
  )
}

function SeverityBadge({ n }) {
  const { t } = useLang()
  const cls = n === 5 ? 'crit' : n === 4 ? 'hi' : n === 3 ? 'mo' : ''
  return (
    <span className={`b ${cls}`}>
      <i />
      {n} · {t(`sev${n}`)}
    </span>
  )
}

function ConfirmModal({ open, title, message, confirmLabel = 'Delete', busy = false, error, onCancel, onConfirm }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    if (open && !dialogRef.current.open) dialogRef.current.showModal()
  }, [open])

  if (!open) return null
  return (
    <dialog
      ref={dialogRef}
      className="card confirm-dialog"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-message"
      onCancel={event => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span aria-hidden="true"
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'var(--hi-bg)',
              color: 'var(--hi)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IconAlert width={20} height={20} />
          </span>
          <div>
            <h3 id="confirm-modal-title" style={{ fontSize: 16 }}>{title}</h3>
            <div id="confirm-modal-message" className="sm mu" style={{ marginTop: 6 }}>{message}</div>
          </div>
        </div>
        {error && <p className="al d" role="alert" style={{ marginTop: 16 }}>{error}</p>}
        <div className="confirm-dialog-actions">
          <button type="button" className="btn s" autoFocus onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn d" onClick={onConfirm} disabled={busy}>
            {busy ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

function LeafMark({ size = 34 }) {
  return (
    <span
      className="brand-mark"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: '#f5f2e9',
        border: '1px solid rgba(30, 86, 65, 0.16)',
        padding: 3,
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 64 64" fill="none">
        <path d="M36 22C38 11 49 7 56 8C57 16 52 26 41 28L36 22Z" fill="#68A844" />
        <path d="M12 22V14C12 11.8 13.8 10 16 10H23" stroke="#DF8B3B" strokeWidth="3.8" strokeLinecap="round" />
        <path d="M12 41V48C12 50.2 13.8 52 16 52H23" stroke="#DF8B3B" strokeWidth="3.8" strokeLinecap="round" />
        <circle cx="30" cy="30" r="15" fill="#F8F6EF" stroke="#1E4635" strokeWidth="5" />
        <path d="M41 41L51 51" stroke="#1E4635" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M21 24C23 20 27 18 32 19" stroke="#DF8B3B" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M30 41C35 41 39 37 40 32" stroke="#DF8B3B" strokeWidth="2.8" strokeLinecap="round" />
        <ellipse cx="30" cy="31" rx="4.5" ry="6.2" fill="#1E4635" />
        <circle cx="30" cy="24" r="2.6" fill="#1E4635" />
        <path d="M28.5 22L26 18.5M31.5 22L34 18.5" stroke="#1E4635" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M25.5 28L22 26M25.5 31.5L21.5 32M26 35L23 37.5" stroke="#1E4635" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M34.5 28L38 26M34.5 31.5L38.5 32M34 35L37 37.5" stroke="#1E4635" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  )
}

function Shell({ user, onLogout, toastMsg, children, title, theme, onToggleTheme }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { lang, setLang, t } = useLang()
  const isAdmin = user?.role === 'ADMIN'

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 900 && mobileOpen) {
        setMobileOpen(false)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [mobileOpen])

  const items = [
    ['/dashboard', <IconDashboard />, t('dashboard')],
    ['/reports', <IconReports />, t('reports')],
    ['/fields', <IconFields />, t('fields')],
    ...(isAdmin
      ? [
        ['/users', <IconUsers />, 'Users'],
        ['/review', <IconReview />, t('aiReview')],
        ['/settings', <IconSettings />, 'Settings'],
      ]
      : [['/profile', <IconProfile />, t('profile')]]),
  ]

  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className={`app ${collapsed ? 'c' : ''} ${mobileOpen ? 'o' : ''}`} id="app">
      <div className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      <aside aria-label="Main">
        <div className="brand">
          <div className="brand-left">
            <LeafMark />
            <span className="lb">ScoutIPM</span>
          </div>
          <button
            type="button"
            className="menu-toggle-btn"
            onClick={() => (window.innerWidth <= 900 ? setMobileOpen(!mobileOpen) : setCollapsed(!collapsed))}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <IconMenu />
          </button>
        </div>

        <Link
          className="new-report-cta"
          to="/report/new"
          title={t('newReport')}
          onClick={() => setMobileOpen(false)}
        >
          <span className="lb">{t('newReport')}</span>
          <span className="new-report-plus"><IconPlus width={14} height={14} /></span>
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
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <span className="ico">{icon}</span>
              <span className="lb">{label}</span>
            </Link>
          )
        })}

        <div style={{ flex: 1 }} />

        <div className="sidebar-controls">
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

          <button
            type="button"
            className="theme-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <IconSun width={16} height={16} /> : <IconMoon width={16} height={16} />}
          </button>
        </div>

        <Link
          to="/profile"
          className="user-card"
          title={collapsed ? `${user.name} (${isAdmin ? 'Admin' : 'Scout'})` : undefined}
          onClick={() => setMobileOpen(false)}
        >
          <span className="user-avatar">{initials}</span>
          <span className="lb" style={{ lineHeight: 1.25, minWidth: 0 }}>
            <b style={{ fontSize: 13, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</b>
            <span className="mu" style={{ fontSize: 11 }}>{isAdmin ? 'Admin' : 'Scout'}</span>
          </span>
        </Link>

        <button
          type="button"
          className="logout-btn"
          title={collapsed ? t('logout') : undefined}
          onClick={onLogout}
        >
          <span style={{ width: 30, display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}><IconLogout /></span>
          <span className="lb">{t('logout')}</span>
        </button>
      </aside>

      <div className="shell-content">
        <div className="top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Open menu"
              style={{
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--tx)',
                borderRadius: 8,
                padding: '6px 8px',
                display: 'inline-flex',
                cursor: 'pointer',
              }}
            >
              <IconMenu />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <LeafMark size={28} />
              <h3>{title}</h3>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="lang-switch" role="group" aria-label="Language" style={{ padding: 3 }}>
              <button
                type="button"
                className={`lang-pill ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
                style={{ padding: '3px 8px', fontSize: 11 }}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-pill ${lang === 'tl' ? 'active' : ''}`}
                onClick={() => setLang('tl')}
                style={{ padding: '3px 8px', fontSize: 11 }}
              >
                TL
              </button>
            </div>
            <button
              type="button"
              className="theme-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <IconSun width={15} height={15} /> : <IconMoon width={15} height={15} />}
            </button>
            <Link to="/report/new" className="btn mobile-hide-cta" style={{ padding: '6px 12px', fontSize: 12 }}>
              <IconPlus width={14} height={14} /> {t('newReport')}
            </Link>
          </div>
        </div>
        <main>{children}</main>
      </div>

      <nav className="bot" aria-label="Primary">
        <Link className={location.pathname === '/dashboard' ? 'on' : ''} to="/dashboard">
          <IconDashboard />
          <span>{t('dashboard')}</span>
        </Link>
        <Link className={location.pathname === '/reports' ? 'on' : ''} to="/reports">
          <IconReports />
          <span>{t('reports')}</span>
        </Link>
        <Link to="/report/new">
          <span className="brand-mark" style={{ width: 38, height: 38, marginTop: -14 }}>
            <IconPlus />
          </span>
          <span>New</span>
        </Link>
        <Link className={location.pathname === '/fields' ? 'on' : ''} to="/fields">
          <IconFields />
          <span>{t('fields')}</span>
        </Link>
        {isAdmin ? (
          <Link className={location.pathname === '/review' ? 'on' : ''} to="/review">
            <IconReview />
            <span>{t('aiReview')}</span>
          </Link>
        ) : (
          <Link className={location.pathname === '/profile' ? 'on' : ''} to="/profile">
            <IconProfile />
            <span>{t('profile')}</span>
          </Link>
        )}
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

function LoginPage({ onAuth, showToast, theme, onToggleTheme }) {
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
      .catch(() => { })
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
      const displayName = data.user.name === 'System Administrator' ? 'Admin' : data.user.name.split(' ')[0]
      showToast(`Welcome, ${displayName}!`)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LeafMark />
          <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>ScoutIPM</span>
        </div>

        <div className="auth-hero-content">
          <div style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.14)', fontSize: 12, fontWeight: 600, marginBottom: 16 }}>
            Philippine Field Scouting &amp; IPM
          </div>
          <h1 style={{ color: '#fff', fontSize: 34, lineHeight: 1.15, marginBottom: 14 }}>
            Spot crop pests early. Act with IPM-first guidance.
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.82)', fontSize: 15, margin: '0 0 28px' }}>
            Built for agricultural scouts and technicians—snap a photo in the field, log severity even offline, and get instant AI-assisted recommendations.
          </p>

          <div className="g" style={{ gap: 12 }}>
            <div className="auth-feature">
              <span style={{ marginTop: 2 }}><IconCamera width={18} height={18} /></span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Photo-First AI Diagnosis</div>
                <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>Identifies likely pests &amp; diseases with confidence scores and IPM steps.</div>
              </div>
            </div>
            <div className="auth-feature">
              <span style={{ marginTop: 2 }}><IconPin width={18} height={18} /></span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Works Offline in the Field</div>
                <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>Saves reports locally when signal drops and syncs automatically online.</div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>
          ScoutIPM · Monitoring Rice, Corn, Tomato, Banana &amp; Other Crops
        </div>
      </div>

      <div className="auth-panel" style={{ position: 'relative' }}>
        <button
          type="button"
          className="theme-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          style={{ position: 'absolute', top: 18, right: 18 }}
        >
          {theme === 'dark' ? <IconSun width={16} height={16} /> : <IconMoon width={16} height={16} />}
        </button>

        <div className="auth-box">
          <div className="brand" style={{ paddingLeft: 0, marginBottom: 6, justifyContent: 'flex-start' }}>
            <LeafMark />
            <span>ScoutIPM</span>
          </div>
          <h2 style={{ fontSize: 22, marginBottom: 6 }}>
            {isRegister ? 'Create your scout account' : 'Welcome back, scout'}
          </h2>
          <p className="mu sm" style={{ margin: '0 0 18px' }}>
            {isRegister ? 'Register to log field reports and run AI crop diagnostics.' : 'Log in to report and track crop pests across your fields.'}
          </p>

          <form className="card" onSubmit={handleSubmit}>
            {allowRegister && (
              <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegister}
                  className={`auth-tab ${!isRegister ? 'active' : ''}`}
                  onClick={() => { setIsRegister(false); setError('') }}
                >
                  Log in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRegister}
                  className={`auth-tab ${isRegister ? 'active' : ''}`}
                  onClick={() => { setIsRegister(true); setError('') }}
                >
                  Register
                </button>
              </div>
            )}

            {isRegister && (
              <label style={{ marginBottom: 12 }}>
                Full name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Juan Dela Cruz" required minLength={2} />
              </label>
            )}
            <label>
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="scout@farm.ph" required />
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
            {error && <div className="al d" role="alert" style={{ marginTop: 12 }}>{error}</div>}
            <button className="btn w" type="submit" disabled={busy} style={{ marginTop: 18, padding: '11px 16px' }}>
              {busy ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
            </button>

            {!allowRegister && (
              <p className="sm mu" style={{ marginTop: 12, marginBottom: 0 }}>
                Public sign-up is closed. Ask an administrator to create your account.
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}

function formatIpmSteps(text, lang = 'en') {
  if (!text) return []
  const stepLabels =
    lang === 'tl'
      ? ['Pagbabantay (Monitor)', 'Kultural (Cultural)', 'Biyolohikal (Biological)', 'Kemikal (Huling paraan)']
      : ['Monitor', 'Cultural', 'Biological', 'Chemical (last resort)']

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
      return { title: stepLabels[idx] || (lang === 'tl' ? `Hakbang ${idx + 1}` : `Step ${idx + 1}`), desc: body }
    })
  }

  const sentences = text
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (sentences.length >= 2) {
    return sentences.slice(0, 4).map((s, idx) => ({
      title: stepLabels[idx] || (lang === 'tl' ? `Aksyon ${idx + 1}` : `Action ${idx + 1}`),
      desc: s,
    }))
  }

  return [{ title: lang === 'tl' ? 'Inirerekomendang Aksyon (IPM)' : 'Recommended IPM Action', desc: text }]
}

function ReportsPage({ user, onlyReview = false }) {
  const { lang, t } = useLang()
  const isAdmin = user?.role === 'ADMIN'
  const [reports, setReports] = useState([])
  const [alertIds, setAlertIds] = useState(() => new Set())
  const [onlyAttention, setOnlyAttention] = useState(false)
  const [fields, setFields] = useState([])
  const [filtersOpen, setFiltersOpen] = useState(true)
  const [scope, setScope] = useState('shared')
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

      const [data, dashData] = await Promise.all([
        apiFetch(`/reports?${params.toString()}`, { signal }),
        apiFetch('/dashboard', { signal }).catch(() => null),
      ])
      if (signal?.aborted) return
      let list = data.reports || []
      if (onlyReview) {
        list = list.filter(
          (r) =>
            !r.diagnosis?.reviewedAt && (
              r.diagnosis?.status === 'FAILED' ||
              r.diagnosis?.status === 'REJECTED' ||
              r.diagnosis?.lowConfidence
            )
        )
      }
      setAlertIds(new Set((dashData?.monitoringAlerts || []).map((a) => a.id)))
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
    setOnlyAttention(false)
  }

  const attentionCount = reports.filter((r) => reportNeedsAttention(r, alertIds)).length
  const visibleReports = onlyAttention
    ? reports.filter((r) => reportNeedsAttention(r, alertIds))
    : reports

  const hasActiveFilters = Boolean(
    q || from || fieldId || crop !== 'All crops' || severity || status || onlyAttention
  )

  const totalPages = Math.max(1, Math.ceil(visibleReports.length / PAGE_SIZE))
  const startIdx = (page - 1) * PAGE_SIZE
  const paginated = visibleReports.slice(startIdx, startIdx + PAGE_SIZE)

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>{onlyReview ? t('aiReview') : t('reports')}</h1>
          <div className="mu">
            {onlyReview
              ? 'Unreviewed reports with failed, rejected, or low-confidence AI results'
              : !isAdmin && scope === 'mine'
                ? 'Your submitted crop pest reports'
                : !isAdmin
                  ? 'Shared activity log — reports submitted by field scouts'
                  : t('reportsSub')}
          </div>
        </div>
      </div>

      {isAdmin ? (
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

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search report by field, pest or scout..."
          style={{ flex: 1, minWidth: 200, margin: 0 }}
        />
        <button
          type="button"
          className={`filter-chip-attention ${onlyAttention ? 'active' : ''}`}
          aria-pressed={onlyAttention}
          onClick={() => {
            setOnlyAttention((v) => !v)
            setPage(1)
          }}
        >
          <span className="badge-attention-dot" aria-hidden="true" />
          <span>{lang === 'tl' ? 'Dapat tingnan' : 'Needs attention'}</span>
          {attentionCount > 0 && (
            <span className="filter-chip-count">{attentionCount}</span>
          )}
        </button>
        <Link className="btn" to="/report/new">
          <IconPlus width={14} height={14} /> {t('newReport')}
        </Link>
      </div>

      <div className="card desktop-table" style={{ padding: 0, overflow: 'hidden' }}>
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
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={9} style={{ padding: '10px 14px' }}>
                      <div className="skel" style={{ height: 34 }} />
                    </td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-state">
                    <div style={{ fontWeight: 600, color: 'var(--tx)', marginBottom: 4 }}>
                      {hasActiveFilters
                        ? 'No matching reports'
                        : scope === 'mine'
                          ? 'No personal reports yet'
                          : 'No reports found'}
                    </div>
                    <div className="sm mu" style={{ marginBottom: 14 }}>
                      {hasActiveFilters
                        ? 'Try adjusting or clearing your filters.'
                        : 'Log a new crop photo to start AI-assisted scouting.'}
                    </div>
                    {hasActiveFilters ? (
                      <button type="button" className="btn s" onClick={handleReset}>
                        Clear filters
                      </button>
                    ) : (
                      <Link className="btn" to="/report/new">
                        <IconPlus width={14} height={14} /> Submit a report
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                paginated.map((r) => {
                  const needsAttention = reportNeedsAttention(r, alertIds)
                  return (
                    <tr
                      key={r.id}
                      className={`k ${needsAttention ? 'row-attention' : ''}`}
                      onClick={() => navigate(`/report/${r.id}`)}
                    >
                      <td>
                        {r.photoUrl ? <ReportPhoto className="th" src={r.photoUrl} alt="" /> : <span className="th" />}
                      </td>
                      <td style={{ fontWeight: 600 }}>{r.field?.name}</td>
                      <td>{r.field?.crop}</td>
                      <td style={{ fontWeight: 500 }}>{r.diagnosis?.likelyCause || 'Pending'}</td>
                      <td><SeverityBadge n={r.severity} /></td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                          <StatusBadge diagnosis={r.diagnosis} />
                          {needsAttention && <NeedsAttentionBadge />}
                        </div>
                      </td>
                      <td>{r.scout?.name}</td>
                      <td className="mu" style={{ whiteSpace: 'nowrap' }}>
                        {new Date(r.createdAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </td>
                      <td style={{ color: 'var(--f)', fontWeight: 600, whiteSpace: 'nowrap' }}>View →</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile-first card view */}
      <div className="mobile-list">
        {loading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="skel" style={{ height: 84 }} />
          ))
        ) : paginated.length === 0 ? (
          <div className="card empty-state">
            <div className="mu" style={{ marginBottom: 12 }}>
              {hasActiveFilters
                ? 'No reports match your current filters.'
                : 'No reports found.'}
            </div>
            {hasActiveFilters ? (
              <button type="button" className="btn s" onClick={handleReset}>
                Clear filters
              </button>
            ) : (
              <Link className="btn" to="/report/new">
                <IconPlus width={14} height={14} /> Submit a report
              </Link>
            )}
          </div>
        ) : (
          paginated.map((r) => {
            const needsAttention = reportNeedsAttention(r, alertIds)
            return (
              <div
                key={r.id}
                className={`mobile-report-card ${needsAttention ? 'card-attention' : ''}`}
                onClick={() => navigate(`/report/${r.id}`)}
              >
                {r.photoUrl ? (
                  <ReportPhoto src={r.photoUrl} alt="" style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0, background: 'var(--tint)' }} />
                ) : (
                  <span style={{ width: 64, height: 64, borderRadius: 10, background: 'var(--tint)', flexShrink: 0 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.diagnosis?.likelyCause || 'Pending diagnosis'}
                    </div>
                    <SeverityBadge n={r.severity} />
                  </div>
                  <div className="sm mu" style={{ marginTop: 2 }}>
                    {r.field?.name} · {r.field?.crop}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <StatusBadge diagnosis={r.diagnosis} />
                      {needsAttention && <NeedsAttentionBadge />}
                    </div>
                    <span className="mu" style={{ fontSize: 11, marginLeft: 'auto' }}>
                      {new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {visibleReports.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 10 }}>
          <div className="sm mu">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, visibleReports.length)} of {visibleReports.length} reports
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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

const CAT_KEYS = {
  Insect: 'catInsect',
  Disease: 'catDisease',
  Weed: 'catWeed',
  'Nutrient deficiency': 'catNutrient',
  Other: 'catOther',
  INSECT: 'catInsect',
  DISEASE: 'catDisease',
  WEED: 'catWeed',
  NUTRIENT_DEFICIENCY: 'catNutrient',
  OTHER: 'catOther',
}

function NewReportPage({ user, showToast }) {
  const { t, lang } = useLang()
  const [diagLang, setDiagLang] = useState(lang || 'en')
  const [fields, setFields] = useState([])
  const [fieldId, setFieldId] = useState('')
  const [pestCategory, setPestCategory] = useState('Insect')
  const [severity, setSeverity] = useState(3)
  const [showSevGuide, setShowSevGuide] = useState(false)
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const [coords, setCoords] = useState(null)
  const [locating, setLocating] = useState(false)

  function captureGps() {
    if (!navigator.geolocation) {
      showToast(lang === 'tl' ? 'Hindi magamit ang GPS.' : 'GPS unavailable. You can still save this report.', true)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoords({ latitude: coords.latitude, longitude: coords.longitude })
        setLocating(false)
      },
      () => {
        setLocating(false)
        showToast(lang === 'tl' ? 'Hindi nakuha ang GPS. Maaari pa ring i-save ang ulat.' : 'GPS unavailable. You can still save this report.', true)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  const selectedField = fields.find((f) => f.id === fieldId)

  useEffect(() => {
    availableFields(user.id)
      .then((rows) => {
        setFields(rows)
        if (rows[0]) setFieldId(rows[0].id)
      })
      .catch((err) => setError(err.message))

    apiFetch('/auth/config')
      .then((cfg) => {
        if (cfg?.aiDiagnosisLang === 'en' || cfg?.aiDiagnosisLang === 'tl') {
          setDiagLang(cfg.aiDiagnosisLang)
        } else if (cfg?.aiDiagnosisLang === 'same') {
          setDiagLang(lang || cfg.defaultInterfaceLang || 'en')
        }
      })
      .catch(() => { })

  }, [user.id, lang])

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
        photo: photo.blob,
        fieldId,
        fieldName: selectedField?.name,
        ...coords,
        pestCategory,
        severity,
        notes: notes.trim(),
        lang: diagLang,
      })
      showToast('Report saved on this device. It will sync automatically when connected.')
      syncReports(user.id).catch(() => { })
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

      <form className="split-form" onSubmit={handleSubmit}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3>1. Photo (required)</h3>
            {photo && (
              <button
                type="button"
                onClick={() => setPhoto(null)}
                style={{ border: 0, background: 'none', color: 'var(--hi)', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Remove photo
              </button>
            )}
          </div>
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
                <span className="brand-mark" style={{ width: 46, height: 46, marginBottom: 12, borderRadius: 12 }}>
                  <IconCamera width={22} height={22} />
                </span>
                <b>Take a photo or drop an image here</b>
                <div className="mu sm" style={{ marginTop: 4 }}>JPG, PNG or WebP · max 5 MB</div>
              </>
            )}
          </div>

          <div className="g g2" style={{ marginTop: 12 }}>
            <label className="btn" style={{ margin: 0, cursor: 'pointer' }}>
              <IconCamera width={15} height={15} /> Take photo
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
            Photos are compressed automatically before upload to save mobile data.
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 14 }}>2. Report details</h3>

          <label>
            Field *
            <select value={fieldId} onChange={(e) => setFieldId(e.target.value)} required>
              <option value="">Select a field...</option>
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

          <label style={{ marginTop: 14 }}>
            AI Recommendation Language
            <select value={diagLang} onChange={(e) => setDiagLang(e.target.value)}>
              <option value="en">English</option>
              <option value="tl">Tagalog / Filipino</option>
            </select>
          </label>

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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <label style={{ margin: 0 }}>{t('severityLabel')}</label>
              <button
                type="button"
                onClick={() => setShowSevGuide((v) => !v)}
                style={{ border: 0, background: 'none', color: 'var(--f)', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                {showSevGuide ? t('sevHideGuide') : t('sevViewGuide')}
              </button>
            </div>

            <div className="sev-grid" style={{ marginTop: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = severity === n
                const activeBg = n >= 4 ? 'var(--hi-bg)' : n === 3 ? 'var(--mo-bg)' : 'var(--tint)'
                const activeColor = n >= 4 ? 'var(--hi)' : n === 3 ? 'var(--mo)' : 'var(--f)'
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSeverity(n)}
                    style={{
                      padding: '10px 6px',
                      borderRadius: 10,
                      border: active ? `1.5px solid ${activeColor}` : '1px solid var(--border-strong)',
                      background: active ? activeBg : 'var(--surface)',
                      color: active ? activeColor : 'var(--tx)',
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{n}</div>
                    <div style={{ fontSize: 11, color: active ? activeColor : 'var(--mu)' }}>{t(`sev${n}`)}</div>
                  </button>
                )
              })}
            </div>

            {/* Live basis callout for the selected severity level */}
            <div
              style={{
                marginTop: 8,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--surface-alt)',
                border: '1px solid var(--border)',
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <b style={{ color: 'var(--tx)' }}>
                  Level {severity} ({t(`sev${severity}`)}) · {t(`sev${severity}Range`)}
                </b>
                <span className="mu" style={{ fontSize: 11 }}>{t('sevBasisTitle')}</span>
              </div>
              <div className="mu">{t(`sev${severity}Desc`)}</div>
            </div>

            {/* Optional full 1–5 reference guide (mobile-friendly stacked rows) */}
            {showSevGuide && (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px',
                  borderRadius: 10,
                  background: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  fontSize: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {[1, 2, 3, 4, 5].map((n) => {
                  const selected = severity === n
                  const levelColor = n >= 4 ? 'var(--hi)' : n === 3 ? 'var(--mo)' : 'var(--f)'
                  return (
                    <div
                      key={n}
                      onClick={() => setSeverity(n)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        padding: '8px 10px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        background: selected ? 'var(--tint)' : 'var(--surface-alt)',
                        border: selected ? `1px solid ${levelColor}` : '1px solid transparent',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <b style={{ color: levelColor }}>
                          {n} · {t(`sev${n}`)}
                        </b>
                        <span style={{ fontWeight: 600, fontSize: 11, color: 'var(--tx)' }}>
                          {t(`sev${n}Range`)}
                        </span>
                      </div>
                      <div className="mu" style={{ lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                        {t(`sev${n}Desc`)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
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
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {selectedField?.location && <span className="b">{selectedField.location}</span>}
            <button type="button" className="btn s" onClick={captureGps} disabled={locating}>
              {locating
                ? (lang === 'tl' ? 'Kinukuha ang GPS...' : 'Getting GPS...')
                : (lang === 'tl' ? 'Gamitin ang GPS' : 'Use current GPS')}
            </button>
            {coords && (
              <button type="button" className="btn s" onClick={() => setCoords(null)} disabled={locating}>
                {lang === 'tl' ? 'Alisin ang GPS' : 'Remove GPS'}
              </button>
            )}
          </div>
          <p className="sm mu" role="status">
            {coords
              ? (lang === 'tl' ? 'Nakalakip ang GPS ng report.' : 'GPS attached to this report.')
              : (lang === 'tl' ? 'Optional ang GPS para sa marker sa mapa.' : 'GPS is optional and adds a marker to the map.')}
          </p>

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
  const { lang, t } = useLang()
  const [report, setReport] = useState(null)
  const [retrying, setRetrying] = useState(false)
  const [savingReview, setSavingReview] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editSeverity, setEditSeverity] = useState(3)
  const [editNotes, setEditNotes] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const data = await apiFetch(`/reports/${id}`)
    setReport(data.report)
    setEditSeverity(data.report.severity)
    setEditNotes(data.report.notes || '')
  }, [id])

  useEffect(() => {
    load().catch((err) => showToast(err.message, true))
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

  async function handleReview() {
    setSavingReview(true)
    try {
      const data = await apiFetch(`/reports/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ updatedAt: report.diagnosis.updatedAt }),
      })
      setReport(data.report)
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setSavingReview(false)
    }
  }

  async function handleRetry() {
    setRetrying(true)
    try {
      const data = await apiFetch(`/reports/${id}/retry?lang=${lang}`, {
        method: 'POST',
        body: JSON.stringify({ lang }),
      })
      setReport(data.report)
      showToast('Re-analysis complete')
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setRetrying(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await apiFetch(`/reports/${id}`, { method: 'DELETE' })
      showToast('Report deleted')
      navigate('/reports')
    } catch (err) {
      showToast(err.message, true)
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  if (!report) {
    return (
      <div className="g" style={{ gap: 16 }}>
        <div className="skel" style={{ height: 80 }} />
        <div className="split-detail">
          <div className="skel" style={{ height: 380 }} />
          <div className="skel" style={{ height: 380 }} />
        </div>
      </div>
    )
  }

  const diag = report.diagnosis
  const confPct = diag?.confidence != null ? Math.round(diag.confidence * 100) : 0
  const rawOut = diag?.rawResponse?.modelOutput || {}
  const canModify = user.role === 'ADMIN' || report.scoutId === user.id
  const ipmSteps = formatIpmSteps(diag?.recommendedAction, diag?.rawResponse?.lang || lang)
  const shortCode = `R-${report.id.slice(0, 4).toUpperCase()}`
  const needsAttention = reportNeedsAttention(report)

  return (
    <>
      <div style={{ marginBottom: 10 }}>
        <Link to="/reports" className="sm" style={{ color: 'var(--f)', fontWeight: 600 }}>← Back to reports</Link>
      </div>
      <div className="page-header-card">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>{report.field?.name} · {report.field?.crop}</h1>
            {needsAttention && <NeedsAttentionBadge />}
          </div>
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
              onClick={() => setConfirmDelete(true)}
              style={{ color: 'var(--hi)', borderColor: 'var(--border-strong)' }}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="split-detail">
        <div className="card">
          {report.photoUrl && (
            <ReportPhoto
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
                      color: (editNotes || '').length >= 480 ? 'var(--hi)' : undefined,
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mu">Pest category</span>
                <b>{CAT_LABEL[report.pestCategory] || report.pestCategory}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mu">{t('severity')}</span>
                <div style={{ textAlign: 'right' }}>
                  <SeverityBadge n={report.severity} />
                  <div className="sm mu" style={{ fontSize: 11, marginTop: 3 }}>
                    {t(`sev${report.severity}Range`)}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mu">Scout</span>
                <b>{report.scout?.name}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mu">Date</span>
                <b style={{ textAlign: 'right' }}>{new Date(report.createdAt).toLocaleString()}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="mu">Location</span>
                <b style={{ textAlign: 'right' }}>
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

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 8, flexWrap: 'wrap' }}>
            <h2>AI Diagnosis</h2>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {canModify && diag?.status === 'COMPLETED' && (
                <button type="button" className="btn s" onClick={handleRetry} disabled={retrying}>
                  {retrying ? 'Analyzing...' : 'Re-analyze'}
                </button>
              )}
              <StatusBadge diagnosis={diag} />
            </div>
          </div>

          {diag?.reviewedAt ? (
            <p className="al" style={{ marginBottom: 14 }}>
              {lang === 'tl' ? 'Sinuri ni' : 'Reviewed by'} {diag.reviewedByName} ·{' '}
              {new Date(diag.reviewedAt).toLocaleString(lang === 'tl' ? 'fil-PH' : 'en-PH')}
            </p>
          ) : user.role === 'ADMIN' && ['COMPLETED', 'FAILED', 'REJECTED'].includes(diag?.status) && (
            <button type="button" className="btn s" style={{ marginBottom: 14 }}
              onClick={handleReview} disabled={savingReview || retrying}>
              {lang === 'tl' ? 'Markahang Nasuri' : 'Mark as Reviewed'}
            </button>
          )}

          {diag?.status === 'REJECTED' && (
            <div>
              <div
                style={{
                  background: 'var(--mo-bg)',
                  borderRadius: 12,
                  padding: 24,
                  textAlign: 'center',
                  color: 'var(--mo)',
                  marginBottom: 14,
                  display: 'flex',
                  justifyContent: 'center',
                }}
              >
                <IconAlert width={28} height={28} />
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
                {lang === 'tl' ? 'Naka-save ang ulat at larawan. Hindi natapos ang pagsusuri.' : 'Report and photo saved. Analysis could not finish.'}
              </p>
              <p className="sm mu" style={{ margin: '0 0 16px' }}>
                {t(diag.failureCode || 'aiUnavailable')}
              </p>
              <button type="button" className="btn w" onClick={handleRetry} disabled={retrying}>
                {retrying ? (lang === 'tl' ? 'Sinusubukan...' : 'Retrying...') : (lang === 'tl' ? 'Subukan muli' : 'Try again')}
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

      <ReportCaseMonitoring
        key={report.id}
        report={report}
        canManage={canModify}
        guidance={diag?.status === 'COMPLETED' ? ipmSteps : []}
      />

      <ConfirmModal
        open={confirmDelete}
        title={`Delete report #${shortCode}?`}
        message="This will permanently remove the report, its photo, and its AI diagnosis. This action cannot be undone."
        confirmLabel="Delete report"
        busy={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      />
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
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deletingField, setDeletingField] = useState(false)

  const isAdmin = user?.role === 'ADMIN'

  const load = () => apiFetch('/fields').then((d) => setFields(d.fields || []))
  useEffect(() => {
    load()
  }, [])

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

  async function handleDelete() {
    if (!deleteTarget) return
    setDeletingField(true)
    try {
      await apiFetch(`/fields/${deleteTarget.id}`, { method: 'DELETE' })
      showToast('Field deleted')
      setDeleteTarget(null)
      load()
    } catch (err) {
      showToast(err.message, true)
    } finally {
      setDeletingField(false)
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
        <div className="header-controls">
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
      </div>

      <div className="split-detail">
        <div style={{ minWidth: 0 }}>
          {/* Desktop / Tablet Table */}
          <div className="card desktop-table" style={{ padding: 0, overflow: 'hidden' }}>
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
                                style={{ margin: 0, minWidth: 120 }}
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
                                style={{ margin: 0, minWidth: 100 }}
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
                                style={{ margin: 0, minWidth: 120 }}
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
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label="Edit field"
                                    title="Edit field"
                                    onClick={() => {
                                      setEditingId(f.id)
                                      setEditForm({ name: f.name, crop: f.crop, location: f.location || '' })
                                    }}
                                  >
                                    <IconEdit width={15} height={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn danger"
                                    aria-label="Delete field"
                                    title="Delete field"
                                    onClick={() => setDeleteTarget(f)}
                                  >
                                    <IconTrash width={15} height={15} />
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

          {/* Mobile Card List */}
          <div className="mobile-list">
            {visibleFields.length === 0 ? (
              <div className="card empty-state">No fields registered yet.</div>
            ) : (
              visibleFields.map((f) => {
                const isEditing = editingId === f.id
                return (
                  <div key={f.id} className="card" style={{ padding: 14 }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <label>
                          Field name
                          <input
                            value={editForm.name}
                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          />
                        </label>
                        <label>
                          Crop
                          <select
                            value={editForm.crop}
                            onChange={(e) => setEditForm({ ...editForm, crop: e.target.value })}
                          >
                            {CROPS.map((c) => <option key={c}>{c}</option>)}
                          </select>
                        </label>
                        <label>
                          Location
                          <input
                            value={editForm.location}
                            onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                          />
                        </label>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                          <button type="button" className="btn s" onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                          <button type="button" className="btn" onClick={() => handleUpdate(f.id)}>
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>{f.name}</div>
                          <div className="sm mu" style={{ marginTop: 2 }}>
                            {f.crop} · {f.location || 'No location'}
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                            <span className="b inf">{f._count?.reports ?? 0} reports</span>
                            <span className="mu" style={{ fontSize: 11 }}>Added by {f.createdBy?.name || '—'}</span>
                          </div>
                        </div>
                        {isAdmin && (
                          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label="Edit field"
                              onClick={() => {
                                setEditingId(f.id)
                                setEditForm({ name: f.name, crop: f.crop, location: f.location || '' })
                              }}
                            >
                              <IconEdit width={15} height={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              aria-label="Delete field"
                              onClick={() => setDeleteTarget(f)}
                            >
                              <IconTrash width={15} height={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>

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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete field "${deleteTarget?.name || ''}"?`}
        message={
          (deleteTarget?._count?.reports ?? 0) > 0
            ? `This field has ${deleteTarget._count.reports} linked report(s) and cannot be deleted until those reports are removed.`
            : 'This will permanently remove the field from your cooperative list.'
        }
        confirmLabel="Delete field"
        busy={deletingField}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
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

function DashboardPage({ user, showToast }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'

  const [crop, setCrop] = useState('All crops')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [exportMonth, setExportMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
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

  if (!data && loading) {
    return (
      <div className="g" style={{ gap: 16 }}>
        <div className="skel" style={{ height: 84 }} />
        <div className="g g3">
          <div className="skel" style={{ height: 210 }} />
          <div className="skel" style={{ height: 210 }} />
          <div className="skel" style={{ height: 210 }} />
        </div>
        <div className="g g4">
          <div className="skel" style={{ height: 110 }} />
          <div className="skel" style={{ height: 110 }} />
          <div className="skel" style={{ height: 110 }} />
          <div className="skel" style={{ height: 110 }} />
        </div>
      </div>
    )
  }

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
  const alertIds = new Set((data?.monitoringAlerts || []).map((a) => a.id))

  function handleExportMonthlyCsv() {
    const monthlyReports = reports.filter((r) => {
      if (!r.createdAt) return false
      const d = new Date(r.createdAt)
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      return ym === exportMonth
    })

    if (!monthlyReports.length) {
      showToast(t('noReportsForMonth'), true)
      return
    }

    const headers = [
      'Report ID',
      'Date',
      'Field',
      'Crop',
      'Scout',
      'Category',
      'Severity (1-5)',
      'AI Diagnosis',
      'Confidence (%)',
      'AI Status',
      'Latitude',
      'Longitude',
      'Notes',
    ]

    const escapeCsv = (val) => {
      const str = String(val ?? '').replace(/"/g, '""')
      return `"${str}"`
    }

    const rows = monthlyReports.map((r) => [
      `R-${r.id.slice(0, 4).toUpperCase()}`,
      new Date(r.createdAt).toLocaleDateString('en-CA'),
      r.field?.name || '',
      r.field?.crop || '',
      r.scout?.name || '',
      CAT_LABEL[r.pestCategory] || r.pestCategory || '',
      r.severity ?? '',
      r.diagnosis?.likelyCause || '',
      r.diagnosis?.confidence != null ? Math.round(r.diagnosis.confidence * 100) : '',
      r.diagnosis?.status || 'PENDING',
      r.latitude ?? '',
      r.longitude ?? '',
      r.notes || '',
    ])

    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCsv).join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const cropSlug = crop === 'All crops' ? 'all-crops' : crop.toLowerCase().replace(/\s+/g, '-')
    link.href = url
    link.download = `ScoutIPM-Monthly-Report-${exportMonth}-${cropSlug}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast(t('exportSuccess'))
  }

  const dayMap = new Map()
    ;[...reports].reverse().forEach((r) => {
      const label = new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      dayMap.set(label, (dayMap.get(label) || 0) + 1)
    })
  const rawOverTime = Array.from(dayMap.entries()).map(([date, count]) => ({ date, count }))
  const overTimeData =
    rawOverTime.length === 1
      ? [{ date: '', count: 0 }, rawOverTime[0]]
      : rawOverTime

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

  const cropCounts = CROPS.map((c) => {
    const count = reports.filter((r) => r.field?.crop === c).length
    const pct = reports.length ? Math.round((count / reports.length) * 100) : 0
    return { name: c, value: count, pct, color: CROP_COLORS[c] || '#1e5641' }
  }).filter((c) => c.value > 0)

  const alertLevel = data?.severityAlertLevel ?? 4
  const highCases = reports.filter((r) => r.severity >= alertLevel).slice(0, 6)
  const recentReports = reports.slice(0, 5)
  const fieldsScoutedCount = new Set(reports.map((r) => r.fieldId)).size
  const myReportsCount = reports.filter((r) => r.scoutId === user.id).length

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>{isAdmin ? t('adminDashboard') : t('dashboard')}</h1>
          <div className="mu">{isAdmin ? t('dashSubAdmin') : t('dashSubUser')}</div>
        </div>

        <div className="header-controls">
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
          {(from || to) && (
            <button
              type="button"
              className="btn s"
              onClick={() => {
                setFrom('')
                setTo('')
              }}
            >
              {t('clearDates')}
            </button>
          )}
          <label style={{ width: 155 }}>
            <span className="mu" style={{ fontSize: 11 }}>{t('exportMonthLabel')}</span>
            <input
              type="month"
              value={exportMonth}
              onChange={(e) => setExportMonth(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            onClick={handleExportMonthlyCsv}
          >
            {t('exportCsvBtn')}
          </button>
        </div>
      </div>

      {isAdmin && data?.monitoringAlerts?.length > 0 && (
        <section className="card case-monitoring" aria-labelledby="monitoring-alerts-title">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
            <h2 id="monitoring-alerts-title">{lang === 'tl' ? 'Mga follow-up na dapat tingnan' : 'Follow-ups that need attention'}</h2>
            <NeedsAttentionBadge />
          </div>
          <ul className="case-alert-list">
            {data.monitoringAlerts.map(alert => (
              <li key={alert.id}>
                <Link to={'/report/' + alert.id}>{alert.fieldName}</Link>
                <span className="sm mu">
                  {alert.increased ? alert.previousSeverity + '/5 → ' : ''}{alert.severity}/5
                  {alert.thresholdReached && (lang === 'tl' ? ' · Umabot sa alert threshold' : ' · Alert threshold reached')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
          <div className="mobile-chart-box" style={{ height: 170 }}>
            {overTimeData.length === 0 ? (
              <div className="mu sm" style={{ paddingTop: 60, textAlign: 'center' }}>No timeline data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overTimeData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoutArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2e8b66" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#2e8b66" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--mu)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--mu)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--tx)',
                      borderRadius: 10,
                    }}
                    itemStyle={{ color: 'var(--tx)' }}
                    labelStyle={{ color: 'var(--mu)', fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#2e8b66"
                    strokeWidth={2.2}
                    fill="url(#scoutArea)"
                    dot={{ r: 3.5, fill: '#2e8b66', strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>{t('reportsByPest')}</h3>
          <div className="mobile-chart-box" style={{ height: 170 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPestData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--mu)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--mu)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-alt)' }}
                  contentStyle={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--tx)',
                    borderRadius: 10,
                  }}
                  itemStyle={{ color: 'var(--tx)' }}
                  labelStyle={{ color: 'var(--mu)', fontWeight: 600 }}
                />
                <Bar dataKey="count" fill="#2e8b66" radius={[6, 6, 6, 6]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: 12 }}>{t('reportsByCrop')}</h3>
          {cropCounts.length === 0 ? (
            <div className="mu sm" style={{ paddingTop: 60, textAlign: 'center' }}>No crop reports yet</div>
          ) : (
            <div className="mobile-chart-box" style={{ display: 'flex', alignItems: 'center', gap: 12, height: 170 }}>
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
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--tx)',
                        borderRadius: 10,
                      }}
                      itemStyle={{ color: 'var(--tx)' }}
                    />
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

      {isAdmin ? (
        <div className="g split-detail" style={{ marginBottom: 20 }}>
          <div className="g g3 mobile-kpi-grid">
            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('totalReports')}</span>
                <span className="kpi-icon"><IconReports /></span>
              </div>
              <div className="kpi">{summary.totalReports}</div>
              <DeltaLabel value={deltas.totalReportsPct} suffix="%" />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('activeScouts')}</span>
                <span className="kpi-icon"><IconUsers /></span>
              </div>
              <div className="kpi">{summary.activeScouts}</div>
              <DeltaLabel value={deltas.activeScoutsDiff} />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">HIGH-SEVERITY</span>
                <span className="kpi-icon" style={{ background: 'var(--hi-bg)', color: 'var(--hi)' }}><IconAlert /></span>
              </div>
              <div className="kpi">{summary.highSeverity}</div>
              <DeltaLabel value={deltas.highSeverityDiff} invertColor />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('avgConfidence')}</span>
                <span className="kpi-icon"><IconReview /></span>
              </div>
              <div className="kpi">{summary.avgConfidence}%</div>
              <DeltaLabel value={deltas.avgConfidenceDiff} suffix="%" />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('lowConfidence')}</span>
                <span className="kpi-icon" style={{ background: 'var(--mo-bg)', color: 'var(--mo)' }}><IconAlert /></span>
              </div>
              <div className="kpi">{summary.lowConfidence}</div>
              <DeltaLabel value={deltas.lowConfidenceDiff} invertColor />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('failedDiagnoses')}</span>
                <span className="kpi-icon" style={{ background: 'var(--hi-bg)', color: 'var(--hi)' }}><IconReports /></span>
              </div>
              <div className="kpi">{summary.failedDiagnoses}</div>
              <DeltaLabel value={deltas.failedDiagnosesDiff} invertColor />
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
              <h3>{t('reportsMap')}</h3>
              <div style={{ display: 'flex', gap: 10, fontSize: 11 }}>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#1e6b47', marginRight: 4 }} />{t('sev1')}</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#eab308', marginRight: 4 }} />{t('sev3')}</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#dc2626', marginRight: 4 }} />{t('sev4')}</span>
              </div>
            </div>
            <ReportsMap
              reports={reports}
              lang={lang}
              alertLevel={alertLevel}
            />
          </div>
        </div>
      ) : (
        <div className="g split-detail" style={{ marginBottom: 20 }}>
          <div className="g g2 mobile-kpi-grid">
            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('totalReports')}</span>
                <span className="kpi-icon"><IconReports /></span>
              </div>
              <div className="kpi">{summary.totalReports}</div>
              <div className="sm mu" style={{ marginTop: 6 }}>
                {myReportsCount} {t('mySubmissions')}
              </div>
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('highSeverity')}</span>
                <span className="kpi-icon" style={{ background: 'var(--hi-bg)', color: 'var(--hi)' }}><IconAlert /></span>
              </div>
              <div className="kpi">{summary.highSeverity}</div>
              <DeltaLabel value={deltas.highSeverityDiff} invertColor />
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('fieldsScouted')}</span>
                <span className="kpi-icon"><IconFields /></span>
              </div>
              <div className="kpi">{fieldsScoutedCount}</div>
              <div className="sm mu" style={{ marginTop: 6 }}>
                {crop === 'All crops' ? t('allCrops') : crop}
              </div>
            </div>

            <div className="card card-hover">
              <div className="kpi-head">
                <span className="cap mu">{t('avgConfidence')}</span>
                <span className="kpi-icon"><IconReview /></span>
              </div>
              <div className="kpi">{summary.avgConfidence}%</div>
              <DeltaLabel value={deltas.avgConfidenceDiff} suffix="%" />
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
              <h3>{t('reportsMap')}</h3>
              <div style={{ display: 'flex', gap: 10, fontSize: 11 }}>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#1e6b47', marginRight: 4 }} />{t('sev1')}</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#eab308', marginRight: 4 }} />{t('sev3')}</span>
                <span><i style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: '#dc2626', marginRight: 4 }} />{t('sev4')}</span>
              </div>
            </div>
            <ReportsMap
              reports={reports}
              lang={lang}
              alertLevel={alertLevel}
            />
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
        <h2>{t('highSeverityCases')}</h2>
        <Link to="/reports" style={{ fontSize: 13, fontWeight: 600, color: 'var(--f)', whiteSpace: 'nowrap' }}>
          {t('viewAllReports')} →
        </Link>
      </div>

      <div className="card desktop-table" style={{ padding: 0, overflow: 'hidden' }}>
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
                highCases.map((r) => {
                  const needsAttention = reportNeedsAttention(r, alertIds)
                  return (
                    <tr
                      key={r.id}
                      className={`k ${needsAttention ? 'row-attention' : ''}`}
                      onClick={() => navigate(`/report/${r.id}`)}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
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
                      <td>
                        <div>{r.diagnosis?.likelyCause || 'Pending'}</div>
                        {needsAttention && <div style={{ marginTop: 4 }}><NeedsAttentionBadge /></div>}
                      </td>
                      <td><SeverityBadge n={r.severity} /></td>
                      <td>{r.diagnosis?.confidence != null ? `${Math.round(r.diagnosis.confidence * 100)}%` : '—'}</td>
                      {isAdmin && (
                        <td style={{ color: 'var(--f)', fontWeight: 600 }}>Review</td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mobile-list">
        {highCases.length === 0 ? (
          <div className="card empty-state">No high-severity cases in this date range.</div>
        ) : (
          highCases.map((r) => {
            const needsAttention = reportNeedsAttention(r, alertIds)
            return (
              <div
                key={r.id}
                className={`mobile-report-card ${needsAttention ? 'card-attention' : ''}`}
                onClick={() => navigate(`/report/${r.id}`)}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <b style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.diagnosis?.likelyCause || 'Pending'}
                    </b>
                    <SeverityBadge n={r.severity} />
                  </div>
                  <div className="sm mu" style={{ marginTop: 3 }}>
                    {r.field?.name} ({r.field?.crop}) · Scout: {r.scout?.name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 12, gap: 6, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="mu">
                        Confidence: {r.diagnosis?.confidence != null ? `${Math.round(r.diagnosis.confidence * 100)}%` : '—'}
                      </span>
                      {needsAttention && <NeedsAttentionBadge />}
                    </div>
                    <span style={{ color: 'var(--f)', fontWeight: 600, marginLeft: 'auto' }}>Review →</span>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {!isAdmin && (
        <div style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
            <h2>{t('recentReports')}</h2>
            <Link to="/reports" style={{ fontSize: 13, fontWeight: 600, color: 'var(--f)', whiteSpace: 'nowrap' }}>
              {t('viewAllReports')} →
            </Link>
          </div>

          <div className="card desktop-table" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>TIME</th>
                    <th>FIELD</th>
                    <th>CROP</th>
                    <th>PEST</th>
                    <th>SEVERITY</th>
                    <th>AI STATUS</th>
                    <th>VIEW</th>
                  </tr>
                </thead>
                <tbody>
                  {recentReports.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="mu" style={{ textAlign: 'center', padding: 24 }}>
                        {t('noRecentReports')}
                      </td>
                    </tr>
                  ) : (
                    recentReports.map((r) => {
                      const needsAttention = reportNeedsAttention(r, alertIds)
                      return (
                        <tr
                          key={r.id}
                          className={`k ${needsAttention ? 'row-attention' : ''}`}
                          onClick={() => navigate(`/report/${r.id}`)}
                        >
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {new Date(r.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </td>
                          <td style={{ fontWeight: 600 }}>{r.field?.name}</td>
                          <td>{r.field?.crop}</td>
                          <td>{r.diagnosis?.likelyCause || 'Pending'}</td>
                          <td><SeverityBadge n={r.severity} /></td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                              <StatusBadge diagnosis={r.diagnosis} />
                              {needsAttention && <NeedsAttentionBadge />}
                            </div>
                          </td>
                          <td style={{ color: 'var(--f)', fontWeight: 600 }}>View →</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-list">
            {recentReports.length === 0 ? (
              <div className="card empty-state">{t('noRecentReports')}</div>
            ) : (
              recentReports.map((r) => {
                const needsAttention = reportNeedsAttention(r, alertIds)
                return (
                  <div
                    key={r.id}
                    className={`mobile-report-card ${needsAttention ? 'card-attention' : ''}`}
                    onClick={() => navigate(`/report/${r.id}`)}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <b style={{ fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.diagnosis?.likelyCause || 'Pending'}
                        </b>
                        <SeverityBadge n={r.severity} />
                      </div>
                      <div className="sm mu" style={{ marginTop: 3 }}>
                        {r.field?.name} · {r.field?.crop}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <StatusBadge diagnosis={r.diagnosis} />
                          {needsAttention && <NeedsAttentionBadge />}
                        </div>
                        <span style={{ color: 'var(--f)', fontWeight: 600, fontSize: 12, marginLeft: 'auto' }}>View →</span>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </>
  )
}

function ProfilePage({ user }) {
  const initials = (user.name || 'U')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <>
      <div className="page-header-card">
        <div>
          <h1>Profile</h1>
          <div className="mu">Account details and cooperative role</div>
        </div>
      </div>
      <div className="card" style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 18, marginBottom: 18, borderBottom: '1px solid var(--border)' }}>
          <span className="user-avatar" style={{ width: 52, height: 52, fontSize: 18 }}>{initials}</span>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{user.name}</div>
            <div style={{ marginTop: 4 }}>
              <span className={`b ${user.role === 'ADMIN' ? 'inf' : ''}`}>
                <i />
                {user.role === 'ADMIN' ? 'Administrator' : 'Field Scout'}
              </span>
            </div>
          </div>
        </div>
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
            <div style={{ fontWeight: 600, marginTop: 4, wordBreak: 'break-all' }}>{user.email}</div>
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

  const [removeTarget, setRemoveTarget] = useState(null)
  const [removeError, setRemoveError] = useState('')
  const [removingUser, setRemovingUser] = useState(false)

  function removeUserButton(u, inMenu = false) {
    if (u.id === currentUser.id || u.isActive || u._count?.reports !== 0 || u._count?.fields !== 0) return null
    return (
      <button
        type="button"
        className={inMenu ? 'remove-user-menu-item' : 'btn d s'}
        onClick={() => {
          setRemoveError('')
          setRemoveTarget(u)
        }}
      >
        Remove user
      </button>
    )
  }

  async function handleRemoveUser() {
    if (!removeTarget || removingUser) return
    const { id } = removeTarget
    setRemoveError('')
    setRemovingUser(true)
    try {
      await apiFetch(`/admin/users/${id}`, { method: 'DELETE' })
      setUsers(list => list.filter(account => account.id !== id))
      if (paginated.length === 1) setPage(current => Math.max(1, current - 1))
      setOpenMenuId(null)
      setRemoveTarget(null)
      showToast('Account removed')
    } catch (err) {
      setRemoveError(err.message)
    } finally {
      setRemovingUser(false)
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
          <IconPlus width={14} height={14} /> Create account
        </button>
      </div>

      <div className="header-controls" style={{ marginBottom: 14 }}>
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }}
          placeholder="Search by name or email..."
          style={{ flex: 1, minWidth: 200, margin: 0 }}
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

      <div className="card desktop-table" style={{ padding: 0, overflow: 'visible' }}>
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
                          <span className="b" style={{ background: 'var(--surface-alt)', color: 'var(--mu)' }}><i />Disabled</span>
                        )}
                      </td>
                      <td className="mu" style={{ whiteSpace: 'nowrap' }}>
                        {new Date(u.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                      <td className="mu" style={{ whiteSpace: 'nowrap' }}>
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
                              width: 185,
                              padding: 6,
                              zIndex: 40,
                              boxShadow: 'var(--shadow-lg)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', color: 'var(--tx)', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}
                            >
                              🛡 Change role ({u.role === 'ADMIN' ? 'User' : 'Admin'})
                            </button>
                            <button
                              type="button"
                              onClick={() => { setOpenMenuId(null); setResetUser(u); setNewPassword('') }}
                              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 0, background: 'none', color: 'var(--tx)', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}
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
                            {removeUserButton(u, true)}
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

      {/* Mobile User Cards */}
      <div className="mobile-list">
        {paginated.length === 0 ? (
          <div className="card empty-state">No users match your filters.</div>
        ) : (
          paginated.map((u) => {
            const initials = u.name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase()
            const isYou = u.id === currentUser.id
            return (
              <div key={u.id} className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="user-avatar">{initials}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        {u.name} {isYou && <span className="mu sm">(you)</span>}
                      </div>
                      <div className="sm mu" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u.email}
                      </div>
                    </div>
                  </div>
                  {u.isActive ? (
                    <span className="b"><i />Active</span>
                  ) : (
                    <span className="b" style={{ background: 'var(--surface-alt)', color: 'var(--mu)' }}><i />Disabled</span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  <button type="button" className="btn s" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => handleToggleRole(u)}>
                    Role: {u.role === 'ADMIN' ? 'Admin → User' : 'User → Admin'}
                  </button>
                  <button type="button" className="btn s" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => { setResetUser(u); setNewPassword('') }}>
                    Reset password
                  </button>
                  <button
                    type="button"
                    className={u.isActive ? 'btn d' : 'btn s'}
                    style={{ padding: '6px 10px', fontSize: 12 }}
                    onClick={() => handleToggleStatus(u)}
                  >
                    {u.isActive ? 'Disable' : 'Enable'}
                  </button>
                  {removeUserButton(u)}
                </div>
              </div>
            )
          })
        )}
      </div>

      {filtered.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, flexWrap: 'wrap', gap: 10 }}>
          <div className="sm mu">
            Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of {filtered.length} users
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn s" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '6px 11px' }}>‹</button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button key={p} type="button" className={p === page ? 'btn' : 'btn s'} onClick={() => setPage(p)} style={{ padding: '6px 12px' }}>{p}</button>
            ))}
            <button type="button" className="btn s" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '6px 11px' }}>›</button>
          </div>
        </div>
      )}

      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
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

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="Remove user?"
        message={
          <>
            <div className="remove-user-account">
              <strong>{removeTarget?.name}</strong>
              <div>{removeTarget?.email}</div>
            </div>
            This permanently deletes the account and cannot be undone.
          </>
        }
        confirmLabel="Remove user"
        busy={removingUser}
        error={removeError}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleRemoveUser}
      />

      {resetUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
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
  const { t, setLang } = useLang()
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState({
    lowConfidenceThreshold: 60,
    severityAlertLevel: 4,
    defaultInterfaceLang: 'en',
    aiDiagnosisLang: 'same',
    allowRegistrations: true,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const d = await apiFetch('/admin/settings')
      if (d.settings) {
        setSaved(d.settings)
        setForm(d.settings)
      }
    } catch (err) {
      setLoadError(err.message || 'Settings service unavailable.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  async function handleSave() {
    setSaving(true)
    try {
      const d = await apiFetch('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      })
      setSaved(d.settings)
      setForm(d.settings)
      setLang(d.settings.defaultInterfaceLang)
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

  if (loading && !saved) {
    return (
      <div className="g" style={{ gap: 16 }}>
        <div className="skel" style={{ height: 80 }} />
        <div className="skel" style={{ height: 180 }} />
        <div className="g g2">
          <div className="skel" style={{ height: 180 }} />
          <div className="skel" style={{ height: 180 }} />
        </div>
      </div>
    )
  }

  if (loadError && !saved) {
    return (
      <>
        <div className="page-header-card">
          <div>
            <h1>Settings</h1>
            <div className="mu">Control how the AI flags reports, who gets alerts, and how new users join</div>
          </div>
        </div>
        <div className="card">
          <div className="al d" role="alert" style={{ marginBottom: 14 }}>
            Could not load settings: {loadError}
          </div>
          <button type="button" className="btn" onClick={loadSettings}>
            Try again
          </button>
        </div>
      </>
    )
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

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Low-confidence threshold</h3>
        <p className="sm mu" style={{ margin: '4px 0 16px' }}>
          Reports with an AI confidence below this value are marked &quot;Low confidence&quot; and ask the scout to confirm with an agronomist.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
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

        <div className="al" style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="b mo">Low confidence</span>
          <span className="sm mu">
            At {form.lowConfidenceThreshold}%, reports scoring below {form.lowConfidenceThreshold}% confidence will automatically enter the AI Review queue.
          </span>
        </div>
      </div>

      <div className="g g2" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Severity alert level</h3>
          <p className="sm mu" style={{ margin: '4px 0 14px' }}>
            Admins get an alert when a report reaches this severity or higher.
          </p>
          <div className="sev-grid">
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
            ● Alerts fire for severity {form.severityAlertLevel} ({SV[form.severityAlertLevel]} — {t(`sev${form.severityAlertLevel}Range`)}) and above.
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

      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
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
  const [theme, setTheme] = useState(() => localStorage.getItem('scoutipm_theme') || 'light')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('scoutipm_theme', theme)
  }, [theme])

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))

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
        if (err.invalidSession) {
          setToken(null)
          return
        }
        setSessionError('Connect to load your account. Offline saving works only while the app stays open and signed in. Previously saved reports are still on this device.')
      })
      .finally(() => setChecking(false))
  }, [])

  function handleLogout() {
    setToken(null)
    setUser(null)
  }

  if (checking) return <div style={{ padding: 32 }}>Loading ScoutIPM...</div>
  if (!user && sessionError && getToken()) {
    return (
      <div className="card" style={{ margin: 32 }}>
        <h2>Connection unavailable</h2>
        <p role="status">{sessionError}</p>
        <button className="btn" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )
  }

if (!user) {
    return (
      <Routes>
        <Route
          path="/login"
          element={<LoginPage onAuth={setUser} showToast={showToast} theme={theme} onToggleTheme={toggleTheme} />}
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <LangProvider>
      <Shell user={user} onLogout={handleLogout} toastMsg={toastMsg} title="ScoutIPM" theme={theme} onToggleTheme={toggleTheme}>
        <OfflineReports key={user.id} user={user} />
          <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage user={user} showToast={showToast} />} />
          <Route path="/reports" element={<ReportsPage user={user} />} />
          <Route path="/report/new" element={<NewReportPage user={user} showToast={showToast} />} />
          <Route path="/report/:id" element={<ReportDetailPage user={user} showToast={showToast} />} />
          <Route path="/fields" element={<FieldsPage user={user} showToast={showToast} />} />
          <Route path="/review" element={user.role === 'ADMIN' ? <ReportsPage user={user} onlyReview /> : <Navigate to="/reports" replace />} />
          <Route path="/profile" element={<ProfilePage user={user} />} />
          <Route path="/users" element={<UsersPage currentUser={user} showToast={showToast} />} />
          <Route path="/settings" element={<SettingsPage showToast={showToast} />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Shell>
    </LangProvider>
  )
}