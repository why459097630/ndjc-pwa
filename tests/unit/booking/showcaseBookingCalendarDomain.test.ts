import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addCalendarDays, calendarDateValue, calendarWeekStart, calendarToday, calendarMinuteNow,
  calendarEmployeeIntervals, calendarStoreIntervals, intersectCalendarIntervals,
  layoutCalendarEntries, buildCalendarEntries, isCalendarBookingStatus, bookingWorkspaceDateOptions
} from '../../../src/features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { BookingRepository } from '../../../src/features/feature-showcase-web/repositories/domains/bookingRepository'
import type { CloudAppointmentRequest } from '../../../src/features/feature-showcase-web/repositories/showcaseRepositoryCommon'
import type { ShowcaseAppointmentCard } from '../../../src/contracts/showcase-ui/booking'

test('calendar displays only active and completed appointment statuses', () => {
  for (const status of ['Pending', 'Confirmed', 'Completed']) assert.equal(isCalendarBookingStatus(status), true)
  for (const status of ['No-show', 'Cancelled', 'Cancelled by customer', '']) assert.equal(isCalendarBookingStatus(status), false)
})

test('workspace date shortcuts retain explicit dates and exclude invalid dates', () => {
  const dates = ['2026-12-01', '2026-12-20', '2026-12-20', '2026-02-30']
  assert.deepEqual(bookingWorkspaceDateOptions(dates, '2026-12-15', '2026-12-01', 'list'),
    ['All', '2026-12-01', '2026-12-20'])
  assert.deepEqual(bookingWorkspaceDateOptions(dates, '2026-12-15', '2026-12-01', 'day'),
    ['2026-12-01', '2026-12-15', '2026-12-20'])
})

test('calendar dates use store timezone and stable Monday week boundaries @BOOKADMIN-01', () => {
  assert.equal(calendarDateValue('2027-02-30'), null)
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01')
  assert.equal(calendarWeekStart('2027-01-03'), '2026-12-28')
  assert.equal(calendarToday('Asia/Shanghai', new Date('2026-12-18T18:00:00Z')), '2026-12-19')
  assert.equal(calendarMinuteNow('Asia/Shanghai', new Date('2026-12-18T18:30:00Z')), 150)
})

test('employee exceptions and breaks override weekly hours @EMP-04 @APPT-04', () => {
  const employee = { id: 'a', name: 'Alex', active: true,
    weeklySchedule: [{ weekday: 0, start: '09:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' }],
    dateExceptions: [{ date: '2026-12-21', kind: 'work' as const, start: '14:00', end: '16:00' }] }
  assert.deepEqual(calendarEmployeeIntervals(employee, '2026-12-21'), [{ start: 840, end: 960 }])
  assert.deepEqual(calendarEmployeeIntervals(employee, '2026-12-28'), [{ start: 540, end: 720 }, { start: 780, end: 1020 }])
  assert.deepEqual(calendarEmployeeIntervals({ ...employee, active: false }, '2026-12-28'), [])
  assert.deepEqual(calendarStoreIntervals('2026-12-28', '09:00 - 18:00', ['Mon']), [])
  assert.deepEqual(calendarStoreIntervals('2026-12-28', '09:00 - 18:00', [], '12:00', '13:00'),
    [{ start: 540, end: 720 }, { start: 780, end: 1080 }])
  assert.equal(calendarStoreIntervals('2026-12-28', '09:00 - 18:00', [], '08:00', '13:00'), null)
  assert.deepEqual(intersectCalendarIntervals([{ start: 540, end: 1020 }], [{ start: 840, end: 1080 }]), [{ start: 840, end: 1020 }])
})

test('calendar splits overnight entries, hides cancellations and flags missing duration', () => {
  const base = { id: 'a', status: 'pending', preferredDate: '2026-12-20', preferredTime: '23:30',
    bookingStartLocal: '2026-12-20T23:30:00', bookingEndLocal: '2026-12-21T00:30:00' } as CloudAppointmentRequest
  const card = (r: CloudAppointmentRequest) => ({ id: r.id } as ShowcaseAppointmentCard)
  const result = buildCalendarEntries([base, { ...base, id: 'b', status: 'cancelled' },
    { ...base, id: 'c', bookingStartLocal: null, bookingEndLocal: null }], { startDate: '2026-12-21', endDate: '2026-12-22' }, card)
  assert.deepEqual(result.entries.map(e => [e.date, e.startMinute, e.endMinute]), [['2026-12-21', 0, 30]])
  const cancelled = buildCalendarEntries([{ ...base, status: 'cancelled' }],
    { startDate: '2026-12-20', endDate: '2026-12-21' }, card, true)
  assert.equal(cancelled.entries[0].card.id, 'a')
  const missing = buildCalendarEntries([{ ...base, bookingStartLocal: null, bookingEndLocal: null }],
    { startDate: '2026-12-20', endDate: '2026-12-21' }, card)
  assert.equal(missing.untimed.length, 1)
})

