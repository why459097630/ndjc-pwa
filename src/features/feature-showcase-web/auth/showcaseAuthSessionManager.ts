'use client'

import {
  createClient,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
  type User
} from '@supabase/supabase-js'
import {
  resolveShowcaseSupabaseAnonKey,
  resolveShowcaseSupabaseUrl
} from '../showcaseCloudConfig'

const SHOWCASE_SUPABASE_AUTH_STORAGE_KEY = 'ndjc_showcase_supabase_auth'
const SHOWCASE_AUTH_REFRESH_EARLY_SECONDS = 300
const MERCHANT_PERSISTENCE_KEY = 'ndjc_showcase_merchant_persistence'
const temporaryAuthStorage = new Map<string, string>()
let merchantPersistence: boolean | null = null

function usePersistentMerchantStorage(): boolean {
  if (merchantPersistence !== null) return merchantPersistence
  if (typeof window === 'undefined') return false
  try {
    const preference = window.localStorage.getItem(MERCHANT_PERSISTENCE_KEY)
    if (preference) return merchantPersistence = preference === 'remember'
    // Migrate existing remembered sessions without retaining unremembered tokens.
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i) || ''
      if (key.startsWith('ndjc_showcase_login_remember:') && window.localStorage.getItem(key) === 'true') {
        return merchantPersistence = true
      }
    }
    for (const suffix of ['', '-code-verifier', '-user']) {
      window.localStorage.removeItem(SHOWCASE_SUPABASE_AUTH_STORAGE_KEY + suffix)
    }
  } catch { /* Storage can be unavailable. */ }
  return merchantPersistence = false
}

export function configureShowcaseMerchantPersistence(remember: boolean): void {
  merchantPersistence = remember
  temporaryAuthStorage.clear()
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MERCHANT_PERSISTENCE_KEY, remember ? 'remember' : 'temporary')
    for (const suffix of ['', '-code-verifier', '-user']) {
      window.localStorage.removeItem(SHOWCASE_SUPABASE_AUTH_STORAGE_KEY + suffix)
    }
  } catch { /* Fall back to the in-memory session. */ }
}

const merchantAuthStorage = {
  getItem(key: string): string | null {
    if (!usePersistentMerchantStorage()) return temporaryAuthStorage.get(key) ?? null
    try { return window.localStorage.getItem(key) } catch { return temporaryAuthStorage.get(key) ?? null }
  },
  setItem(key: string, value: string): void {
    if (usePersistentMerchantStorage()) {
      try { window.localStorage.setItem(key, value); return } catch { /* Fall back to memory. */ }
    }
    temporaryAuthStorage.set(key, value)
  },
  removeItem(key: string): void {
    temporaryAuthStorage.delete(key)
    if (typeof window !== 'undefined') {
      try { window.localStorage.removeItem(key) } catch { /* Best effort. */ }
    }
  }
}

let showcaseSupabaseClient: SupabaseClient | null = null
let showcaseAuthRefreshPromise: Promise<ShowcaseAuthSessionSnapshot | null> | null = null

export type ShowcaseAuthSessionSnapshot = {
  accessToken: string
  authUserId: string
  email: string | null
  expiresAt: number | null
  session: Session
}

export type ShowcaseAuthUserSnapshot = {
  authUserId: string
  email: string | null
  user: User
}

export type ShowcaseAuthStateChangeHandler = (
  event: AuthChangeEvent,
  session: ShowcaseAuthSessionSnapshot | null
) => void

export type ShowcaseAuthUnsubscribe = {
  unsubscribe: () => void
}

export class ShowcaseAuthSessionError extends Error {
  code: string
  status: number | null

  constructor(message: string, code: string, status: number | null = null) {
    super(message)
    this.name = 'ShowcaseAuthSessionError'
    this.code = code
    this.status = status
  }
}

function normalizeNullableText(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return text ? text : null
}

function normalizeRequiredText(value: unknown): string {
  return String(value ?? '').trim()
}

