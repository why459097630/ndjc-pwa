import {
  refreshShowcaseAuthSession,
  requireFreshShowcaseAccessToken
} from '../../showcaseAuthSessionManager'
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