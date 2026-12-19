import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { Session } from '@supabase/supabase-js'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import { createShowcaseCloudRepository, type MerchantAuthSession } from '../../../src/features/feature-showcase-web/showcaseCloudRepository'

process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

const merchant: MerchantAuthSession = {
  accessToken: 'test-token',
  refreshToken: null,
  authUserId: 'user-1',
  loginName: 'merchant@example.com',
  expiresAt: 2000000000
}

function mockSession(t: TestContext) {
  const session: Session = {
    access_token: 'test-token',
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
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
}

function mockRequests(t: TestContext) {
  const requests: { url: URL; headers: Headers; method: string | undefined; body: string | null }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, headers: new Headers(init?.headers), method: init?.method, body: init?.body ? String(init.body) : null })
    if (init?.method === 'GET') {
      return Response.json([{ store_id: 'store-1', app_name: 'Test Shop', notification_icon_url: 'https://example.invalid/icon.png' }])
    }
    return new Response('accepted', { status: 200 })
  })
  return requests
}

test('push registration validates inputs and routes public and merchant devices through their existing endpoints', async t => {
  mockSession(t)
  const requests = mockRequests(t)
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  const base = { storeId: 'store-1', token: ' token ', deviceInstallId: ' device-1 ' }
  assert.equal(await repository.upsertPushDevice({ ...base, audience: 'chat_client', clientId: 'client-1' }), false)
  assert.equal(await repository.upsertPushDevice({ ...base, audience: 'appointment_client' }), false)
  assert.equal(requests.length, 0)
  assert.equal(await repository.upsertPushDevice({ ...base, audience: 'chat_client', clientId: 'client-1', conversationId: 'conversation-1', appOrigin: 'https://localhost' }), true)
  assert.match(requests[0].url.pathname, /\/functions\/v1\//)
  const publicBody = JSON.parse(requests[0].body || '{}')
  assert.equal(publicBody.action, 'register_push_device')
  assert.equal(publicBody.token, 'token')
  assert.equal(publicBody.device_install_id, 'device-1')
  assert.equal(publicBody.app_environment, 'development')
  assert.equal(repository.lastUpsertCode, 200)
  assert.equal(repository.lastUpsertBody, 'accepted')
  assert.equal(await repository.upsertPushDevice({ ...base, audience: 'chat_merchant', merchantId: 'user-1' }), true)
  assert.match(requests[1].url.pathname, /\/rest\/v1\//)
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-token')
  assert.equal(requests[1].url.searchParams.get('on_conflict'), 'store_id,device_install_id,audience,conversation_scope')
  assert.equal(JSON.parse(requests[1].body || '{}').conversation_id, '__merchant__')
})

test('push unregister keeps audience validation and merchant authentication @PWA-05', async t => {
  mockSession(t)
  const requests = mockRequests(t)
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.unregisterPushDevice({ storeId: 'store-1', audience: 'unknown', token: 'token' }), false)
  assert.equal(requests.length, 0)
  assert.equal(await repository.unregisterPushDevice({ storeId: 'store-1', audience: 'announcement_subscriber', token: 'token' }), true)
  assert.equal(JSON.parse(requests[0].body || '{}').action, 'unregister_push_device')
  assert.equal(await repository.unregisterPushDevice({ storeId: 'store-1', audience: 'appointment_merchant', deviceInstallId: 'device-1' }), true)
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-token')
  assert.equal(repository.lastUpsertCode, 200)
})

test('chat, appointment and announcement dispatch keep payloads and shared diagnostics', async t => {
  mockSession(t)
  const requests = mockRequests(t)
  t.mock.method(console, 'log', () => {})
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.dispatchChatPush({
    storeId: 'store-1', conversationId: 'conversation-1', messageId: 'message-1', title: 'Chat', body: 'Hello',
    senderRole: 'merchant', targetClientId: 'client-1'
  }), true)
  const chat = JSON.parse(requests[requests.length - 1].body || '{}')
  assert.equal(chat.type, 'chat_message')
  assert.equal(chat.message_id, 'message-1')
  assert.equal(chat.target_audience, 'chat_client')
  assert.equal(chat.data.conversation_id, 'conversation-1')
  assert.equal(chat.notification_app_name, 'Test Shop')
  assert.equal(chat.notification_icon, 'https://example.invalid/icon.png')
  assert.equal(requests[requests.length - 1].headers.get('authorization'), 'Bearer test-token')
  assert.equal(await repository.dispatchAppointmentPush({
    storeId: 'store-1', appointmentId: 'booking-1', title: 'Booking', body: 'New booking',
    actor: 'public', scopeClientId: 'client-1', appointmentStatus: 'pending'
  }), true)
  const booking = JSON.parse(requests[requests.length - 1].body || '{}')
  assert.equal(booking.push_type, 'appointment_created')
  assert.equal(booking.target_audience, 'appointment_merchant')
  assert.equal(booking.data.appointment_status, 'pending')
  assert.equal(await repository.dispatchAnnouncementPush({ storeId: 'store-1', announcementId: 'announcement-1', bodyPreview: '' }), true)
  const announcement = JSON.parse(requests[requests.length - 1].body || '{}')
  assert.equal(announcement.body, 'Tap to view the latest update')
  assert.equal(announcement.data.announcement_id, 'announcement-1')
  assert.equal(repository.lastAnnouncementPushCode, 200)
  assert.equal(repository.lastAnnouncementPushBody, 'accepted')
})

test('failed push dispatch exposes the existing response diagnostics', async t => {
  mockSession(t)
  t.mock.method(console, 'log', () => {})
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'GET') return Response.json([])
    return new Response('push rejected', { status: 403 })
  })
  const repository = createRepository()
  repository.setMerchantSession(merchant)
  assert.equal(await repository.dispatchAnnouncementPush({ storeId: 'store-1', announcementId: 'a', bodyPreview: 'News' }), false)
  assert.equal(repository.lastAnnouncementPushCode, 403)
  assert.equal(repository.lastAnnouncementPushBody, 'push rejected')
})