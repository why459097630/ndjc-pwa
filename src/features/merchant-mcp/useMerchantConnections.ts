'use client'
import { useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '@/features/feature-showcase-web/showcaseCloudConfig'
type Connection = { id: string; client_id: string; client_name: string; created_at: string; refresh_expires_at: string }
export function useMerchantConnections() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [rows, setRows] = useState<Connection[] | null>(null), [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const token = useRef('')
  async function load() {
    setBusy(true); setError('')
    try {
      const client = createClient(resolveShowcaseSupabaseUrl(), resolveShowcaseSupabaseAnonKey(),
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (error || !data.session) throw new Error()
      token.current = data.session.access_token
      const r = await fetch('/api/mcp/connections', { headers: { Authorization: 'Bearer ' + token.current }, cache: 'no-store' })
      if (!r.ok) throw new Error()
      setRows(await r.json()); setPassword('')
    } catch { setError('Unable to load connections. Sign in again.') }
    finally { setBusy(false) }
  }
  async function revoke(id: string) {
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/mcp/connections', { method: 'POST',
        headers: { Authorization: 'Bearer ' + token.current, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }) })
      if (!r.ok) throw new Error()
      setRows(old => old?.filter(row => row.id !== id) || [])
    } catch { setError('Unable to revoke the connection. Sign in again if your session expired.') }
    finally { setBusy(false) }
  }
  return { email, setEmail, password, setPassword, rows, error, busy, load, revoke }
}