function requireShowcaseAuthConfig(): {
  supabaseUrl: string
  supabaseAnonKey: string
} {
  const supabaseUrl = resolveShowcaseSupabaseUrl()
  const supabaseAnonKey = resolveShowcaseSupabaseAnonKey()

  if (!supabaseUrl) {
    throw new ShowcaseAuthSessionError(
      'Supabase URL is missing.',
      'missing_supabase_url'
    )
  }

  if (!supabaseAnonKey) {
    throw new ShowcaseAuthSessionError(
      'Supabase anon key is missing.',
      'missing_supabase_anon_key'
    )
  }

  return {
    supabaseUrl,
    supabaseAnonKey
  }
}

function toShowcaseAuthSessionSnapshot(session: Session | null): ShowcaseAuthSessionSnapshot | null {
  if (!session?.access_token || !session.user?.id) {
    return null
  }

  return {
    accessToken: session.access_token,
    authUserId: session.user.id,
    email: normalizeNullableText(session.user.email),
    expiresAt: typeof session.expires_at === 'number' ? session.expires_at : null,
    session
  }
}

function isShowcaseAuthSessionExpiringSoon(session: ShowcaseAuthSessionSnapshot): boolean {
  if (typeof session.expiresAt !== 'number') {
    return false
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  return session.expiresAt <= nowSeconds + SHOWCASE_AUTH_REFRESH_EARLY_SECONDS
}

function toShowcaseAuthUserSnapshot(user: User | null): ShowcaseAuthUserSnapshot | null {
  if (!user?.id) {
    return null
  }

  return {
    authUserId: user.id,
    email: normalizeNullableText(user.email),
    user
  }
}

export function getShowcaseSupabaseClient(): SupabaseClient {
  if (showcaseSupabaseClient) {
    return showcaseSupabaseClient
  }

  const {
    supabaseUrl,
    supabaseAnonKey
  } = requireShowcaseAuthConfig()

  showcaseSupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      storage: merchantAuthStorage,
      storageKey: SHOWCASE_SUPABASE_AUTH_STORAGE_KEY
    },
    global: {
      headers: {
        'x-ndjc-client': 'showcase-pwa'
      }
    }
  })

  return showcaseSupabaseClient
}

export async function signInShowcaseAuthWithPassword(input: {
  email: string
  password: string
}): Promise<ShowcaseAuthSessionSnapshot> {
  const email = normalizeRequiredText(input.email)
  const password = String(input.password ?? '')

  if (!email || !password) {
    throw new ShowcaseAuthSessionError(
      'Email and password are required.',
      'missing_credentials'
    )
  }

  const {
    data,
    error
  } = await getShowcaseSupabaseClient().auth.signInWithPassword({
    email,
    password
  })

  if (error) {
    throw new ShowcaseAuthSessionError(
      error.message || 'Invalid account or password.',
      error.name || 'auth_sign_in_failed',
      typeof error.status === 'number' ? error.status : null
    )
  }

  const snapshot = toShowcaseAuthSessionSnapshot(data.session)

  if (!snapshot) {
    throw new ShowcaseAuthSessionError(
      'Auth session is missing after sign in.',
      'missing_session_after_sign_in'
    )
  }

  return snapshot
}

export async function signOutShowcaseAuth(): Promise<void> {
  try {
    const { error } = await getShowcaseSupabaseClient().auth.signOut({ scope: 'local' })
    if (!error) return
    throw new ShowcaseAuthSessionError(
      error.message || 'Failed to sign out.',
      error.name || 'auth_sign_out_failed',
      typeof error.status === 'number' ? error.status : null
    )
  } catch (error) {
    clearShowcaseAuthLocalStorage()
    throw error
  }
}

