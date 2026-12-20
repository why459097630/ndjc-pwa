import type { MerchantAuthSession, MerchantStoreMembership, ShowcaseRepositoryHttpResult, ShowcaseRepositoryRequestOptions } from '../showcaseRepositoryCommon'
import { refreshShowcaseAuthSession, requireFreshShowcaseAccessToken, signInShowcaseAuthWithPassword, signOutShowcaseAuth } from '../showcaseRepositoryCommon'
import { isMissingShowcaseAuthSessionError, isShowcaseAuthSessionError, requireFreshShowcaseAuthSession, verifyShowcaseCurrentPassword, type ShowcasePasswordVerification } from '../../auth/showcaseAuthSessionManager'
import { jsonNullableString, jsonString } from '../shared/responseParser'
import { tokenExpiresAt } from '../shared/authHelpers'
import { isMerchantAuthExpiredResponse } from '../shared/authHelpers'

type AccountRepositoryContext = {
  getSession: () => MerchantAuthSession | null
  setSession: (session: MerchantAuthSession | null) => void
  setAuthCode: (code: number | null) => void
  setAuthBody: (body: string | null) => void
  setBindingCode: (code: number | null) => void
  setBindingBody: (body: string | null) => void
  requireStoreId: (storeId: string | null | undefined) => string
  encodeEq: (value: string) => string
  authUrl: (path: string) => string
  merchantStoreMembershipsTable: () => string
  buildSelectUrl: (table: string, query: string) => string
  executeOnce: <T>(label: string, block: () => Promise<T>, fallback: T) => Promise<T>
  parseObjectArray: (body: string | null) => Record<string, unknown>[]
  parseFirstObject: (body: string | null) => Record<string, unknown> | null
  httpAuthGet: (url: string, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  request: (url: string, options?: ShowcaseRepositoryRequestOptions) => Promise<ShowcaseRepositoryHttpResult>
}

export class AccountRepository {
  constructor(private readonly context: AccountRepositoryContext) {}

  async signInMerchant(input: {
    loginName: string
    password: string
  }): Promise<MerchantAuthSession | null> {
    const loginName = String(input.loginName || '').trim()
    const password = String(input.password || '')

    if (!loginName || !password) return null

    try {
      const snapshot = await signInShowcaseAuthWithPassword({
        email: loginName,
        password
      })

      this.context.setAuthCode(200)
      this.context.setAuthBody(JSON.stringify({
        auth_user_id: snapshot.authUserId,
        email: snapshot.email,
        expires_at: snapshot.expiresAt
      }))

      const session: MerchantAuthSession = {
        accessToken: snapshot.accessToken,
        refreshToken: null,
        authUserId: snapshot.authUserId,
        loginName: snapshot.email || loginName,
        expiresAt: snapshot.expiresAt || tokenExpiresAt(snapshot.accessToken)
      }

      this.context.setSession(session)

      return session
    } catch (error) {
      const status = typeof (error as { status?: unknown })?.status === 'number'
        ? (error as { status: number }).status
        : 0
      const code = typeof (error as { code?: unknown })?.code === 'string'
        ? String((error as { code: string }).code)
        : ''
      const name = typeof (error as { name?: unknown })?.name === 'string'
        ? String((error as { name: string }).name)
        : ''
      const message = error instanceof Error ? error.message : 'Invalid account or password.'

      this.context.setAuthCode(status)
      this.context.setAuthBody(JSON.stringify({
        error: message,
        code: code || name || 'auth_sign_in_failed',
        status
      }))
      this.context.setSession(null)

      return null
    }
  }

  async signOutMerchant(): Promise<void> {
    this.context.setSession(null)

    try {
      await signOutShowcaseAuth()
    } catch {
      return
    }
  }

  async fetchMerchantStoreMemberships(authUserIdInput?: string | null): Promise<MerchantStoreMembership[]> {
    const authUserId = String(authUserIdInput || this.context.getSession()?.authUserId || '').trim()
    if (!authUserId) return []

    const query = [
      'select=*',
      `auth_user_id=${this.context.encodeEq(authUserId)}`
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.merchantStoreMembershipsTable(), query)

    return this.context.executeOnce('fetchMerchantStoreMemberships', async () => {
      const [code, body] = await this.context.httpAuthGet(url)
      if (code < 200 || code > 299) return []

      return this.context.parseObjectArray(body).map(row => ({
        storeId: jsonString(row, 'store_id'),
        authUserId: jsonString(row, 'auth_user_id'),
        loginName: jsonNullableString(row, 'login_name')
      }))
    }, [])
  }

  async fetchMerchantBindingForCurrentStore(storeIdInput: string): Promise<MerchantStoreMembership | null> {
  const storeId = this.context.requireStoreId(storeIdInput)

  const query = [
    'select=store_id,auth_user_id,login_name',
    `store_id=${this.context.encodeEq(storeId)}`,
    'limit=1'
  ].join('&')

  const url = this.context.buildSelectUrl(this.context.merchantStoreMembershipsTable(), query)

  return this.context.executeOnce('fetchMerchantBindingForCurrentStore', async () => {
    const [code, body] = await this.context.httpAuthGet(url, storeId)
    if (code < 200 || code > 299) return null

    const row = this.context.parseFirstObject(body)
    if (!row) return null

    return {
      storeId: jsonString(row, 'store_id'),
      authUserId: jsonString(row, 'auth_user_id'),
      loginName: jsonNullableString(row, 'login_name')
    }
  }, null)
}

  async fetchMerchantBindingForStoreAndAuthUser(
    storeIdInput: string,
    authUserIdInput: string
  ): Promise<MerchantStoreMembership | null> {
    const storeId = String(storeIdInput || '').trim()
    const authUserId = String(authUserIdInput || '').trim()

    this.context.setBindingCode(null)
    this.context.setBindingBody(null)

    if (!storeId || !authUserId) {
      this.context.setBindingCode(0)
      this.context.setBindingBody(JSON.stringify({
        error: 'Missing store id or auth user id.'
      }))
      return null
    }

    const query = [
      'select=store_id,auth_user_id,login_name',
      `store_id=${this.context.encodeEq(storeId)}`,
      `auth_user_id=${this.context.encodeEq(authUserId)}`,
      'limit=1'
    ].join('&')

    const url = this.context.buildSelectUrl(this.context.merchantStoreMembershipsTable(), query)

    return this.context.executeOnce('fetchMerchantBindingForStoreAndAuthUser', async () => {
      const [code, body] = await this.context.httpAuthGet(url, storeId)

      this.context.setBindingCode(code)
      this.context.setBindingBody(body)

      if (code < 200 || code > 299) return null

      const row = this.context.parseFirstObject(body)
      if (!row) {
        this.context.setBindingCode(404)
        this.context.setBindingBody(JSON.stringify({
          error: 'Merchant account is not bound to current store.'
        }))
        return null
      }

      return {
        storeId: jsonString(row, 'store_id'),
        authUserId: jsonString(row, 'auth_user_id'),
        loginName: jsonNullableString(row, 'login_name')
      }
    }, null)
  }

  async verifyMerchantCurrentPassword(input: {
    email: string
    password: string
    authUserId: string
  }): Promise<ShowcasePasswordVerification> {
    return verifyShowcaseCurrentPassword(input)
  }

  async updateMerchantPassword(input: {
    newPassword: string
    currentPassword: string
    authUserId: string
  }): Promise<'updated' | 'session_expired' | 'unconfirmed' | 'failed'> {
    const newPassword = String(input.newPassword || '')
    if (!newPassword || !input.currentPassword || !input.authUserId) return 'failed'

    let accessToken: string

    try {
      const session = await requireFreshShowcaseAuthSession()
      if (session.authUserId.toLowerCase() !== input.authUserId.toLowerCase()) return 'session_expired'
      accessToken = session.accessToken
    } catch (error) {
      return isMissingShowcaseAuthSessionError(error) ||
        (isShowcaseAuthSessionError(error) && [400, 401, 403].includes(error.status || 0))
        ? 'session_expired' : 'failed'
    }

    const first = await this.context.request(this.context.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${accessToken}`,
      body: {
        password: newPassword,
        current_password: input.currentPassword
      }
    })

    this.context.setAuthCode(first.code)
    this.context.setAuthBody(first.body)

    if (first.code >= 200 && first.code <= 299) {
      return 'updated'
    }

    if (first.code === 0 || first.code >= 500) return 'unconfirmed'

    if (!isMerchantAuthExpiredResponse(first.code, first.body)) {
      return 'failed'
    }

    let retryAccessToken = ''

    try {
      const refreshed = await refreshShowcaseAuthSession()
      if (refreshed?.authUserId.toLowerCase() !== input.authUserId.toLowerCase()) return 'session_expired'
      retryAccessToken = refreshed.accessToken
    } catch (error) {
      return isMissingShowcaseAuthSessionError(error) ||
        (isShowcaseAuthSessionError(error) && [400, 401, 403].includes(error.status || 0))
        ? 'session_expired' : 'failed'
    }

    if (!retryAccessToken || retryAccessToken === accessToken) {
      return 'session_expired'
    }

    const second = await this.context.request(this.context.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${retryAccessToken}`,
      body: {
        password: newPassword,
        current_password: input.currentPassword
      }
    })

    this.context.setAuthCode(second.code)
    this.context.setAuthBody(second.body)

    return second.code >= 200 && second.code <= 299 ? 'updated'
      : second.code === 0 || second.code >= 500 ? 'unconfirmed'
        : isMerchantAuthExpiredResponse(second.code, second.body) ? 'session_expired' : 'failed'
  }

  async updateMerchantLoginName(input: {
    newLoginName: string
  }): Promise<boolean> {
    const newLoginName = String(input.newLoginName || '').trim()
    if (!newLoginName) return false

    let accessToken: string

    try {
      accessToken = await requireFreshShowcaseAccessToken()
    } catch {
      return false
    }

    const first = await this.context.request(this.context.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${accessToken}`,
      body: {
        email: newLoginName
      }
    })

    this.context.setAuthCode(first.code)
    this.context.setAuthBody(first.body)

    const session = first.code >= 200 && first.code <= 299 ? this.context.getSession() : null
    if (session) {
      this.context.setSession({
        ...session,
        loginName: newLoginName
      })
      return true
    }

    if (!isMerchantAuthExpiredResponse(first.code, first.body)) {
      return false
    }

    let retryAccessToken = ''

    try {
      const refreshed = await refreshShowcaseAuthSession()
      retryAccessToken = refreshed?.accessToken || ''
    } catch {
      return false
    }

    if (!retryAccessToken || retryAccessToken === accessToken) {
      return false
    }

    const second = await this.context.request(this.context.authUrl('/user'), {
      method: 'PUT',
      authorization: `Bearer ${retryAccessToken}`,
      body: {
        email: newLoginName
      }
    })

    this.context.setAuthCode(second.code)
    this.context.setAuthBody(second.body)

    const refreshedSession = second.code >= 200 && second.code <= 299 ? this.context.getSession() : null
    if (refreshedSession) {
      this.context.setSession({
        ...refreshedSession,
        loginName: newLoginName
      })
      return true
    }

    return false
  }
}
