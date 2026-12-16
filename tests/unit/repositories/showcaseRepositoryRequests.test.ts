import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository,
  type ShowcaseRepositoryHttpResult
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'
import {
  isMerchantAuthExpiredResponse,
  requestWithMerchantAuth
} from '../../../src/features/feature-showcase-web/repositories/shared/authHelpers'

function response(code: number, body: string | null): ShowcaseRepositoryHttpResult {
  return { code, body, headers: new Headers({ 'x-test': 'response' }) }
}

test('merchant expiry detection retains the existing response rules', () => {
  assert.equal(isMerchantAuthExpiredResponse(400, 'JWT expired'), true)
  assert.equal(isMerchantAuthExpiredResponse(403, 'invalid JWT'), true)
  assert.equal(isMerchantAuthExpiredResponse(401, 'Unauthorized'), true)
  assert.equal(isMerchantAuthExpiredResponse(401, 'permission denied'), false)
  assert.equal(isMerchantAuthExpiredResponse(403, 'unauthorized'), false)
  assert.equal(isMerchantAuthExpiredResponse(null, null), false)
})

test('successful authenticated requests preserve the response without refreshing', async () => {
  const first = response(200, 'ok')
  let refreshes = 0
  const sent: string[] = []
  const result = await requestWithMerchantAuth(async authorization => {
    sent.push(authorization)
    return first
  }, {
    requireFreshAccessToken: async () => 'old',
    refreshSession: async () => { refreshes++; return { accessToken: 'new' } }
  })

  assert.equal(result, first)
  assert.deepEqual(sent, ['Bearer old'])
  assert.equal(refreshes, 0)
})

test('expired authenticated requests retry once with the refreshed token', async () => {
  const first = response(401, 'JWT expired')
  const second = response(401, 'JWT expired again')
  const sent: string[] = []
  let refreshes = 0
  const result = await requestWithMerchantAuth(async authorization => {
    sent.push(authorization)
    return sent.length === 1 ? first : second
  }, {
    requireFreshAccessToken: async () => 'old',
    refreshSession: async () => { refreshes++; return { accessToken: 'new' } }
  })

  assert.equal(result, second)
  assert.deepEqual(sent, ['Bearer old', 'Bearer new'])
  assert.equal(refreshes, 1)
})

test('refresh failure or an unchanged token preserves the first response', async () => {
  const first = response(401, 'JWT expired')

  for (const refreshSession of [
    async () => null,
    async () => ({ accessToken: 'old' }),
    async (): Promise<null> => { throw new Error('refresh failed') }
  ]) {
    let sends = 0
    const result = await requestWithMerchantAuth(async () => {
      sends++
      return first
    }, {
      requireFreshAccessToken: async () => 'old',
      refreshSession
    })
    assert.equal(result, first)
    assert.equal(sends, 1)
  }
})

test('missing merchant session returns code zero without sending a request', async () => {
  let sends = 0
  const result = await requestWithMerchantAuth(async () => {
    sends++
    return response(200, 'unexpected')
  }, {
    requireFreshAccessToken: async () => { throw new Error('session unavailable') },
    refreshSession: async () => null
  })

  assert.equal(result.code, 0)
  assert.equal(result.body, 'session unavailable')
  assert.equal(sends, 0)
})

test('repository facade preserves scoped read requests and network failure reporting', async t => {
  const requests: { url: string; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers), method: init?.method })
    return new Response('[]', { status: 200 })
  })

  const repository = createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
  assert.ok(showcaseCloudRepository)
  assert.deepEqual(await repository.fetchCategories('store-1'), [])
  assert.equal(requests.length, 1)
  assert.match(requests[0].url, /^https:\/\/example\.invalid\/rest\/v1\/categories\?/)
  assert.equal(requests[0].method, 'GET')
  assert.equal(requests[0].headers.get('apikey'), 'test-anon-key')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-anon-key')
  assert.equal(requests[0].headers.get('x-ndjc-store-id'), 'store-1')

  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network unavailable') })
  assert.deepEqual(await repository.fetchCategories('store-1'), [])
  assert.equal(repository.lastReadFailureLabel, 'request')
  assert.equal(repository.lastReadFailureMessage, 'network unavailable')
  assert.match(repository.lastReadFailureUrl || '', /\/rest\/v1\/categories\?/)
})