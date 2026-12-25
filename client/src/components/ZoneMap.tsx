import { useEffect } from 'react'
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import type { Device, Zone } from '../lib/api'

interface Props {
  zones: Zone[]
  devices: Device[]
  draft: { lat: number; lng: number; radiusM: number } | null
  focus: { lat: number; lng: number } | null
  onMapClick: (lat: number, lng: number) => void
}

function ClickHandler({ onMapClick }: { onMapClick: Props['onMapClick'] }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.lng) })
  return null
}

function FlyTo({ focus }: { focus: Props['focus'] }) {
  const map = useMap()
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 15))
  }, [focus, map])
  return null
}

const NOTIFY_LABEL = { enter: 'on enter', exit: 'on exit', both: 'on enter & exit' }

export default function ZoneMap({ zones, devices, draft, focus, onMapClick }: Props) {
  return (
    <MapContainer center={[22.5525, 72.9237]} zoom={13} className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickHandler onMapClick={onMapClick} />
      <FlyTo focus={focus} />

      {zones.map((z) => (
        <Circle
          key={z.id}
          center={[z.lat, z.lng]}
          radius={z.radiusM}
          pathOptions={{ color: z.active ? '#38bdf8' : '#64748b', fillOpacity: z.active ? 0.15 : 0.05, dashArray: z.active ? undefined : '6' }}
        >
          <Popup>
            <b>{z.name}</b>
            <br />
            {z.radiusM} m · alert {NOTIFY_LABEL[z.notifyOn]}
            {!z.active && ' · paused'}
          </Popup>
        </Circle>
      ))}

      {draft && <Circle center={[draft.lat, draft.lng]} radius={draft.radiusM} pathOptions={{ color: '#f59e0b', dashArray: '4' }} />}

      {devices
        .filter((d) => d.lastLocation)
        .map((d) => (
          <CircleMarker
            key={d.id}
            center={[d.lastLocation!.lat, d.lastLocation!.lng]}
            radius={8}
            pathOptions={{ color: '#fff', weight: 2, fillColor: d.kind === 'iot' ? '#a855f7' : '#22c55e', fillOpacity: 1 }}
          >
            <Tooltip direction="top" offset={[0, -8]}>
              {d.name}
            </Tooltip>
          </CircleMarker>
        ))}
    </MapContainer>
  )
}
