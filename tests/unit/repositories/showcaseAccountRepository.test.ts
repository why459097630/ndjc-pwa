import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { Session } from '@supabase/supabase-js'
import { validateShowcasePasswordChange } from '../../../src/contracts/showcasePasswordRules'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository,
  type MerchantAuthSession
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'

process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

function authSession(accessToken = 'test-token'): Session {
  return {
    access_token: accessToken,
    refresh_token: 'test-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'user-1',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'merchant@example.com',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z'
    }
  }
}

function mockSession(t: TestContext) {
  const session = authSession()
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
}

const merchant: MerchantAuthSession = {
  accessToken: 'test-token',
  refreshToken: null,
  authUserId: 'user-1',
  loginName: 'merchant@example.com',
  expiresAt: 2000000000
}

test('merchant sign-in and sign-out keep the facade session and auth diagnostics', async t => {
  const session = authSession()
  const auth = getShowcaseSupabaseClient().auth
  t.mock.method(auth, 'signInWithPassword', async () => ({ data: { session, user: session.user }, error: null }))
  t.mock.method(auth, 'signOut', async () => ({ error: null }))
  const repository = createRepository()
  assert.ok(showcaseCloudRepository)
  const result = await repository.signInMerchant({ loginName: ' merchant@example.com ', password: ' secret ' })
  assert.equal(result?.authUserId, 'user-1')
  assert.equal(repository.currentMerchantSession, result)
  assert.equal(repository.lastMerchantAuthCode, 200)
  assert.match(repository.lastMerchantAuthBody || '', /user-1/)
  await repository.signOutMerchant()
  assert.equal(repository.currentMerchantSession, null)
})

test('failed sign-in and sign-out preserve the existing failure behavior', async t => {
  const auth = getShowcaseSupabaseClient().auth
  t.mock.method(auth, 'signInWithPassword', async () => { throw new Error('invalid credentials') })
  t.mock.method(auth, 'signOut', async () => { throw new Error('sign-out failed') })
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.signInMerchant({ loginName: 'merchant', password: 'bad' }), null)
  assert.equal(repository.currentMerchantSession, null)
  assert.equal(repository.lastMerchantAuthCode, 0)
  assert.match(repository.lastMerchantAuthBody || '', /invalid credentials/)
  repository.setMerchantSession(merchant)
  await repository.signOutMerchant()
  assert.equal(repository.currentMerchantSession, null)
})

test('merchant binding checks retain scope, validation and shared diagnostics', async t => {
  mockSession(t)
  const requests: { url: URL; headers: Headers }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: new URL(String(input)), headers: new Headers(init?.headers) })
    return Response.json(requests.length === 1 ? [] : [{ store_id: 'store-1', auth_user_id: 'user-1', login_name: 'merchant' }])
  })
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.fetchMerchantBindingForStoreAndAuthUser('', 'user-1'), null)
  assert.equal(repository.lastMerchantBindingCode, 0)
  assert.equal(requests.length, 0)
  assert.equal(await repository.fetchMerchantBindingForStoreAndAuthUser('store-1', 'user-1'), null)
  assert.equal(repository.lastMerchantBindingCode, 404)
  const binding = await repository.fetchMerchantBindingForStoreAndAuthUser('store-1', 'user-1')
  assert.deepEqual(binding, { storeId: 'store-1', authUserId: 'user-1', loginName: 'merchant' })
  assert.equal(repository.lastMerchantBindingCode, 200)
  assert.equal(requests[0].url.searchParams.get('store_id'), 'eq.store-1')
  assert.equal(requests[0].url.searchParams.get('auth_user_id'), 'eq.user-1')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
})

test('account changes preserve token refresh, request payloads and facade session updates', async t => {
  mockSession(t)
  const refreshed = authSession('new-token')
  t.mock.method(getShowcaseSupabaseClient().auth, 'refreshSession', async () => ({
    data: { session: refreshed, user: refreshed.user }, error: null
  }))
  const requests: { url: string; headers: Headers; method: string | undefined; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers), method: init?.method, body: init?.body })
    if (requests.length === 1) return new Response('JWT expired', { status: 401 })
    return new Response('updated', { status: 200 })
  })
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.updateMerchantPassword({
    newPassword: ' new-password ', currentPassword: 'old-password', authUserId: 'user-1'
  }), 'updated')
  assert.equal(requests.length, 2)
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.equal(requests[1].headers.get('authorization'), 'Bearer new-token')
  assert.deepEqual(JSON.parse(String(requests[1].body)), {
    password: ' new-password ', current_password: 'old-password'
  })
  assert.equal(await repository.updateMerchantLoginName({ newLoginName: ' new@example.com ' }), true)
  assert.equal(repository.currentMerchantSession?.loginName, 'new@example.com')
  assert.equal(repository.lastMerchantAuthCode, 200)
  assert.equal(repository.lastMerchantAuthBody, 'updated')
  assert.equal(requests[2].method, 'PUT')
  assert.match(requests[2].url, /\/auth\/v1\/user$/)
  assert.deepEqual(JSON.parse(String(requests[2].body)), { email: 'new@example.com' })
})

test('password rules preserve exact input and enforce boundaries', () => {
  assert.equal(validateShowcasePasswordChange('old', '1234567', '1234567'), 'New password must be at least 8 characters.')
  assert.equal(validateShowcasePasswordChange('old', '12345678', '12345678'), null)
  assert.equal(validateShowcasePasswordChange('old', '        ', '        '), 'Please fill all fields.')
  assert.equal(validateShowcasePasswordChange('old', ' new-pass ', 'new-pass'), 'Passwords do not match.')
  assert.equal(validateShowcasePasswordChange('same-pass', 'same-pass', 'same-pass'), 'New password must differ from the current password.')
  assert.equal(validateShowcasePasswordChange('old', ' new-pass ', ' new-pass '), null)
})

test('password update refuses a different current session identity', async t => {
  mockSession(t)
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request') })
  const result = await createRepository().updateMerchantPassword({
    newPassword: 'new-password', currentPassword: 'old-password', authUserId: 'other-user'
  })
  assert.equal(result, 'session_expired')
  assert.equal(fetch.mock.callCount(), 0)
})

test('password update refuses a different identity after token refresh', async t => {
  mockSession(t)
  const other = authSession('other-token')
  other.user.id = 'other-user'
  t.mock.method(getShowcaseSupabaseClient().auth, 'refreshSession', async () => ({
    data: { session: other, user: other.user }, error: null
  }))
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('JWT expired', { status: 401 }))
  const result = await createRepository().updateMerchantPassword({
    newPassword: 'new-password', currentPassword: 'old-password', authUserId: 'user-1'
  })
  assert.equal(result, 'session_expired')
  assert.equal(fetch.mock.callCount(), 1)
})

test('password update treats a server failure as an unconfirmed outcome', async t => {
  mockSession(t)
  t.mock.method(globalThis, 'fetch', async () => new Response('Unavailable', { status: 503 }))
  const result = await createRepository().updateMerchantPassword({
    newPassword: 'new-password', currentPassword: 'old-password', authUserId: 'user-1'
  })
  assert.equal(result, 'unconfirmed')
})
