import * as guestIdentity from '../../../src/features/feature-showcase-web/auth/showcaseGuestIdentity'
import assert from 'node:assert/strict'
import { beforeEach, test, type TestContext } from 'node:test'
import type { Session } from '@supabase/supabase-js'
import { getShowcaseSupabaseClient } from '../../../src/features/feature-showcase-web/auth/showcaseAuthSessionManager'
import {
  createShowcaseCloudRepository,
  showcaseCloudRepository,
  type CloudAppointmentSettings
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'

process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_URL = 'https://example.invalid'
process.env.NEXT_PUBLIC_APP_CLOUD_SUPABASE_ANON_KEY = 'test-anon-key'

beforeEach(t => {
  if ('mock' in t) t.mock.method(guestIdentity, 'getShowcaseScopedAuthorization', async (clientId: string) => 'Bearer test-guest-' + clientId)
})

function createRepository() {
  return createShowcaseCloudRepository({
    supabaseUrl: 'https://example.invalid',
    supabaseAnonKey: 'test-anon-key',
    defaultStoreId: 'store-1'
  })
}

function mockMerchantSession(t: TestContext) {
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
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z'
    }
  }
  t.mock.method(getShowcaseSupabaseClient().auth, 'getSession', async () => ({ data: { session }, error: null }))
}

const settings: CloudAppointmentSettings = {
  storeId: 'store-1',
  enabled: true,
  bookingWindowDays: 14,
  availableStartTime: '09:00',
  availableEndTime: '18:00',
  slotIntervalMinutes: 30,
  closedDays: ['Sunday'],
  minimumNotice: 'No notice',
  updatedAt: null
}

test('booking settings and customer lists preserve scoped queries and mapping @MYBOOK-01', async t => {
  const requests: { url: URL; headers: Headers; method: string | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, headers: new Headers(init?.headers), method: init?.method })
    if (url.pathname.endsWith('/appointment_settings')) {
      return Response.json([{ store_id: 'store-1', booking_window_days: 14, closed_days: ['Sunday'], reminder_mode: '24h' }])
    }
    if (url.pathname.endsWith('/rpc/ndjc_booking_deposit_summary_v3')) return Response.json([{
      booking_id: 'booking-1', state: 'awaiting', amount_minor: 1000, currency: 'usd',
      refunded_minor: 0, cancel_notice_hours: 24, expires_at: '2026-12-23T12:10:00Z'
    }])
    if (url.pathname.endsWith('/appointment_requests')) {
      return Response.json([{ id: 'booking-1', store_id: 'store-1', client_id: 'client-1', status: 'confirmed', source_dish_id: 'dish-1' }])
    }
    throw new Error('Unexpected request: ' + url.pathname)
  })
  const repository = createRepository()
  assert.ok(showcaseCloudRepository)
  const result = await repository.fetchAppointmentSettings('store-1')
  assert.equal(result?.bookingWindowDays, 14)
  assert.equal(result?.reminderMode, '24h')
  assert.deepEqual(result?.closedDays, ['Sunday'])
  const rows = await repository.fetchAppointmentRequestsForClient('store-1', ' client-1 ')
  assert.equal(rows[0].id, 'booking-1')
  assert.equal(rows[0].sourceDishId, 'dish-1')
  assert.equal(rows[0].deposit?.expiresAt, '2026-12-23T12:10:00Z')
  assert.deepEqual(await repository.fetchAppointmentRequestsForClient('store-1', ' '), [])
  assert.equal(requests.length, 3)
  assert.equal(requests[2].url.pathname, '/rest/v1/rpc/ndjc_booking_deposit_summary_v3')
  assert.equal(requests[2].headers.get('authorization'), 'Bearer test-guest-client-1')
  assert.equal(requests[1].url.searchParams.get('client_id'), 'eq.client-1')
  assert.equal(requests[1].url.searchParams.get('limit'), '10')
  assert.equal(requests[1].headers.get('x-ndjc-client-id'), 'client-1')
  for (const r of requests) {
    if (r !== requests[2]) {
      assert.equal(r.method, 'GET')
      assert.equal(r.url.searchParams.get('store_id'), 'eq.store-1')
    }
    assert.equal(r.headers.get('x-ndjc-store-id'), 'store-1')
  }
})