function clearShowcaseAuthLocalStorage(): void {
  temporaryAuthStorage.clear()
  if (typeof window === 'undefined') return
  try {
    for (const suffix of ['', '-code-verifier', '-user']) {
      window.localStorage.removeItem(SHOWCASE_SUPABASE_AUTH_STORAGE_KEY + suffix)
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

export type ShowcasePasswordVerification = 'verified' | 'incorrect' | 'unavailable' | 'identity_mismatch'

export async function verifyShowcaseCurrentPassword(input: {
  email: string
  password: string
  authUserId: string
}): Promise<ShowcasePasswordVerification> {
  const { supabaseUrl, supabaseAnonKey } = requireShowcaseAuthConfig()
  const verifier = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'ndjc_showcase_password_verification'
    }
  })
  try {
    const { data, error } = await verifier.auth.signInWithPassword({
      email: input.email,
      password: input.password
    })
    if (error) {
      return error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)
        ? 'incorrect' : 'unavailable'
    }
    if (!data.user?.id) return 'unavailable'
    return data.user.id.toLowerCase() === input.authUserId.toLowerCase() ? 'verified' : 'identity_mismatch'
  } catch {
    return 'unavailable'
  } finally {
    try { await verifier.auth.signOut({ scope: 'local' }) } catch { /* Temporary session only. */ }
  }
}

export async function getShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot | null> {
  const {
    data,
    error
  } = await getShowcaseSupabaseClient().auth.getSession()

  if (error) {
    throw new ShowcaseAuthSessionError(
      error.message || 'Failed to read auth session.',
      error.name || 'auth_get_session_failed',
      typeof error.status === 'number' ? error.status : null
    )
  }

  return toShowcaseAuthSessionSnapshot(data.session)
}

async function refreshShowcaseAuthSessionOnce(): Promise<ShowcaseAuthSessionSnapshot | null> {
  const {
    data,
    error
  } = await getShowcaseSupabaseClient().auth.refreshSession()

  if (error) {
    throw new ShowcaseAuthSessionError(
      error.message || 'Failed to refresh auth session.',
      error.name || 'auth_refresh_session_failed',
      typeof error.status === 'number' ? error.status : null
    )
  }

  return toShowcaseAuthSessionSnapshot(data.session)
}

export async function refreshShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot | null> {
  if (showcaseAuthRefreshPromise) {
    return showcaseAuthRefreshPromise
  }

  showcaseAuthRefreshPromise = refreshShowcaseAuthSessionOnce().finally(() => {
    showcaseAuthRefreshPromise = null
  })

  return showcaseAuthRefreshPromise
}

export async function requireShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot> {
  const session = await getShowcaseAuthSession()

  if (!session) {
    throw new ShowcaseAuthSessionError(
      'Auth session is missing.',
      'missing_auth_session'
    )
  }

  return session
}

export async function getFreshShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot | null> {
  const session = await getShowcaseAuthSession()

  if (!session) {
    return null
  }

  if (!isShowcaseAuthSessionExpiringSoon(session)) {
    return session
  }

  return refreshShowcaseAuthSession()
}

export async function requireFreshShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot> {
  const session = await getFreshShowcaseAuthSession()

  if (!session) {
    throw new ShowcaseAuthSessionError(
      'Auth session is missing.',
      'missing_auth_session'
    )
  }

  return session
}

export async function getShowcaseAccessToken(): Promise<string | null> {
  const session = await getShowcaseAuthSession()
  return session?.accessToken || null
}

export async function requireShowcaseAccessToken(): Promise<string> {
  const accessToken = await getShowcaseAccessToken()

  if (!accessToken) {
    throw new ShowcaseAuthSessionError(
      'Auth access token is missing.',
      'missing_access_token'
    )
  }

  return accessToken
}

export async function getFreshShowcaseAccessToken(): Promise<string | null> {
  const session = await getFreshShowcaseAuthSession()
  return session?.accessToken || null
}

export async function requireFreshShowcaseAccessToken(): Promise<string> {
  const accessToken = await getFreshShowcaseAccessToken()

  if (!accessToken) {
    throw new ShowcaseAuthSessionError(
      'Auth access token is missing.',
      'missing_access_token'
    )
  }

  return accessToken
}

export async function getShowcaseAuthUser(): Promise<ShowcaseAuthUserSnapshot | null> {
  const {
    data,
    error
  } = await getShowcaseSupabaseClient().auth.getUser()

  if (error) {
    throw new ShowcaseAuthSessionError(
      error.message || 'Failed to read auth user.',
      error.name || 'auth_get_user_failed',
      typeof error.status === 'number' ? error.status : null
    )
  }

  return toShowcaseAuthUserSnapshot(data.user)
}

