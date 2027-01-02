'use client'
import { useEffect, useRef, useState } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '@/features/feature-showcase-web/showcaseCloudConfig'

export function useMerchantAuthorization() {
  const [details, setDetails] = useState<{ client_name: string; redirect_host: string } | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signedIn, setSignedIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const session = useRef<Session | null>(null)
  const query = useRef('')
  useEffect(() => {
    query.current = window.location.search
    fetch('/api/mcp/oauth/authorize' + query.current, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error(); setDetails(await r.json()) })
      .catch(() => setError('This authorization request is invalid or unavailable.'))
  }, [])
  async function signIn() {
    setBusy(true); setError('')
    try {
      const client = createClient(resolveShowcaseSupabaseUrl(), resolveShowcaseSupabaseAnonKey(), {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      })
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (error || !data.session) throw new Error()
      session.current = data.session
      setPassword(''); setSignedIn(true)
    } catch { setError('Sign-in failed. Check your merchant credentials.') }
    finally { setBusy(false) }
  }
  async function decide(approve: boolean) {
    setBusy(true); setError('')
    try {
      const body: Record<string, unknown> = Object.fromEntries(new URLSearchParams(query.current))
      Object.assign(body, { approve, access_token: session.current?.access_token,
        refresh_token: session.current?.refresh_token, expires_at: session.current?.expires_at })
      const response = await fetch('/api/mcp/oauth/authorize', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!response.ok) throw new Error()
      const result = await response.json()
      window.location.assign(result.redirect)
    } catch { setError('Authorization failed. Sign in with an active merchant account and try again.') }
    finally { setBusy(false) }
  }
  return { details, email, setEmail, password, setPassword, signedIn, busy, error, signIn, decide }
}
