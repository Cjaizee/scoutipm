import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const PH_CENTER = [12.8797, 121.774]
const PH_BOUNDS = [
  [4.2, 116.5], // Southwest (Tawi-Tawi / Balabac)
  [21.5, 127.0], // Northeast (Batanes)
]
function hasGps({ latitude, longitude }) {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
}

export default function ReportsMap({ reports = [], lang }) {
  const missing = reports.filter(r => !hasGps(r)).length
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

  // Render severity pins for all reports
  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()


    const bounds = []
    reports.filter(hasGps).forEach(r => {
      const coords = [r.latitude, r.longitude]
      bounds.push(coords)

      const color = r.severity >= 4 ? '#dc2626' : r.severity === 3 ? '#eab308' : '#1e6b47'
      const marker = L.circleMarker(coords, {
        radius: r.severity >= 4 ? 9 : 7,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      })

      const cause = r.diagnosis?.likelyCause || r.pestCategory || 'Pending diagnosis'
      const locText = r.field?.location ? ` · ${r.field.location}` : ''
      const gpsTag = ' (Report GPS)'

      const popupEl = document.createElement('div')
      popupEl.style.fontFamily = 'inherit'
      popupEl.style.minWidth = '175px'
      popupEl.innerHTML = `
        <div style="font-weight:700;font-size:13px;margin-bottom:2px;">${r.field?.name || 'Field'}</div>
        <div style="font-size:11px;opacity:0.75;margin-bottom:6px;">${r.field?.crop || ''}${locText}${gpsTag}</div>
        <div style="font-size:12px;margin-bottom:6px;"><b>${cause}</b> · Severity ${r.severity}/5</div>
        <button type="button" data-report-id="${r.id}" style="border:0;background:#1e5641;color:#fff;padding:5px 10px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;width:100%;">
          View report →
        </button>
      `

      popupEl.querySelector('button')?.addEventListener('click', () => {
        navigate(`/report/${r.id}`)
      })

      marker.bindPopup(popupEl)
      marker.addTo(layer)
    })

    if (bounds.length === 1) {
      map.setView(bounds[0], 13)
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 13 })
    }
  }, [reports, navigate, online])

  if (!online) {
    return (
      <div className="reports-map-box" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, textAlign: 'center' }}>
        <span className="sm mu">Map tiles unavailable offline · {reports.length} report(s) logged</span>
      </div>
    )
  }

  return (
    <>
      {missing > 0 && <p className="sm mu">{lang === 'tl'
        ? `Walang GPS: ${missing}. Hindi ipinakita sa mapa.`
        : `Missing GPS: ${missing}. Omitted from the map.`}</p>}
    <div
      ref={containerRef}
      className="reports-map-box"
      style={{ zIndex: 1, minHeight: 210 }}
      aria-label="Field reports geographic map"
    />
    </>
  )
}