test('booking filters retain pagination and merchant authorization', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; headers: Headers; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, headers: new Headers(init?.headers), body: init?.body })
    const payload = JSON.parse(String(init?.body))
    assert.equal(url.pathname, '/rest/v1/rpc/ndjc_appointment_filter_options')
    return Response.json(payload.p_offset === 0
      ? [{ preferred_date: '2026-12-20', service_title: 'Hair', status: 'confirmed' }]
      : [])
  })
  const repository = createRepository()
  const rows = await repository.fetchAppointmentFilterRows({ storeId: 'store-1', merchant: true, limit: 1 })
  assert.deepEqual(rows, [{ preferredDate: '2026-12-20', serviceTitle: 'Hair', status: 'confirmed', cancelledBy: null }])
  assert.deepEqual(requests.map(r => JSON.parse(String(r.body)).p_offset), [0, 1])
  for (const r of requests) assert.equal(r.headers.get('authorization'), 'Bearer test-token')
  assert.deepEqual(await repository.fetchAppointmentFilterRows({ storeId: 'store-1' }), [])
  assert.equal(requests.length, 2)
})

test('booking writes retain payloads, validation and shared diagnostics', async t => {
  mockMerchantSession(t)
  const requests: { url: URL; method: string | undefined; headers: Headers; body: BodyInit | null | undefined }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    requests.push({ url, method: init?.method, headers: new Headers(init?.headers), body: init?.body })
    if (init?.method === 'POST' && url.pathname.endsWith('/rpc/ndjc_submit_booking')) {
      return Response.json([{ id: 'booking-1', store_id: 'store-1', client_id: 'client-1', status: 'pending' }])
    }
    if (init?.method === 'PATCH' && url.pathname.endsWith('/appointment_requests')) {
      const payload = JSON.parse(String(init.body))
      return Response.json([{ id: 'booking-1', status: payload.status, cancelled_by: payload.cancelled_by }])
    }
    if (url.pathname.endsWith('/appointment_settings')) return Response.json([{ store_id: 'store-1' }])
    return new Response('saved', { status: 200 })
  })
  const repository = createRepository()
  assert.equal(await repository.upsertAppointmentSettings({ ...settings, reminderMode: 'both', employeeBookingEnabled: true }), true)
  assert.equal(repository.lastUpsertCode, 200)
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.match(String(requests[0].body), /"closed_days":\["Sunday"\]/)
  assert.match(String(requests[0].body), /"reminder_mode":"both"/)
  assert.match(String(requests[0].body), /"employee_booking_enabled":true/)
  const created = await repository.submitAppointmentRequest({
    requestId: '00000000-0000-4000-8000-000000000001',
    storeId: 'store-1', clientId: 'client-1', customerName: 'Customer',
    customerContact: 'contact', serviceTitle: 'Hair', preferredDate: '2026-12-20',
    preferredTime: '10:00', sourceDishId: 'dish-1'
  })
  assert.equal(created?.id, 'booking-1')
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/ndjc_submit_booking')
  assert.match(String(requests[1].body), /"p_request_id":"00000000-0000-4000-8000-000000000001"/)
  assert.equal(requests[1].headers.get('x-ndjc-client-id'), 'client-1')
  assert.match(String(requests[1].body), /"source_dish_id":"dish-1"/)
  assert.equal(await repository.updateAppointmentStatus({ storeId: 'store-1', appointmentId: 'booking-1', status: 'invalid' }), false)
  assert.equal(requests.length, 2)
  assert.equal(await repository.updateAppointmentStatus({ storeId: 'store-1', appointmentId: 'booking-1', status: 'confirmed', expectedStatus: 'pending', expectedUpdatedAt: '2026-12-17T10:00:00.123456+00:00' }), true)
  assert.equal(requests[2].headers.get('authorization'), 'Bearer test-token')
  assert.equal(requests[2].url.searchParams.get('status'), 'eq.pending')
  assert.equal(requests[2].url.searchParams.get('updated_at'), 'eq.2026-12-17T10:00:00.123456+00:00')
  assert.equal(await repository.cancelAppointmentByCustomer({ storeId: 'store-1', appointmentId: 'booking-1', clientId: 'client-1' }), true)
  assert.equal(requests[3].url.searchParams.get('status'), 'in.(pending,confirmed)')
  assert.equal(requests[3].url.searchParams.get('client_id'), 'eq.client-1')
  assert.equal(repository.lastUpsertCode, 200)
  assert.match(repository.lastUpsertBody || '', /customer/)
})