export async function restoreShowcaseAuthSession(): Promise<ShowcaseAuthSessionSnapshot | null> {
  return getFreshShowcaseAuthSession()
}

export function onShowcaseAuthStateChange(
  handler: ShowcaseAuthStateChangeHandler
): ShowcaseAuthUnsubscribe {
  const {
    data
  } = getShowcaseSupabaseClient().auth.onAuthStateChange((event, session) => {
    handler(event, toShowcaseAuthSessionSnapshot(session))
  })

  return {
    unsubscribe: () => {
      data.subscription.unsubscribe()
    }
  }
}

export function isShowcaseAuthSessionError(value: unknown): value is ShowcaseAuthSessionError {
  return value instanceof ShowcaseAuthSessionError
}

export function isMissingShowcaseAuthSessionError(value: unknown): boolean {
  if (!isShowcaseAuthSessionError(value)) {
    return false
  }

  return (
    value.code === 'missing_auth_session' ||
    value.code === 'missing_access_token' ||
    value.code === 'missing_session_after_sign_in'
  )
}

// Recovery uses an isolated, non-persistent client. A recovery link never grants
// access to the merchant dashboard or replaces the normal merchant session.
let recoveryClient: SupabaseClient | null = null
let recoveryOpening: Promise<'none' | 'ready' | 'invalid'> | null = null
function getRecoveryClient(): SupabaseClient {
  if (!recoveryClient) {
    const { supabaseUrl, supabaseAnonKey } = requireShowcaseAuthConfig()
    recoveryClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
        storageKey: 'ndjc_showcase_merchant_recovery' }
    })
  }
  return recoveryClient
}

export async function requestShowcasePasswordRecovery(email: string, redirectTo: string): Promise<void> {
  const { error } = await getRecoveryClient().auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}

export function isShowcasePasswordRecoveryPending(): boolean {
  return Boolean(recoveryOpening || (typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('merchant_recovery') === '1' ||
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery')))
}

export function openShowcasePasswordRecovery(): Promise<'none' | 'ready' | 'invalid'> {
  if (recoveryOpening) return recoveryOpening
  if (!isShowcasePasswordRecoveryPending()) return Promise.resolve('none')
  recoveryOpening = openShowcasePasswordRecoveryOnce()
  return recoveryOpening
}

async function openShowcasePasswordRecoveryOnce(): Promise<'none' | 'ready' | 'invalid'> {
  if (typeof window === 'undefined') return 'none'
  const params = new URLSearchParams(window.location.hash.slice(1))
  const url = new URL(window.location.href)
  const marked = url.searchParams.get('merchant_recovery') === '1'
  if (params.get('type') !== 'recovery' && !marked) return 'none'
  url.searchParams.delete('merchant_recovery')
  const access_token = params.get('access_token')
  const refresh_token = params.get('refresh_token')
  window.history.replaceState(window.history.state, '', url.pathname + url.search)
  if (!access_token || !refresh_token) return 'invalid'
  try {
    const { data, error } = await getRecoveryClient().auth.setSession({ access_token, refresh_token })
    return !error && data.session ? 'ready' : 'invalid'
  } catch { return 'invalid' }
}

export async function completeShowcasePasswordRecovery(password: string): Promise<void> {
  const client = getRecoveryClient()
  const { data, error: sessionError } = await client.auth.getSession()
  if (sessionError || !data.session) throw new Error('Recovery session expired.')
  const { error } = await client.auth.updateUser({ password })
  if (error) throw error
  try { await client.auth.signOut({ scope: 'local' }) } catch { /* Password was updated. */ }
  recoveryClient = null
  recoveryOpening = null
}

export async function closeShowcasePasswordRecovery(): Promise<void> {
  if (recoveryClient) {
    try { await recoveryClient.auth.signOut({ scope: 'local' }) } catch { /* Clear memory regardless. */ }
  }
  recoveryClient = null
  recoveryOpening = null
}
