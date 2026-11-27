import { useEffect, useState } from 'react'
import { listQueuedReports, syncReports } from './offlineReports.js'
import { useLang } from './i18n.jsx'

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

export default function OfflineReports({ user }) {
  const { t } = useLang()
  const [online, setOnline] = useState(navigator.onLine)
  const [queue, setQueue] = useState([])
  const [syncing, setSyncing] = useState(false)

  async function refresh() {
    setQueue(await listQueuedReports(user.id))
  }

  async function runSync() {
    if (!navigator.onLine) return
    setSyncing(true)
    try {
      const done = await syncReports(user.id)
      await refresh()
      if (done.length) window.dispatchEvent(new CustomEvent('offline-report-synced'))
    } finally {
      setSyncing(false)
    }
  }

  useEffect(() => {
    refresh()
    runSync()
    const onOnline = () => {
      setOnline(true)
      runSync()
    }
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('offline-report-queued', refresh)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('offline-report-queued', refresh)
    }
  }, [user.id])

  return (
    <div style={{ marginBottom: 14 }}>
      <div
        className={`al ${online ? '' : 'w'}`}
        role="status"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <span>
          {online ? t('onlineBanner') : t('offlineBanner')}
          {queue.length > 0 && ` (${queue.length} ${t('waitingToSync')})`}
        </span>
        {online && queue.length > 0 && (
          <button
            type="button"
            className="btn s"
            onClick={runSync}
            disabled={syncing}
            style={{ padding: '5px 11px', fontSize: 12 }}
          >
            {syncing ? t('syncingBtn') : t('syncNow')}
          </button>
        )}
      </div>

      {queue.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: 6 }}>
          {queue.map((item) => (
            <li
              key={item.id}
              className="card"
              style={{
                padding: '9px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span className="sm">
                <b>{item.fieldName || 'Field'}</b> · {t(CAT_KEYS[item.pestCategory]) || item.pestCategory} · {t('savedOnDevice')}
                {item.lastError && <span style={{ color: 'var(--hi)' }}> · {item.lastError}</span>}
              </span>
              {online && (
                <button
                  type="button"
                  className="btn s"
                  onClick={runSync}
                  disabled={syncing}
                  style={{ padding: '4px 10px', fontSize: 12 }}
                >
                  {t('retry')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}