test('failed customer cancellation requires a matching returned row', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([{ id: 'other', status: 'cancelled', cancelled_by: 'customer' }]))
  const repository = createRepository()
  assert.equal(await repository.cancelAppointmentByCustomer({ storeId: 'store-1', appointmentId: 'booking-1', clientId: 'client-1' }), false)
  assert.equal(repository.lastUpsertCode, 409)
})
test('booking conflict returns failure without falling back to a direct insert', async t => {
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    paths.push(new URL(String(input)).pathname)
    return Response.json({ code: '23P01', message: 'conflicting booking' }, { status: 409 })
  })
  const repository = createRepository()
  const result = await repository.submitAppointmentRequest({
    requestId: '00000000-0000-4000-8000-000000000002',
    storeId: 'store-1', clientId: 'client-1', customerName: 'Customer',
    customerContact: 'contact', serviceTitle: 'Hair', preferredDate: '2026-12-20',
    preferredTime: '10:00'
  })
  assert.equal(result, null)
  assert.equal(repository.lastUpsertCode, 409)
  assert.deepEqual(paths, ['/rest/v1/rpc/ndjc_submit_booking'])
})

test('booking availability uses a scoped RPC and rejects malformed responses', async t => {
  const calls: { path: string; headers: Headers; body: BodyInit | null | undefined }[] = []
  let malformed = false
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ path: new URL(String(input)).pathname, headers: new Headers(init?.headers), body: init?.body })
    return Response.json(malformed ? { days: [] } : {
      time_zone: 'America/New_York', duration_minutes: 60,
      days: [{ date: '2027-01-04', available: true, reason: '', times: [
        { time: '10:00', available: false }, { time: '11:00', available: true }
      ] }]
    })
  })
  const repository = createRepository()
  const result = await repository.fetchBookingAvailability('store-1', 'dish-1')
  assert.equal(result?.durationMinutes, 60)
  assert.equal(result?.timeZone, 'America/New_York')
  assert.deepEqual(result?.days[0].times, [
    { time: '10:00', available: false }, { time: '11:00', available: true }
  ])
  assert.equal(calls[0].path, '/rest/v1/rpc/ndjc_booking_slots')
  assert.equal(calls[0].headers.get('x-ndjc-store-id'), 'store-1')
  assert.deepEqual(JSON.parse(String(calls[0].body)), { p_store_id: 'store-1', p_dish_id: 'dish-1' })
  malformed = true
  assert.equal(await repository.fetchBookingAvailability('store-1', 'dish-1'), null)
})

test('stale booking updates and cancellations report a conflict', async t => {
  mockMerchantSession(t)
  const urls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    urls.push(new URL(String(input)))
    return Response.json([])
  })
  const repository = createRepository()
  const version = '2026-12-17T10:00:00.123456+00:00'
  assert.equal(await repository.updateAppointmentStatus({
    storeId: 'store-1', appointmentId: 'booking-1', status: 'confirmed',
    expectedStatus: 'pending', expectedUpdatedAt: version
  }), false)
  assert.equal(repository.lastUpsertCode, 409)
  assert.equal(await repository.cancelAppointmentByCustomer({
    storeId: 'store-1', appointmentId: 'booking-1', clientId: 'client-1', expectedUpdatedAt: version
  }), false)
  assert.equal(repository.lastUpsertCode, 409)
  assert.equal(urls[1].searchParams.get('updated_at'), 'eq.' + version)
})

