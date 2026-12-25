import { MapPinned } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, type User } from '../lib/api'

interface Props {
  onAuth: (token: string, user: User) => void
}

export default function AuthPage({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const body = mode === 'login' ? { email: form.email, password: form.password } : form
      const res = await api<{ token: string; user: User }>(`/auth/${mode}`, { method: 'POST', body })
      onAuth(res.token, res.user)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const field = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 outline-none focus:border-sky-500'

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center gap-2">
          <MapPinned className="size-7 text-sky-400" />
          <h1 className="text-2xl font-bold">
            Geo<span className="text-sky-400">Sense</span> AI
          </h1>
        </div>
        <p className="text-sm text-slate-400">Smart geofencing: real-time alerts when you or your IoT devices enter or leave a zone.</p>

        {mode === 'register' && (
          <input className={field} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        )}
        <input className={field} type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input
          className={field}
          type="password"
          placeholder="Password (min 8 characters)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          minLength={mode === 'register' ? 8 : undefined}
          required
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button disabled={loading} className="w-full rounded-lg bg-sky-600 py-2.5 font-medium hover:bg-sky-500 disabled:opacity-50">
          {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="w-full text-sm text-slate-400 hover:text-slate-200"
        >
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
        </button>
      </form>
    </div>
  )
}