test('overlapping calendar cards use separate lanes and adjacent cards reuse lanes', () => {
  const result = layoutCalendarEntries([{ startMinute: 540, endMinute: 600 }, { startMinute: 570, endMinute: 630 },
    { startMinute: 600, endMinute: 660 }, { startMinute: 660, endMinute: 690 }])
  assert.deepEqual(result.map(r => [r.lane, r.laneCount]), [[0, 2], [1, 2], [0, 2], [0, 1]])
})

test('calendar reads every page and rejects partial or malformed responses @BOOKADMIN-06', async () => {
  const urls: string[] = []
  let pages: [number, string][] = [[200, '[{"id":"a"}]'], [200, '[{"id":"b"}]'], [200, '[]']]
  const context = {
    requireStoreId: (id: string) => id, encodeEq: (id: string) => 'eq.' + id,
    urlEncode: encodeURIComponent, appointmentRequestsTable: () => 'appointment_requests',
    buildSelectUrl: (table: string, query: string) => table + '?' + query,
    httpAuthGet: async (url: string) => { urls.push(url); return pages.shift()! }
  } as unknown as ConstructorParameters<typeof BookingRepository>[0]
  const repo = new BookingRepository(context)
  assert.equal((await repo.fetchMerchantCalendarRequests('a', '2026-12-20', '2026-12-22')).length, 2)
  assert.match(urls[1], /store_id=eq.a.*order=preferred_date.asc,preferred_time.asc,id.asc.*offset=1/)
  pages = [[200, '[{"id":"a"}]'], [403, '{}']]
  await assert.rejects(repo.fetchMerchantCalendarRequests('a', '2026-12-20', '2026-12-22'), /Unable/)
  pages = [[200, '{}']]
  await assert.rejects(repo.fetchMerchantCalendarRequests('a', '2026-12-20', '2026-12-22'), /Invalid/)
  await assert.rejects(repo.fetchMerchantCalendarRequests('a', '2026-02-30', '2026-03-02'), /Invalid/)
})

test('legacy null duration is not converted to a fictitious 30 minute booking', async () => {
  let page = 0
  const context = {
    requireStoreId: (id: string) => id, encodeEq: (id: string) => 'eq.' + id,
    urlEncode: encodeURIComponent, appointmentRequestsTable: () => 'appointment_requests',
    buildSelectUrl: (table: string, query: string) => table + '?' + query,
    httpAuthGet: async () => [200, JSON.stringify(page++ ? [] : [{
      id: 'legacy', store_id: 'a', preferred_date: '2026-12-21', preferred_time: '10:00',
      booking_start_local: null, booking_end_local: null, booking_duration_minutes: null, status: 'pending'
    }])]
  } as unknown as ConstructorParameters<typeof BookingRepository>[0]
  const rows = await new BookingRepository(context).fetchMerchantCalendarRequests('a', '2026-12-21', '2026-12-22')
  assert.equal(rows[0].bookingDurationMinutes, undefined)
  const calendar = buildCalendarEntries(rows, { startDate: '2026-12-21', endDate: '2026-12-22' },
    r => ({ id: r.id } as ShowcaseAppointmentCard))
  assert.equal(calendar.entries.length, 0)
  assert.equal(calendar.untimed.length, 1)
})

test('closed days and invalid shifts never become working intervals', () => {
  const employee = { id: 'a', name: 'Alex', active: true,
    weeklySchedule: [{ weekday: 0, start: '09:00', end: '17:00' }],
    dateExceptions: [{ date: '2026-12-21', kind: 'off' as const }] }
  assert.deepEqual(calendarEmployeeIntervals(employee, '2026-12-21'), [])
  assert.equal(calendarEmployeeIntervals({ ...employee, dateExceptions: [],
    weeklySchedule: [{ weekday: 0, start: '09:00', end: '17:00', breakStart: '08:00', breakEnd: '10:00' }]
  }, '2026-12-21'), null)
  assert.equal(calendarStoreIntervals('2026-12-21', 'invalid', []), null)
  assert.deepEqual(calendarStoreIntervals('2026-12-21', 'invalid', ['Mon']), [])
})

test('merchant dates stay on the store day across midnight and DST', () => {
  const zone = 'America/New_York'
  assert.equal(calendarToday(zone, new Date('2026-12-26T04:59:59Z')), '2026-12-25')
  assert.equal(calendarToday(zone, new Date('2026-12-26T05:00:00Z')), '2026-12-26')
  assert.equal(calendarToday(zone, new Date('2027-03-14T06:59:59Z')), '2027-03-14')
  assert.equal(calendarToday(zone, new Date('2027-03-14T07:00:00Z')), '2027-03-14')
  assert.equal(calendarWeekStart(calendarToday(zone, new Date('2026-12-28T04:59:59Z'))), '2026-12-21')
  assert.equal(calendarWeekStart(calendarToday(zone, new Date('2026-12-28T05:00:00Z'))), '2026-12-28')
})
