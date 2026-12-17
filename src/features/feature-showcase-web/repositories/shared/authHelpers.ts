import {
  refreshShowcaseAuthSession,
  requireFreshShowcaseAccessToken
} from '../../auth/showcaseAuthSessionManager'
import type { ShowcaseRepositoryHttpResult } from '../showcaseRepositoryCommon'

type MerchantRequestAuth = {
  requireFreshAccessToken: () => Promise<string>
  refreshSession: () => Promise<{ accessToken: string } | null>
}

const merchantRequestAuth: MerchantRequestAuth = {
  requireFreshAccessToken: requireFreshShowcaseAccessToken,
  refreshSession: refreshShowcaseAuthSession
}

export function isMerchantAuthExpiredResponse(code: number | null | undefined, body: string | null | undefined): boolean {
  const c = code || 0
  const text = String(body || '').trim().toLowerCase()

  const tokenExpired = (
    text.includes('jwt expired') ||
    text.includes('"exp" claim timestamp check failed') ||
    text.includes('exp claim timestamp check failed') ||
    text.includes('access token expired') ||
    text.includes('token expired') ||
    text.includes('invalid jwt') ||
    (text.includes('jwt') && text.includes('expired'))
  )

  if (tokenExpired) {
    return true
  }

  if (c !== 401) {
    return false
  }

  return (
    text.includes('unauthorized') ||
    text.includes('not authenticated') ||
    text.includes('authentication') ||
    text.includes('bearer') ||
    text.includes('jwt') ||
    text.includes('access token') ||
    text.includes('auth token') ||
    text.includes('session')
  )
}

export async function requestWithMerchantAuth(
  send: (authorization: string) => Promise<ShowcaseRepositoryHttpResult>,
  auth: MerchantRequestAuth = merchantRequestAuth
): Promise<ShowcaseRepositoryHttpResult> {
  let accessToken: string

  try {
    accessToken = await auth.requireFreshAccessToken()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Merchant session missing'
    return { code: 0, body: message, headers: new Headers() }
  }

  const first = await send(`Bearer ${accessToken}`)

  if (!isMerchantAuthExpiredResponse(first.code, first.body)) {
    return first
  }

  let retryAccessToken = ''

  try {
    const refreshed = await auth.refreshSession()
    retryAccessToken = refreshed?.accessToken || ''
  } catch {
    return first
  }

  if (!retryAccessToken || retryAccessToken === accessToken) {
    return first
  }

  return send(`Bearer ${retryAccessToken}`)
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = String(token || '').split('.')
  if (parts.length < 2) return null

  const payload = parts[1]
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(parts[1].length / 4) * 4, '=')

  try {
    if (typeof window === 'undefined') {
      return null
    }

    const decoded = window.atob(payload)
    const parsed = JSON.parse(decoded)
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

export function tokenExpiresAt(token: string): number {
  const payload = decodeJwtPayload(token)
  const raw = payload?.exp
  const exp = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : null
  if (exp == null || !Number.isFinite(exp)) return Math.floor(Date.now() / 1000) + 60 * 60

  return Math.trunc(exp)
}