import { useEffect, useState } from 'react'
import AuthPage from './components/AuthPage'
import Dashboard from './components/Dashboard'
import { api, tokenStore, type User } from './lib/api'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(() => !!tokenStore.get())

  // Restore the session from a saved token
  useEffect(() => {
    if (!tokenStore.get()) return
    api<User>('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.set(null))
      .finally(() => setChecking(false))
  }, [])

  if (checking) return <div className="flex h-dvh items-center justify-center text-slate-500">Loading…</div>

  if (!user) {
    return (
      <AuthPage
        onAuth={(token, u) => {
          tokenStore.set(token)
          setUser(u)
        }}
      />
    )
  }

  return (
    <Dashboard
      user={user}
      onLogout={() => {
        tokenStore.set(null)
        setUser(null)
      }}
    />
  )
}
