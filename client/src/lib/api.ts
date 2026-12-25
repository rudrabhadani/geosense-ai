export interface User {
  id: string
  name: string
  email: string
}

export interface Zone {
  id: string
  name: string
  lat: number
  lng: number
  radiusM: number
  notifyOn: 'enter' | 'exit' | 'both'
  active: boolean
}

export interface Device {
  id: string
  name: string
  kind: 'browser' | 'iot'
  lastLocation: { lat: number; lng: number; at: string } | null
  insideZoneIds: string[]
  apiKey?: string // only present right after creation
}

export interface AlertEvent {
  id: string
  type: 'enter' | 'exit'
  zoneId: string
  zoneName: string
  deviceName: string
  location: { lat: number; lng: number }
  createdAt: string
}

const TOKEN_KEY = 'geosense_token'

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* storage unavailable (private mode) - session still works in memory */
    }
  },
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** fetch wrapper: adds the JWT, parses JSON, and turns error responses into ApiError. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = tokenStore.get()
  const res = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`)
  return data as T
}
