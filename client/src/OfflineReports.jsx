import { useEffect, useState } from 'react'
import { localReports, saveLocalReport, syncReports } from './offlineReports.js'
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
  const [items, setItems] = useState([])
  const [syncing, setSyncing] = useState(false)

  async function refresh() {
    setItems(await localReports(user.id))
  }

  async function runSync() {
    if (!navigator.onLine) return
    setSyncing(true)
    try {
      await syncReports(user.id)
      await refresh()
    } finally {
      setSyncing(false)
    }
  }

  async function retryItem(report) {
    await saveLocalReport({
      ...report,
      status: 'pending',
      message: 'Saved on this device. Waiting to sync.',
    })
    await runSync()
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
    window.addEventListener('offline-reports-changed', refresh)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('offline-reports-changed', refresh)
    }
  }, [user.id])

  const unsynced = items.filter((r) => r.status !== 'synced')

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
          {unsynced.length > 0 && ` (${unsynced.length} ${t('waitingToSync')})`}
        </span>
        {online && unsynced.length > 0 && (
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

      {unsynced.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: 6 }}>
          {unsynced.map((item) => (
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
                {item.status === 'failed' && item.message && (
                  <span style={{ color: 'var(--hi)' }}> · {item.message}</span>
                )}
              </span>
              {online && (
                <button
                  type="button"
                  className="btn s"
                  onClick={() => retryItem(item)}
                  disabled={syncing || item.status === 'syncing'}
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