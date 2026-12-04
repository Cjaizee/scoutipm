import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useLang } from '../i18n.jsx'

const PH_CENTER = [12.8797, 121.774]
const PH_BOUNDS = [
  [4.2, 116.5], // Southwest (Tawi-Tawi / Balabac)
  [21.5, 127.0], // Northeast (Batanes)
]

function hasGps({ latitude, longitude }) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  )
}

export default function ReportsMap({ reports = [], lang: langProp, alertLevel = 4 }) {
  const { lang: contextLang } = useLang()
  const lang = langProp || contextLang
  const missing = reports.filter((r) => !hasGps(r)).length
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layerRef = useRef(null)
  const navigate = useNavigate()
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Initialize Leaflet map locked to the Philippines
  useEffect(() => {
    if (!online || !containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: PH_CENTER,
      zoom: 6,
      minZoom: 5,
      maxZoom: 18,
      maxBounds: PH_BOUNDS,
      maxBoundsViscosity: 1.0,
      scrollWheelZoom: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map)

    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    const timer = setTimeout(() => map.invalidateSize(), 100)

    return () => {
      clearTimeout(timer)
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [online])

  // Render severity pins for all reports with GPS
  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()

    const bounds = []
    reports.filter(hasGps).forEach((r) => {
      const coords = [r.latitude, r.longitude]
      bounds.push(coords)

      const isHigh = r.severity >= alertLevel
      const color = isHigh ? '#dc2626' : r.severity === 3 ? '#eab308' : '#1e6b47'
      const marker = L.circleMarker(coords, {
        radius: isHigh ? 9 : 7,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      })

      const cause = r.diagnosis?.likelyCause || r.pestCategory || (lang === 'tl' ? 'Naghihintay ng pagsusuri' : 'Pending diagnosis')
      const locText = r.field?.location ? ` · ${r.field.location}` : ''
      const gpsTag = lang === 'tl' ? ' (GPS ng ulat)' : ' (Report GPS)'

      const popupEl = document.createElement('div')
      popupEl.style.fontFamily = 'inherit'
      popupEl.style.minWidth = '175px'

      const titleEl = document.createElement('div')
      titleEl.style.cssText = 'font-weight:700;font-size:13px;margin-bottom:2px;'
      titleEl.textContent = r.field?.name || (lang === 'tl' ? 'Bukid' : 'Field')

      const subEl = document.createElement('div')
      subEl.style.cssText = 'font-size:11px;opacity:0.75;margin-bottom:6px;'
      subEl.textContent = `${r.field?.crop || ''}${locText}${gpsTag}`

      const detailEl = document.createElement('div')
      detailEl.style.cssText = 'font-size:12px;margin-bottom:6px;'
      const causeBold = document.createElement('b')
      causeBold.textContent = cause
      detailEl.appendChild(causeBold)
      detailEl.appendChild(
        document.createTextNode(
          lang === 'tl' ? ` · Lubha ${r.severity}/5` : ` · Severity ${r.severity}/5`
        )
      )

      const btnEl = document.createElement('button')
      btnEl.type = 'button'
      btnEl.style.cssText =
        'border:0;background:#1e5641;color:#fff;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;width:100%;'
      btnEl.textContent = lang === 'tl' ? 'Tingnan ang ulat →' : 'View report →'
      btnEl.addEventListener('click', () => {
        navigate(`/report/${r.id}`)
      })

      popupEl.append(titleEl, subEl, detailEl, btnEl)
      marker.bindPopup(popupEl)
      marker.addTo(layer)
    })

    if (bounds.length === 1) {
      map.setView(bounds[0], 13)
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13 })
    }
  }, [reports, navigate, online, lang, alertLevel])

  if (!online) {
    return (
      <div
        className="reports-map-box"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, textAlign: 'center' }}
      >
        <span className="sm mu">
          {lang === 'tl'
            ? `Hindi available ang mapa offline · ${reports.length} (na) ulat ang naka-log`
            : `Map tiles unavailable offline · ${reports.length} report(s) logged`}
        </span>
      </div>
    )
  }

  return (
    <>
      {missing > 0 && (
        <p className="sm mu" style={{ margin: '0 0 8px' }}>
          {lang === 'tl'
            ? `Walang GPS: ${missing}. Hindi ipinakita sa mapa.`
            : `Missing GPS: ${missing}. Omitted from the map.`}
        </p>
      )}
      <div
        ref={containerRef}
        className="reports-map-box"
        style={{ zIndex: 1, minHeight: 210 }}
        aria-label="Field reports geographic map"
      />
    </>
  )
}