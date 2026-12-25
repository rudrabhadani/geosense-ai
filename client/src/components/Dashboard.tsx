import { LocateFixed, LogOut, MapPinned, Radio } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { api, tokenStore, type AlertEvent, type Device, type User, type Zone } from '../lib/api'
import { AiCommand, AlertFeed, DeviceList, ZoneDraftForm, ZoneList, type Draft } from './Panels'
import ZoneMap from './ZoneMap'

export default function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [zones, setZones] = useState<Zone[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [alerts, setAlerts] = useState<AlertEvent[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [focus, setFocus] = useState<{ lat: number; lng: number } | null>(null)
  const [tracking, setTracking] = useState(false)
  const [toast, setToast] = useState<AlertEvent | null>(null)
  const [error, setError] = useState('')
  const myPosition = useRef<{ lat: number; lng: number } | null>(null)

  const loadZones = useCallback(() => api<Zone[]>('/zones').then(setZones), [])
  const loadDevices = useCallback(() => api<Device[]>('/devices').then(setDevices), [])

  useEffect(() => {
    Promise.all([loadZones(), loadDevices(), api<AlertEvent[]>('/alerts').then(setAlerts)]).catch((e) => setError(e.message))
  }, [loadZones, loadDevices])

  // Live updates: the server pushes alerts and device positions over Socket.IO
  useEffect(() => {
    const socket = io({ auth: { token: tokenStore.get() } })
    socket.on('alert', (a: AlertEvent) => {
      setAlerts((prev) => [a, ...prev])
      setToast(a)
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(`${a.deviceName} ${a.type === 'enter' ? 'entered' : 'left'} ${a.zoneName}`)
      }
    })
    socket.on('device:location', (d: { deviceId: string; lat: number; lng: number }) => {
      setDevices((prev) => {
        if (!prev.some((x) => x.id === d.deviceId)) {
          loadDevices() // first ping from a new device
          return prev
        }
        return prev.map((x) => (x.id === d.deviceId ? { ...x, lastLocation: { lat: d.lat, lng: d.lng, at: new Date().toISOString() } } : x))
      })
    })
    return () => {
      socket.disconnect()
    }
  }, [loadDevices])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(t)
  }, [toast])

  // Browser tracking: watchPosition reports a new fix whenever the device moves
  useEffect(() => {
    if (!tracking) return
    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported in this browser')
      setTracking(false)
      return
    }
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        if (!myPosition.current) setFocus(point)
        myPosition.current = point
        api('/locations', { method: 'POST', body: point }).catch((e) => setError(e.message))
      },
      (err) => {
        setError(`Location error: ${err.message}`)
        setTracking(false)
      },
      { enableHighAccuracy: true, maximumAge: 10_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [tracking])

  async function saveDraft() {
    if (!draft) return
    await api('/zones', { method: 'POST', body: draft })
    setDraft(null)
    loadZones()
  }

  async function runAi(prompt: string) {
    const res = await api<{ reply: string; changed: boolean }>('/ai/command', {
      method: 'POST',
      body: { prompt, near: myPosition.current ?? undefined },
    })
    if (res.changed) {
      const updated = await api<Zone[]>('/zones')
      setZones(updated)
      if (updated[0]) setFocus({ lat: updated[0].lat, lng: updated[0].lng })
    }
    return res.reply
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-slate-800 px-4 py-2.5">
        <MapPinned className="size-5 text-sky-400" />
        <h1 className="font-bold">
          Geo<span className="text-sky-400">Sense</span> AI
        </h1>
        <button
          onClick={() => setTracking(!tracking)}
          className={`ml-auto flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${tracking ? 'bg-green-600 text-white' : 'border border-slate-700 hover:border-green-500'}`}
        >
          {tracking ? <Radio className="size-4 animate-pulse" /> : <LocateFixed className="size-4" />}
          {tracking ? 'Tracking on' : 'Track my location'}
        </button>
        <span className="hidden text-sm text-slate-400 sm:inline">{user.name}</span>
        <button onClick={onLogout} className="text-slate-400 hover:text-white" aria-label="Log out">
          <LogOut className="size-5" />
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[45%_1fr] md:grid-cols-[1fr_360px] md:grid-rows-1">
        <div className="relative min-h-0">
          <ZoneMap
            zones={zones}
            devices={devices}
            draft={draft}
            focus={focus}
            onMapClick={(lat, lng) => setDraft((d) => ({ name: d?.name ?? '', radiusM: d?.radiusM ?? 300, notifyOn: d?.notifyOn ?? 'both', lat, lng }))}
          />
          {toast && (
            <div className="absolute top-3 left-1/2 z-[1000] -translate-x-1/2 rounded-full bg-slate-900/95 px-4 py-2 text-sm shadow-lg ring-1 ring-sky-500">
              🔔 <b>{toast.deviceName}</b> {toast.type === 'enter' ? 'entered' : 'left'} <b>{toast.zoneName}</b>
            </div>
          )}
        </div>

        <aside className="min-h-0 space-y-6 overflow-y-auto border-t border-slate-800 p-4 md:border-t-0 md:border-l">
          {error && (
            <p onClick={() => setError('')} className="cursor-pointer rounded-lg bg-red-500/10 p-2 text-sm text-red-400">
              {error}
            </p>
          )}
          {draft ? <ZoneDraftForm draft={draft} onChange={setDraft} onSave={saveDraft} onCancel={() => setDraft(null)} /> : <AiCommand onRun={runAi} />}
          <ZoneList
            zones={zones}
            onFocus={(z) => setFocus({ lat: z.lat, lng: z.lng })}
            onToggle={async (z) => {
              await api(`/zones/${z.id}`, { method: 'PATCH', body: { active: !z.active } })
              loadZones()
            }}
            onDelete={async (z) => {
              await api(`/zones/${z.id}`, { method: 'DELETE' })
              loadZones()
            }}
          />
          <DeviceList
            devices={devices}
            onAdd={async (name) => {
              const d = await api<Device>('/devices', { method: 'POST', body: { name } })
              loadDevices()
              return d
            }}
            onDelete={async (d) => {
              await api(`/devices/${d.id}`, { method: 'DELETE' })
              loadDevices()
            }}
          />
          <AlertFeed alerts={alerts} />
        </aside>
      </div>
    </div>
  )
}
