'use client'

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { resolveShowcaseSupabaseAnonKey, resolveShowcaseSupabaseUrl } from '../showcaseCloudConfig'
import { getFreshShowcaseAuthSession } from './showcaseAuthSessionManager'

const GUEST_AUTH_STORAGE_KEY = 'ndjc_showcase_guest_supabase_auth'
let guestClient: SupabaseClient | null = null
let initialization: Promise<Session> | null = null

function getGuestClient(): SupabaseClient {
  if (!guestClient) {
    const url = resolveShowcaseSupabaseUrl()
    const key = resolveShowcaseSupabaseAnonKey()
    if (!url || !key) throw new Error('Guest authentication is not configured.')
    guestClient = createClient(url, key, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        storageKey: GUEST_AUTH_STORAGE_KEY
      }
    })
  }
  return guestClient
}

async function readOrCreateGuestSession(): Promise<Session> {
  const client = getGuestClient()
  const { data: existing, error: readError } = await client.auth.getSession()
  if (readError) throw readError
  if (existing.session) {
    if (!existing.session.user.is_anonymous) throw new Error('Unexpected guest session.')
    return existing.session
  }
  const { data, error } = await client.auth.signInAnonymously()
  if (error) throw error
  if (!data.session?.user.is_anonymous) throw new Error('Guest session is unavailable.')
  return data.session
}

export function ensureShowcaseGuestSession(): Promise<Session> {
  if (!initialization) {
    const initialize = () => readOrCreateGuestSession()
    // Serialize first sign-in across tabs sharing this origin.
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    initialization = (locks ? locks.request(GUEST_AUTH_STORAGE_KEY + ':initialize', initialize) : initialize())
      .finally(() => { initialization = null })
  }
  return initialization
}

export async function getShowcaseScopedAuthorization(clientId: string): Promise<string> {
  const { data, error } = await getGuestClient().auth.getSession()
  if (error) throw error
  if (data.session?.user.is_anonymous && data.session.user.id === clientId) {
    return 'Bearer ' + data.session.access_token
  }
  // Existing merchant chat operations can target a customer ID. Membership
  // is checked by the server using the separate merchant session.
  const merchant = await getFreshShowcaseAuthSession()
  if (merchant) return 'Bearer ' + merchant.accessToken
  throw new Error('Guest session is missing or does not match.')
}