test('booking availability uses the selected service duration and rejects invalid responses', async t => {
  const requests: unknown[] = []
  let duration: number | null = null
  t.mock.method(globalThis, 'fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    const request: unknown = JSON.parse(String(init?.body))
    requests.push(request)
    const minutes = duration ?? (typeof request === 'object' && request !== null &&
      'p_dish_id' in request && request.p_dish_id === 'color' ? 90 : 30)
    return Response.json({
      time_zone: 'Asia/Shanghai', duration_minutes: minutes,
      days: [{ date: '2027-01-04', available: true, reason: '', times: [
        { time: '10:00', available: false },
        { time: '11:00', available: true }
      ] }]
    })
  })
  const repository = createRepository()
  assert.equal((await repository.fetchBookingAvailability('store-1', 'haircut'))?.durationMinutes, 30)
  assert.equal((await repository.fetchBookingAvailability('store-1', 'color'))?.durationMinutes, 90)
  assert.deepEqual(requests.slice(0, 2), [
    { p_store_id: 'store-1', p_dish_id: 'haircut' },
    { p_store_id: 'store-1', p_dish_id: 'color' }
  ])
  for (const invalid of [0, -1, 1.5, 1441]) {
    duration = invalid
    assert.equal(await repository.fetchBookingAvailability('store-1', 'color'), null)
  }
})

test('rescheduling scopes availability and preserves the exact version token @MYBOOK-04', async t => {
  mockMerchantSession(t)
  const requests: { path: string; headers: Headers; body: unknown }[] = []
  let errorCode = ''
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname
    requests.push({ path, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
    if (path.endsWith('/ndjc_reschedule_slots')) {
      return Response.json({ time_zone: 'UTC', duration_minutes: 90, days: [] })
    }
    if (errorCode) return Response.json({ code: errorCode }, { status: 409 })
    return Response.json([{ id: 'booking-1', preferred_date: '2027-01-04', preferred_time: '11:00' }])
  })
  const repository = createRepository()
  const scope = { storeId: 'store-1', bookingId: 'booking-1' }
  assert.equal((await repository.fetchRescheduleSlots(scope))?.durationMinutes, 90)
  const change = { ...scope, date: '2027-01-04', time: '11:00', expectedUpdatedAt: '2026-12-17T10:00:00.123456+00:00' }
  assert.equal(await repository.rescheduleBooking(change), 'success')
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-token')
  assert.deepEqual(requests[1].body, {
    p_store_id: 'store-1', p_booking_id: 'booking-1', p_date: '2027-01-04',
    p_time: '11:00', p_expected_updated_at: change.expectedUpdatedAt
  })
  errorCode = '23P01'
  assert.equal(await repository.rescheduleBooking(change), 'conflict')
  errorCode = '40001'
  assert.equal(await repository.rescheduleBooking(change), 'stale')
  errorCode = '42501'
  assert.equal(await repository.rescheduleBooking(change), 'failed')
  const count = requests.length
  assert.equal(await repository.rescheduleBooking({ ...change, bookingId: '' }), 'failed')
  assert.equal(await repository.rescheduleBooking({ ...change, time: '25:00' }), 'failed')
  assert.equal(requests.length, count)
})

test('employee booking sends scoped slot, submission and assignment requests', async t => {
  mockMerchantSession(t)
  const requests: { path: string; body: Record<string, any> }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    requests.push({ path, body })
    if (path.endsWith('/ndjc_booking_employees')) return Response.json([{ id: 'employee-1', name: 'Alex' }])
    if (path.endsWith('/ndjc_booking_slots')) return Response.json({ time_zone: 'UTC', duration_minutes: 30, days: [] })
    if (path.endsWith('/ndjc_assign_booking_employee')) return Response.json([{ id: 'booking-1', employee_id: 'employee-1' }])
    if (path.endsWith('/ndjc_submit_booking')) return Response.json([{ id: 'booking-1', employee_id: 'employee-1' }])
    throw new Error('Unexpected request: ' + path)
  })
  const repository = createRepository()
  assert.equal((await repository.fetchBookingAvailability('store-1', 'dish-1'))?.durationMinutes, 30)
  const booking = await repository.submitAppointmentRequest({ requestId: 'request-1', storeId: 'store-1',
    clientId: 'client-1', customerName: 'A', customerContact: 'B', serviceTitle: 'C',
    preferredDate: '2027-01-01', preferredTime: '10:00' })
  assert.equal(booking?.employeeId, 'employee-1')
  assert.equal(await repository.assignBookingEmployee('store-1', 'booking-1', 'employee-1', '2027-01-01T00:00:00Z'), true)
  assert.equal(requests[0].body.p_dish_id, 'dish-1')
  assert.equal('p_employee_id' in requests[0].body, false)
  assert.equal('employee_id' in requests[1].body.p_payload, false)
  assert.equal(requests[2].body.p_store_id, 'store-1')
})

