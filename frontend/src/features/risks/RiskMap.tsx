import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { RISK_STYLE } from '../../components/riskStyle'
import type { Lang, NearbyRisk } from '../../types/api'

function pin(color: string, selected: boolean) {
  const size = selected ? 34 : 26
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid white;box-shadow:0 2px 8px rgba(10,29,51,.35);color:white;font-weight:700;font-size:${selected ? 16 : 13}px">!</span>`,
  })
}

function FitTo({ center, points }: { center: [number, number]; points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    const near = points.slice(0, 8)
    if (near.length) map.fitBounds(L.latLngBounds([center, ...near]).pad(0.25), { maxZoom: 15 })
    else map.setView(center, 14)
  }, [map, center, points])
  return null
}

export function RiskMap({
  center,
  risks,
  lang,
  selectedId,
  onSelect,
}: {
  center: [number, number]
  risks: NearbyRisk[]
  lang: Lang
  selectedId?: number | null
  onSelect?: (id: number) => void
}) {
  const points = risks.map((r) => [r.latitude, r.longitude] as [number, number])
  return (
    <MapContainer center={center} zoom={14} className="h-full w-full" zoomControl={false} attributionControl>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" maxZoom={19} />
      <FitTo center={center} points={points} />
      <CircleMarker center={center} radius={9} pathOptions={{ color: 'white', weight: 3, fillColor: '#2563EB', fillOpacity: 1 }} />
      <CircleMarker center={center} radius={22} pathOptions={{ stroke: false, fillColor: '#2563EB', fillOpacity: 0.15 }} />
      {risks.map((r) => (
        <Marker
          key={r.id}
          position={[r.latitude, r.longitude]}
          icon={pin(RISK_STYLE[r.risk_level].hex, r.id === selectedId)}
          eventHandlers={{ click: () => onSelect?.(r.id) }}
          zIndexOffset={r.id === selectedId ? 1000 : 0}
        >
          <Tooltip direction="top" offset={[0, -12]}>
            {r.localized[lang].hazard_name} · {r.localized[lang].location}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  )
}
