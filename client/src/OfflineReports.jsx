import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { availableFields, syncReports, localReports, saveLocalReport } from './offlineReports.js'

export default function OfflineReports({ user }) {
  const [online, setOnline] = useState(navigator.onLine)
  const [reports, setReports] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    const refresh = () => localReports(user.id).then(rows => {
      if (alive) { setReports(rows); setError('') }
    }).catch(() => { if (alive) setError('Device storage is unavailable. Offline saving cannot be used.') })
    const sync = () => {
      setOnline(navigator.onLine)
      return syncReports(user.id).then(refresh).catch(err => { if (alive) setError(err.message) })
    }
    refresh()
    sync()
    // Prepare field selection for later use without a connection.
    availableFields(user.id).catch(() => {})
    const timer = setInterval(sync, 20000)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    window.addEventListener('offline-reports-changed', refresh)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      window.removeEventListener('offline-reports-changed', refresh)
    }
  }, [user.id])

  async function retry(report) {
    try {
      await saveLocalReport({ ...report, status: 'pending', message: 'Waiting to retry.' })
      await syncReports(user.id)
    } catch (err) { setError(err.message) }
  }

  const pending = reports.filter(report => report.status !== 'synced')
  if (online && reports.length === 0 && !error) return null
  return (
    <section className="card" aria-label="Offline report sync" style={{ marginBottom: 18 }}>
      <div role="status" aria-live="polite">
        <strong>{online ? 'Online' : 'Offline — you can save reports on this device'}</strong>
        {' · '}{pending.length} report(s) waiting to sync
      </div>
      {!online && <p className="mu">Keep this app open. Reports upload automatically when the connection returns; AI diagnosis runs online. Refreshing or reopening offline is not supported.</p>}
      {error && <p role="alert">{error}</p>}
      {reports.length > 0 && (
        <details>
          <summary>Reports saved on this device ({reports.length})</summary>
          <ul>
            {reports.map(report => (
              <li key={report.id} style={{ margin: '12px 0' }}>
                <strong>{report.fieldName || 'Field report'}</strong> · {new Date(report.createdAt).toLocaleString()}
                <div>{report.status === 'syncing' ? 'Syncing' : report.status === 'synced' ? 'Synced' : 'Pending'} — {report.message}</div>
                {report.serverId && <Link to={`/report/${report.serverId}`}>View report / AI result</Link>}
                {report.status === 'failed' && <button type="button" className="btn s" disabled={!online} onClick={() => retry(report)}>Retry sync</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