test('unified booking changes send the version and validate the returned row', async t => {
  mockMerchantSession(t)
  const requests: { path: string; body: Record<string, unknown> }[] = []
  let response = [{ id: 'booking-1', employee_id: 'employee-1', status: 'confirmed' }]
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ path: new URL(String(input)).pathname, body: JSON.parse(String(init?.body)) })
    return Response.json(response)
  })
  const repository = createRepository()
  const change = { storeId: 'store-1', bookingId: 'booking-1', employeeId: 'employee-1',
    status: 'confirmed', updatedAt: '2026-12-17T10:00:00.123456+00:00' }
  assert.equal(await repository.saveBookingChanges(change), true)
  assert.deepEqual(requests[0], { path: '/rest/v1/rpc/ndjc_save_booking_changes', body: {
    p_store_id: 'store-1', p_booking_id: 'booking-1', p_employee_id: 'employee-1',
    p_status: 'confirmed', p_expected_updated_at: change.updatedAt
  } })
  response = [{ id: 'booking-1', employee_id: 'employee-2', status: 'confirmed' }]
  assert.equal(await repository.saveBookingChanges(change), false)
  assert.equal(await repository.saveBookingChanges({ ...change, employeeId: null }), true)
  const schedule = { date: '2027-01-04', time: '11:00' }
  response = [{ id: 'booking-1', employee_id: 'employee-1', status: 'confirmed',
    preferred_date: schedule.date, preferred_time: schedule.time } as typeof response[number]]
  assert.equal(await repository.saveBookingChanges({ ...change, schedule }), true)
  assert.deepEqual(requests[requests.length - 1]?.body, { p_store_id: 'store-1', p_booking_id: 'booking-1',
    p_employee_id: 'employee-1', p_status: 'confirmed', p_expected_updated_at: change.updatedAt,
    p_preferred_date: schedule.date, p_preferred_time: schedule.time })
  assert.equal(await repository.saveBookingChanges({ ...change, schedule: { ...schedule, time: '12:00' } }), false)
  const count = requests.length
  assert.equal(await repository.saveBookingChanges({ ...change, schedule: { ...schedule, time: '25:00' } }), false)
  assert.equal(await repository.saveBookingChanges({ ...change, status: 'invalid' }), false)
  assert.equal(await repository.saveBookingChanges({ ...change, updatedAt: '' }), false)
  assert.equal(requests.length, count)
})

test('booking calendar dates use scoped RPC and reject invalid responses', async t => {
  mockMerchantSession(t)
  const requests: { body: any; headers: Headers }[] = []
  let response: unknown = { dates: ['2020-01-01', '2030-01-02'] }
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    assert.equal(new URL(String(input)).pathname, '/rest/v1/rpc/ndjc_appointment_calendar_dates')
    requests.push({ body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) })
    return Response.json(response)
  })
  const repository = createRepository()
  assert.deepEqual(await repository.fetchAppointmentCalendarDates({
    storeId: 'store-1', merchant: true, status: 'cancelled', cancelledBy: 'customer',
    serviceTitle: 'Hair', employee: 'unassigned'
  }), ['2020-01-01', '2030-01-02'])
  assert.deepEqual(requests[0].body, {
    p_store_id: 'store-1', p_client_id: null, p_merchant: true, p_status: 'cancelled',
    p_cancelled_by: 'customer', p_cancelled_by_not: null, p_service: 'Hair', p_employee: 'unassigned'
  })
  assert.equal(requests[0].headers.get('authorization'), 'Bearer test-token')
  await repository.fetchAppointmentCalendarDates({ storeId: 'store-1', clientId: 'client-1', merchant: false })
  assert.equal(requests[1].body.p_client_id, 'client-1')
  assert.equal(requests[1].headers.get('authorization'), 'Bearer test-guest-client-1')
  response = { dates: ['invalid'] }
  await assert.rejects(repository.fetchAppointmentCalendarDates({ storeId: 'store-1', clientId: 'client-1', merchant: false }), /Invalid booking dates/)
  await assert.rejects(repository.fetchAppointmentCalendarDates({ storeId: 'store-1', merchant: false }), /identity/)
})
