import { Bell, Copy, Cpu, Loader2, LogIn, LogOut, Pause, Play, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { AlertEvent, Device, Zone } from '../lib/api'

export function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  )
}

const input = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-sky-500'

// ---------- AI command ----------
export function AiCommand({ onRun }: { onRun: (prompt: string) => Promise<string> }) {
  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!prompt.trim()) return
    setBusy(true)
    setReply('')
    try {
      setReply(await onRun(prompt))
      setPrompt('')
    } catch (err) {
      setReply(`⚠ ${(err as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="AI assistant" icon={<Sparkles className="size-3.5 text-amber-400" />}>
      <form onSubmit={submit} className="space-y-2">
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder='e.g. "Alert me when I reach within 500 m of Anand railway station"'
          className={`${input} resize-none`}
        />
        <button disabled={busy || !prompt.trim()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2 text-sm font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {busy ? 'Working…' : 'Ask AI'}
        </button>
      </form>
      {reply && <p className="rounded-lg bg-slate-800 p-2.5 text-sm text-slate-200">{reply}</p>}
    </Section>
  )
}

// ---------- New zone (after clicking the map) ----------
export interface Draft {
  lat: number
  lng: number
  radiusM: number
  name: string
  notifyOn: Zone['notifyOn']
}

export function ZoneDraftForm({ draft, onChange, onSave, onCancel }: { draft: Draft; onChange: (d: Draft) => void; onSave: () => void; onCancel: () => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
      className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"
    >
      <p className="text-xs text-amber-300">
        New zone at {draft.lat.toFixed(4)}, {draft.lng.toFixed(4)}
      </p>
      <input className={input} placeholder="Zone name" value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} required autoFocus />
      <label className="block text-xs text-slate-400">
        Radius: {draft.radiusM} m
        <input
          type="range"
          min={50}
          max={5000}
          step={50}
          value={draft.radiusM}
          onChange={(e) => onChange({ ...draft, radiusM: Number(e.target.value) })}
          className="w-full accent-amber-500"
        />
      </label>
      <select className={input} value={draft.notifyOn} onChange={(e) => onChange({ ...draft, notifyOn: e.target.value as Zone['notifyOn'] })}>
        <option value="both">Alert on enter & exit</option>
        <option value="enter">Alert on enter</option>
        <option value="exit">Alert on exit</option>
      </select>
      <div className="flex gap-2">
        <button className="flex-1 rounded-lg bg-amber-500 py-1.5 text-sm font-medium text-slate-950">Save zone</button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-700 px-3 text-sm">
          Cancel
        </button>
      </div>
    </form>
  )
}

// ---------- Zone list ----------
export function ZoneList({ zones, onFocus, onToggle, onDelete }: { zones: Zone[]; onFocus: (z: Zone) => void; onToggle: (z: Zone) => void; onDelete: (z: Zone) => void }) {
  return (
    <Section title={`Zones (${zones.length})`} icon={<Plus className="size-3.5" />}>
      {zones.length === 0 && <p className="text-sm text-slate-500">Click the map or ask the AI to create one.</p>}
      {zones.map((z) => (
        <div key={z.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-800">
          <button onClick={() => onFocus(z)} className="min-w-0 flex-1 text-left">
            <p className={`truncate text-sm ${z.active ? '' : 'text-slate-500 line-through'}`}>{z.name}</p>
            <p className="text-xs text-slate-500">
              {z.radiusM} m · {z.notifyOn}
            </p>
          </button>
          <button onClick={() => onToggle(z)} className="text-slate-500 hover:text-sky-400" aria-label={z.active ? 'Pause zone' : 'Resume zone'}>
            {z.active ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          <button onClick={() => onDelete(z)} className="text-slate-500 hover:text-red-400" aria-label="Delete zone">
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
    </Section>
  )
}

// ---------- Devices ----------
export function DeviceList({ devices, onAdd, onDelete }: { devices: Device[]; onAdd: (name: string) => Promise<Device>; onDelete: (d: Device) => void }) {
  const [name, setName] = useState('')
  const [created, setCreated] = useState<Device | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    setCreated(await onAdd(name))
    setName('')
  }

  return (
    <Section title="Devices" icon={<Cpu className="size-3.5" />}>
      {devices.map((d) => (
        <div key={d.id} className="group flex items-center gap-2 px-2 text-sm">
          <span className={`size-2.5 rounded-full ${d.kind === 'iot' ? 'bg-purple-500' : 'bg-green-500'}`} />
          <span className="flex-1 truncate">{d.name}</span>
          <span className="text-xs text-slate-500">{d.lastLocation ? new Date(d.lastLocation.at).toLocaleTimeString() : 'no data'}</span>
          {d.kind === 'iot' && (
            <button onClick={() => onDelete(d)} className="text-slate-500 opacity-0 group-hover:opacity-100 hover:text-red-400" aria-label="Delete device">
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      ))}
      <form onSubmit={add} className="flex gap-2">
        <input className={input} placeholder="Add IoT device (e.g. ESP8266 tracker)" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="rounded-lg border border-slate-700 px-3 text-sm hover:border-purple-500">Add</button>
      </form>
      {created?.apiKey && (
        <div className="space-y-1 rounded-lg border border-purple-500/40 bg-purple-500/5 p-2.5 text-xs">
          <p className="text-purple-300">Device key for {created.name}. Copy it now, it won't be shown again:</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded bg-slate-900 px-2 py-1">{created.apiKey}</code>
            <button onClick={() => navigator.clipboard.writeText(created.apiKey!)} aria-label="Copy key">
              <Copy className="size-4" />
            </button>
          </div>
          <p className="text-slate-400">
            The device sends <code>POST /api/iot/location</code> with header <code>X-Device-Key</code> and body <code>{'{"lat":…,"lng":…}'}</code>.
          </p>
        </div>
      )}
    </Section>
  )
}

// ---------- Alerts ----------
export function AlertFeed({ alerts }: { alerts: AlertEvent[] }) {
  return (
    <Section title="Alerts" icon={<Bell className="size-3.5" />}>
      {alerts.length === 0 && <p className="text-sm text-slate-500">No alerts yet. Start tracking or connect a device.</p>}
      {alerts.slice(0, 30).map((a) => (
        <div key={a.id} className="flex items-start gap-2 text-sm">
          {a.type === 'enter' ? <LogIn className="mt-0.5 size-4 text-green-400" /> : <LogOut className="mt-0.5 size-4 text-orange-400" />}
          <div className="min-w-0">
            <p>
              <b>{a.deviceName}</b> {a.type === 'enter' ? 'entered' : 'left'} <b>{a.zoneName}</b>
            </p>
            <p className="text-xs text-slate-500">{new Date(a.createdAt).toLocaleString()}</p>
          </div>
        </div>
      ))}
    </Section>
  )
}
