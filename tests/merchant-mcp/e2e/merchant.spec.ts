import { test, expect } from '@playwright/test'
import { createHash, randomBytes } from 'node:crypto'
test.beforeEach(async ({ request }) => { await request.post('http://127.0.0.1:3211/reset') })
test('merchant consent, PKCE exchange, tools and confirmed booking change', async ({ page, request }) => {
  const base = 'http://127.0.0.1:3200'
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const reg = await request.post('/api/mcp/oauth/register', { data: {
    client_name: 'Test AI', redirect_uris: ['https://client.example/callback'], token_endpoint_auth_method: 'none' } })
  expect(reg.status()).toBe(201)
  const client = await reg.json()
  const q = new URLSearchParams({ client_id: client.client_id, redirect_uri: 'https://client.example/callback',
    response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: 'state-test',
    resource: base + '/api/mcp', scope: 'merchant' })
  await page.route('https://client.example/callback**', route => route.fulfill({ status: 200, body: 'Connected' }))
  await page.goto('/mcp/authorize?' + q)
  await expect(page.getByText('Test AI')).toBeVisible()
  await page.getByLabel('Email').fill('merchant@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Allow access' }).click()
  await page.waitForURL('https://client.example/callback**')
  const callback = new URL(page.url())
  expect(callback.searchParams.get('state')).toBe('state-test')
  const form = { grant_type: 'authorization_code', client_id: client.client_id,
    code: callback.searchParams.get('code')!, redirect_uri: 'https://client.example/callback', code_verifier: verifier,
    resource: base + '/api/mcp' }
  const exchange = await request.post('/api/mcp/oauth/token', { form })
  expect(exchange.ok()).toBeTruthy()
  const token = await exchange.json()
  expect((await request.post('/api/mcp/oauth/token', { form })).status()).toBe(400)
  const headers = { Authorization: 'Bearer ' + token.access_token, Accept: 'application/json, text/event-stream' }
  const call = async (method: string, params: unknown, id: number) => request.post('/api/mcp', {
    headers, data: { jsonrpc: '2.0', id, method, params } })
  const init = await call('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } }, 1)
  expect(init.ok()).toBeTruthy()
  const list = await (await call('tools/list', {}, 2)).json()
  expect(list.result.tools.some((t: { name: string }) => t.name === 'prepare_booking_update')).toBeTruthy()
  const tool = async (name: string, args: unknown, id: number) => {
    const r = await call('tools/call', { name, arguments: args }, id)
    const payload = await r.json()
    return { error: payload.result.isError, value: JSON.parse(payload.result.content[0].text) }
  }
  const denied = await tool('read_records', { storeId: 'store_000002', kind: 'bookings' }, 3)
  expect(denied.error).toBeTruthy()
  const read = await tool('read_records', { storeId: 'store_000001', kind: 'bookings' }, 4)
  expect(read.value[0].status).toBe('pending')
  const draft = await tool('prepare_booking_update', { storeId: 'store_000001', arguments: {
    id: read.value[0].id, expectedUpdatedAt: read.value[0].updated_at, employeeId: null, status: 'confirmed' } }, 5)
  const before = await tool('read_records', { storeId: 'store_000001', kind: 'bookings' }, 6)
  expect(before.value[0].status).toBe('pending')
  const confirmed = await tool('confirm_change', { actionId: draft.value.action_id }, 7)
  expect(confirmed.error, JSON.stringify(confirmed)).toBeFalsy()
  const after = await tool('read_records', { storeId: 'store_000001', kind: 'bookings' }, 8)
  expect(after.value[0].status).toBe('confirmed')
  expect((await tool('confirm_change', { actionId: draft.value.action_id }, 9)).error).toBeTruthy()
  let requestId = 20
  const change = async (name: string, args: unknown) => {
    const prepared = await tool('prepare_' + name, { storeId: 'store_000001', arguments: args }, requestId++)
    expect(prepared.error, JSON.stringify(prepared)).toBeFalsy()
    const applied = await tool('confirm_change', { actionId: prepared.value.action_id }, requestId++)
    expect(applied.error, JSON.stringify(applied)).toBeFalsy()
    return applied.value.result
  }
  await change('category_change', { action: 'create', id: null, expectedName: null, name: 'Hair' })
  const categories = await tool('read_records', { storeId: 'store_000001', kind: 'categories' }, requestId++)
  expect(categories.value[0].name).toBe('Hair')
  await change('employee_save', { employee: { name: 'Alex', active: true, serviceIds: null,
    weeklySchedule: [{ weekday: 1, start: '09:00', end: '17:00' }], dateExceptions: [] } })
  const employees = await tool('read_records', { storeId: 'store_000001', kind: 'employees' }, requestId++)
  expect(employees.value[0].name).toBe('Alex')
  await change('chat_send', { conversationId: 'cloud:store_000001:guest-123', body: 'Your booking is confirmed.' })
  const messages = await tool('read_records', { storeId: 'store_000001', kind: 'messages',
    conversationId: 'cloud:store_000001:guest-123' }, requestId++)
  expect(messages.value[0].body).toBe('Your booking is confirmed.')
  await change('announcement_draft', { expectedRevision: null,
    coverUrl: 'http://127.0.0.1:3211/storage/v1/object/public/announcement-images/store_000001/cover.webp', body: 'New hours' })
  const announcements = await tool('read_records', { storeId: 'store_000001', kind: 'announcements' }, requestId++)
  expect(announcements.value[0].body).toBe('New hours')
  await change('store_profile_save', { expectedUpdatedAt: null, changes: { title: 'Test shop' } })
  const profile = await tool('read_records', { storeId: 'store_000001', kind: 'profile' }, requestId++)
  expect(profile.value[0].title).toBe('Test shop')
  const revoke = await request.post('/api/mcp/oauth/revoke', { form: { client_id: client.client_id, token: token.refresh_token } })
  expect(revoke.ok()).toBeTruthy()
  expect((await call('tools/list', {}, 10)).status()).toBe(401)
})
test('unauthorized requests advertise protected resource metadata', async ({ request }) => {
  const r = await request.post('/api/mcp', { data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } })
  expect(r.status()).toBe(401)
  expect(r.headers()['www-authenticate']).toContain('resource_metadata=')
})
