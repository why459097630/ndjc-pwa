import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  appointmentCloudCancelledByFilterFromUi,
  appointmentCloudCancelledByNotFilterFromUi,
  appointmentCloudStatusFilterFromUi,
  appointmentStatusPushTitle,
  appointmentsStatusFromCloud,
  appointmentsStatusToCloud,
  canCustomerCancelAppointmentStatus,
  createDefaultDemoDish,
  createDefaultShowcaseImageVariants,
  type DemoDish
} from '../../../src/features/feature-showcase-web/showcaseModels'
import {
  bookingAvailabilityDateOptions,
  appointmentDateRange,
  appointmentDatesForWindow,
  appointmentLocalDateKey,
  appointmentMinimumNoticeToMillis,
  appointmentMinutesToTime,
  appointmentTimeToMinutes,
  appointmentTimesForDate,
  nextClosedDaysAfterToggle,
  normalizeAppointmentAvailableHoursText,
  normalizeAppointmentBookingWindowDays,
  normalizeAppointmentClosedDays,
  normalizeAppointmentMinimumNotice,
  normalizeAppointmentSlotIntervalMinutes
} from '../../../src/features/feature-showcase-web/showcaseDateTime'
import {
  activeDishForAppointment,
  adminAppointmentStatusFilterForPushType,
  appointmentCardsForClient,
  appointmentFilterRowMatchesService,
  appointmentFilterRowMatchesStatus,
  appointmentProductFromDish,
  appointmentRuleSummary,
  appointmentToCard,
  bookingTimeRangeText,
  bookingStartMillis,
  bookingRescheduleRefundPreview,
  canCancelCustomerBooking,
  customerCancellationMessage,
  buildCloudAppointmentSettings,
  buildAppointmentCards,
  buildPendingAppointmentFromCard,
  cloudAppointmentToUi,
  customerAppointmentAlertKeys,
  customerAppointmentStatusFilterForPush,
  decodeAppointmentPriceSnapshot,
  defaultAppointmentSettings,
  encodeAppointmentPriceSnapshotFromDish,
  filterAppointmentCards,
  hydrateChatAppointmentShareFromCard,
  hydrateChatAppointmentImageFromDish,
  indexAppointmentCards,
  mergeAppointmentLinkedDishes,
  matchesAppointmentStatusAndService,
  missingAppointmentDishIds,
  pendingAppointmentCount,
  sortedAppointmentsForStorage,
  withAppointmentStatus
} from '../../../src/features/feature-showcase-web/booking/showcaseBookingDomain'
import type {
  CloudAppointmentRequest,
  CloudAppointmentSettings
} from '../../../src/features/feature-showcase-web/showcaseCloudRepository'
import type { ShowcaseAppointmentCard } from '../../../src/contracts/showcase-ui/booking'

function makeDish(id: string, input: Partial<DemoDish> = {}): DemoDish {
  return createDefaultDemoDish({
    ...input,
    id,
    name: input.name ?? id
  })
}

describe('booking', () => {
  const today = '2024-02-28'
  const now = new Date(2024, 1, 28, 8, 30)
  const settings: CloudAppointmentSettings = {
    storeId: 'shop', enabled: true, bookingWindowDays: 3,
    availableStartTime: '09:00', availableEndTime: '11:00',
    slotIntervalMinutes: 30, minimumNotice: '1 hour', closedDays: ['Thu'], updatedAt: null
  }
  const request: CloudAppointmentRequest = {
    id: 'one', storeId: 'shop', clientId: 'client', customerName: 'Kim', customerContact: '555',
    serviceTitle: 'Cut', preferredDate: today, preferredTime: '10:00', note: '',
    sourceDishId: 'cut', sourcePriceSnapshot: '$20', sourceImageUrlSnapshot: 'photo',
    sourceCategorySnapshot: 'Hair', sourceRecommendedSnapshot: false,
    status: 'pending', cancelledBy: null, cancelledAt: null, createdAt: 10
  }
  const card: ShowcaseAppointmentCard = {
    id: 'one', customerName: 'Kim', customerContact: '555', serviceTitle: 'Cut',
    preferredDate: today, preferredTime: '10:00', note: '', statusLabel: 'Pending',
    cancelledBy: null, cancelledAt: null, canCancelByCustomer: true, createdAtText: 'Just now',
    imageUrl: 'photo', sourceDishId: 'cut', priceText: '$20', originalPriceText: '$20',
    discountPriceText: null, categoryText: 'Hair', isRecommended: false, itemAvailable: true
  }

  test('only active bookings with a version can be rescheduled', () => {
    const version = '2026-12-17T10:00:00.123456+00:00'
    for (const status of ['pending', 'confirmed']) {
      assert.equal(cloudAppointmentToUi({ ...request, status, updatedAt: version }).canReschedule, true)
    }
    for (const status of ['cancelled', 'completed', 'no_show']) {
      assert.equal(cloudAppointmentToUi({ ...request, status, updatedAt: version }).canReschedule, undefined)
    }
    assert.equal(cloudAppointmentToUi(request).canReschedule, undefined)
  })

  test('cloud statuses, aliases and unknown values keep their original mappings', () => {
    for (const [raw, label, stored] of [
      [' confirmed ', 'Confirmed', 'confirmed'], ['COMPLETED', 'Completed', 'completed'],
      ['canceled', 'Cancelled', 'cancelled'], ['cancelled', 'Cancelled', 'cancelled'],
      ['no_show', 'No-show', 'no_show'], ['No Show', 'No-show', 'no_show'],
      ['no-show', 'No-show', 'no_show'], ['', 'Pending', 'pending'], ['Other', 'Other', 'pending']
    ]) {
      assert.equal(appointmentsStatusFromCloud(raw), label)
      assert.equal(appointmentsStatusToCloud(label), stored)
    }
    assert.equal(appointmentsStatusFromCloud(null), 'Pending')
    assert.equal(canCustomerCancelAppointmentStatus('pending'), true)
    assert.equal(canCustomerCancelAppointmentStatus('confirmed'), true)
    assert.equal(canCustomerCancelAppointmentStatus('cancelled'), false)
    assert.equal(canCustomerCancelAppointmentStatus('completed'), false)
  })

  test('merchant and customer changes keep cancellation metadata and leave rollback data intact @MYBOOK-02', () => {
    const other = { ...request, id: 'two' }
    for (const actor of ['merchant', 'customer'] as const) {
      const next = withAppointmentStatus([request, other], 'one', 'cancelled', actor, 42)
      assert.deepEqual(next[0], { ...request, status: 'cancelled', cancelledBy: actor, cancelledAt: 42 })
      assert.equal(next[1], other)
      assert.equal(request.status, 'pending')
      assert.equal(request.cancelledAt, null)
    }
    const cancelled = { ...request, status: 'cancelled', cancelledBy: 'merchant', cancelledAt: 45 }
    assert.deepEqual(withAppointmentStatus([cancelled], 'one', 'confirmed', 'merchant', null), [
      { ...request, status: 'confirmed' }
    ])
  })

  test('cancellation filters, push targets and unread keys distinguish customer cancellations', () => {
    const row = { ...request, status: 'canceled', cancelledBy: ' Customer ' }
    assert.equal(appointmentCloudStatusFilterFromUi('Cancelled by customer'), 'cancelled')
    assert.equal(appointmentCloudCancelledByFilterFromUi('Cancelled by customer'), 'customer')
    assert.equal(appointmentCloudCancelledByNotFilterFromUi('Cancelled'), 'customer')
    assert.equal(appointmentFilterRowMatchesStatus(row, 'Cancelled by customer'), true)
    assert.equal(appointmentFilterRowMatchesStatus(row, 'Cancelled'), false)
    assert.equal(appointmentFilterRowMatchesService(row, ' Cut '), true)
    assert.equal(appointmentStatusPushTitle('no_show'), 'Booking marked no-show')
    assert.equal(adminAppointmentStatusFilterForPushType('appointment_cancelled'), 'Cancelled by customer')
    assert.equal(adminAppointmentStatusFilterForPushType('appointment_created'), 'Pending')
    assert.equal(customerAppointmentStatusFilterForPush({ pushType: 'appointment_status', appointmentStatus: 'completed' }), 'Completed')
    assert.equal(customerAppointmentStatusFilterForPush({}), 'All')
    assert.deepEqual(customerAppointmentAlertKeys([
      card, { ...card, statusLabel: 'Confirmed' }, { ...card, id: ' two ', statusLabel: 'Cancelled' }
    ]), ['one:Confirmed', 'two:Cancelled'])
  })

  test('calendar uses local dates, includes leap day and retains seven visible choices', () => {
    const before = now.getTime()
    const options = appointmentDatesForWindow(settings, now, () => before)
    assert.equal(appointmentLocalDateKey(now), today)
    assert.equal(now.getTime(), before)
    assert.equal(options.length, 7)
    assert.deepEqual(options.slice(0, 4).map(o => [o.value, o.title, o.available, o.reason]), [
      [today, 'Today', true, ''], ['2024-02-29', 'Tomorrow', false, 'Closed'],
      ['2024-03-01', 'Fri', true, ''], ['2024-03-02', 'Sat', false, 'Unavailable']
    ])
    assert.equal(appointmentDatesForWindow(settings, now, () => before + 86400000)[0].reason, 'No times')
  })

  test('notice includes the exact threshold, excludes closing time and skips undated filtering', () => {
    assert.deepEqual(appointmentTimesForDate(settings, today, () => now.getTime()), ['09:30', '10:00', '10:30'])
    assert.deepEqual(appointmentTimesForDate(settings, today, () => now.getTime() + 1), ['10:00', '10:30'])
    assert.deepEqual(appointmentTimesForDate({ ...settings, slotIntervalMinutes: 60 }, '', () => now.getTime()), ['09:00', '10:00'])
    assert.deepEqual(appointmentTimesForDate({ ...settings, availableEndTime: '09:00' }, today, () => 0), [])
    assert.equal(appointmentMinimumNoticeToMillis('1 day'), 86400000)
    assert.equal(appointmentMinimumNoticeToMillis('30 minutes'), 1800000)
    assert.equal(appointmentTimeToMinutes('24:00'), null)
    assert.equal(appointmentMinutesToTime(1440), '23:59')
  })

  test('settings normalization preserves defaults and closed-day order @BOOKSET-01 @BOOKSET-02', () => {
    assert.equal(normalizeAppointmentAvailableHoursText(' 10:00 – 16:00 ').text, '10:00 - 16:00')
    assert.equal(normalizeAppointmentAvailableHoursText('19:00 - 08:00').text, '09:00 - 18:00')
    assert.equal(normalizeAppointmentBookingWindowDays(8), 7)
    assert.equal(normalizeAppointmentSlotIntervalMinutes(45), 30)
    assert.equal(normalizeAppointmentMinimumNotice('5 days'), 'No notice')
    assert.deepEqual(normalizeAppointmentClosedDays(['Sun', 'Mon', 'Sun', 'none']), ['Mon', 'Sun'])
    assert.deepEqual(nextClosedDaysAfterToggle(['Sun', 'Tue'], ' Sun '), ['Tue'])
    assert.equal(appointmentRuleSummary(false, settings), 'Booking unavailable')
    assert.equal(appointmentRuleSummary(true, settings), 'Open for booking · 09:00-11:00 · Book 1 hour ahead')
  })

  test('history and exact-date filters keep different inclusive and exclusive bounds', () => {
    assert.deepEqual(appointmentDateRange('History', null, today), {
      preferredDate: null, preferredDateGte: null, preferredDateLt: today
    })
    assert.deepEqual(appointmentDateRange('History', ' 2024-01-03 ', today), {
      preferredDate: '2024-01-03', preferredDateGte: null, preferredDateLt: null
    })
    assert.deepEqual(appointmentDateRange('invalid', null, today), {
      preferredDate: null, preferredDateGte: today, preferredDateLt: null
    })
  })

  test('linked products preserve explicit missing IDs, ordered fetches and immutable merging', () => {
    const cut = makeDish('cut')
    const linked = { cut }
    const requests = [' cut ', ' b ', 'a', 'b', '', null, 'known'].map(sourceDishId => ({ ...request, sourceDishId }))
    assert.deepEqual(missingAppointmentDishIds(requests, [makeDish('known')], linked), ['b', 'a'])
    assert.equal(activeDishForAppointment('missing', linked, cut), null)
    assert.equal(activeDishForAppointment(null, {}, cut), cut)
    const edited = makeDish('cut', { name: 'New' })
    const merged = mergeAppointmentLinkedDishes(linked, [makeDish(''), edited])
    assert.deepEqual(merged, { cut: edited })
    assert.equal(linked.cut, cut)
    const cards = buildAppointmentCards(requests.slice(0, 2), linked, (item, dish) => ({
      ...card, sourceDishId: item.sourceDishId, itemAvailable: Boolean(dish)
    }))
    assert.deepEqual(cards.map(item => [item.sourceDishId, item.itemAvailable]), [[' cut ', true], [' b ', false]])
  })

  test('booking product cards share the price snapshot and prefer the list image', () => {
    const imageVariants = createDefaultShowcaseImageVariants({ mediumUrl: 'thumb' })
    const dish = makeDish('cut', {
      title: 'Cut', category: 'Hair', originalPrice: 20, discountPrice: 15.5, imageVariants, imageUrls: ['full']
    })
    assert.equal(appointmentProductFromDish(null), null)
    assert.deepEqual(appointmentProductFromDish(dish), {
      dishId: 'cut', title: 'Cut', priceText: '$15.5', originalPriceText: '$20', discountPriceText: '$15.5',
      imageUrl: 'thumb', imageVariants, categoryText: 'Hair', isRecommended: false
    })
    assert.equal(appointmentProductFromDish({ ...dish, discountPrice: 25 })?.discountPriceText, null)
  })

  test('client isolation, pending counts and storage order use the original IDs and dates', () => {
    const second = { ...request, id: 'two', clientId: 'other', createdAt: 20, preferredDate: '2024-02-27' }
    const records = [request, second]
    const cards = [card, { ...card, id: 'two', preferredDate: second.preferredDate }]
    assert.deepEqual(appointmentCardsForClient(cards, records, ' client '), [card])
    assert.deepEqual(appointmentCardsForClient(cards, records, ' '), [])
    assert.deepEqual(sortedAppointmentsForStorage(records), [second, request])
    assert.equal(records[0], request)
    assert.equal(pendingAppointmentCount(records, today), 1)
    assert.equal(pendingAppointmentCount(cards, today), 1)
  })

  test('merchant and customer lists retain cancellation filters, history order and pending priority', () => {
    const params = { date: 'All', status: 'All', service: 'All', today }
    const cards = [
      { ...card, id: 'early', preferredTime: '09:00', statusLabel: 'Confirmed' },
      card,
      { ...card, id: 'a', preferredDate: '2024-01-01', statusLabel: 'Cancelled', cancelledBy: 'customer' },
      { ...card, id: 'b', preferredDate: '2024-01-02', statusLabel: 'Cancelled', cancelledBy: 'merchant' }
    ]
    const ids = (filters: Parameters<typeof filterAppointmentCards>[1]) =>
      filterAppointmentCards(cards, filters).map(item => item.id)
    assert.deepEqual(ids({ ...params, audience: 'customer' }), ['one', 'early'])
    assert.deepEqual(ids({ ...params, audience: 'customer', date: 'History' }), ['b', 'a'])
    assert.deepEqual(ids({ ...params, audience: 'customer', date: 'History', status: 'Cancelled' }), ['b'])
    assert.deepEqual(ids({ ...params, audience: 'merchant', historyDate: '2024-01-01', status: 'Cancelled by customer' }), ['a'])
    assert.deepEqual(ids({ ...params, audience: 'merchant', date: 'History' }), [])
    assert.equal(cards[0].id, 'early')
  })

  test('appointment shares retain missing details and reflect the latest indexed card', () => {
    const share = buildPendingAppointmentFromCard(card)
    assert.equal(share.imageVariants?.thumbUrl, 'photo')
    assert.equal(hydrateChatAppointmentShareFromCard(share, new Map()), share)
    const changed = {
      ...card, id: ' one ', statusLabel: 'Cancelled', cancelledBy: 'customer',
      sourceDishId: null, imageUrl: null, priceText: null, note: 'Changed'
    }
    const index = indexAppointmentCards([card, { ...card, id: ' ' }, changed])
    assert.equal(index.size, 1)
    const result = hydrateChatAppointmentShareFromCard(share, index)
    assert.equal(result.statusLabel, 'Cancelled by customer')
    assert.equal(result.sourceDishId, 'cut')
    assert.equal(result.itemAvailable, false)
    assert.equal(result.priceText, '$20')
    assert.equal(result.imageUrl, 'photo')
    assert.equal(result.note, 'Changed')
    assert.equal(share.statusLabel, 'Pending')
  })

  test('missing appointment images recover from the matching product without changing the share', () => {
    const share = { ...buildPendingAppointmentFromCard(card), imageUrl: null, imageVariants: null }
    const dish = makeDish('cut', { imageUrls: ['current-photo'] })
    const recovered = hydrateChatAppointmentImageFromDish(share, dish)
    assert.equal(recovered.imageUrl, 'current-photo')
    assert.equal(recovered.statusLabel, share.statusLabel)
    assert.equal(recovered.title, share.title)
    assert.equal(share.imageUrl, null)
    assert.equal(hydrateChatAppointmentImageFromDish(share, makeDish('other', { imageUrls: ['other-photo'] })), share)
    assert.equal(hydrateChatAppointmentImageFromDish(share, null), share)
    const snapshot = { ...share, imageUrl: 'historical-photo' }
    assert.equal(hydrateChatAppointmentImageFromDish(snapshot, dish), snapshot)
  })

  test('booking price snapshots round trip and keep legacy and malformed values', () => {
    const dish = makeDish('cut', { originalPrice: 20, discountPrice: 15.5 })
    const encoded = encodeAppointmentPriceSnapshotFromDish(dish)
    assert.equal(encoded, '{"priceText":"$15.5","originalPriceText":"$20","discountPriceText":"$15.5"}')
    assert.deepEqual(decodeAppointmentPriceSnapshot(encoded), {
      priceText: '$15.5', originalPriceText: '$20', discountPriceText: '$15.5'
    })
    for (const raw of [' $20.00 ', '{broken']) {
      assert.deepEqual(decodeAppointmentPriceSnapshot(raw), {
        priceText: raw.trim(), originalPriceText: raw.trim(), discountPriceText: null
      })
    }
    assert.deepEqual(decodeAppointmentPriceSnapshot('{"priceText":" $8 "}'), {
      priceText: '$8', originalPriceText: '$8', discountPriceText: null
    })
    for (const raw of [null, '', '   ', '{}']) {
      assert.deepEqual(decodeAppointmentPriceSnapshot(raw), {
        priceText: '', originalPriceText: null, discountPriceText: null
      })
    }
  })

  test('a missing linked item preserves the appointment snapshots and cancellation metadata', () => {
    const stored = {
      ...request,
      status: 'cancelled',
      cancelledBy: 'customer',
      cancelledAt: 42,
      createdAt: null,
      sourceImageUrlSnapshot: ' photo ',
      sourceCategorySnapshot: ' Hair ',
      sourceRecommendedSnapshot: true
    }
    const result = cloudAppointmentToUi(stored)
    assert.deepEqual(result, {
      ...card,
      customerCancelStartMs: Date.parse('2024-02-28T10:00:00Z'),
      bookingStartMs: Date.parse('2024-02-28T10:00:00Z'),
      noShowAvailableAt: Date.parse('2024-02-28T10:10:00Z'),
      customerCancelMessage: 'Cancel this booking? Any applicable refund is confirmed by the server.',
      timeRangeText: 'Feb 28, 10:00',
      statusLabel: 'Cancelled',
      cancelledBy: 'customer',
      cancelledAt: 42,
      canCancelByCustomer: false,
      imageVariants: createDefaultShowcaseImageVariants({
        originalUrl: 'photo', largeUrl: 'photo', mediumUrl: 'photo', thumbUrl: 'photo'
      }),
      isRecommended: true,
      itemAvailable: false
    })
    assert.deepEqual(appointmentToCard(stored), result)
    assert.equal(cloudAppointmentToUi({ ...stored, sourceDishId: null }).itemAvailable, true)
    assert.equal(stored.sourceImageUrlSnapshot, ' photo ')
  })

  test('live appointment cards prefer current product data and retain snapshot fallbacks', () => {
    const snapshot = {
      ...request,
      createdAt: null,
      status: 'confirmed',
      sourcePriceSnapshot: '{"priceText":"$8","originalPriceText":"$10","discountPriceText":"$8"}',
      sourceRecommendedSnapshot: true
    }
    const imageVariants = createDefaultShowcaseImageVariants({ mediumUrl: 'current' })
    const dish = makeDish('cut', { category: 'Current', originalPrice: 25, imageVariants })
    const result = cloudAppointmentToUi(snapshot, dish)
    assert.deepEqual(result, {
      ...card,
      canCancelByCustomer: false,
      customerCancelStartMs: Date.parse('2024-02-28T10:00:00Z'),
      bookingStartMs: Date.parse('2024-02-28T10:00:00Z'),
      noShowAvailableAt: Date.parse('2024-02-28T10:10:00Z'),
      customerCancelMessage: 'Cancel this booking? Any applicable refund is confirmed by the server.',
      timeRangeText: 'Feb 28, 10:00',
      statusLabel: 'Confirmed',
      imageUrl: 'current',
      imageVariants,
      priceText: '$25',
      originalPriceText: '$25',
      discountPriceText: '$8',
      categoryText: 'Current'
    })
    assert.equal(cloudAppointmentToUi(snapshot, { ...dish, isHidden: true }).itemAvailable, false)
    assert.equal(cloudAppointmentToUi(snapshot, { ...dish, isSoldOut: true }).itemAvailable, false)
    assert.equal(cloudAppointmentToUi({ ...snapshot, cancelledBy: 'customer' }, dish).canCancelByCustomer, false)
    assert.equal(dish.originalPrice, 25)
    assert.deepEqual(appointmentToCard(snapshot, dish), result)
  })

  test('default booking settings remain store scoped with independent closed-day arrays', () => {
    const first = defaultAppointmentSettings('first')
    const second = defaultAppointmentSettings('second')
    const firstClosedDays = first.closedDays
    assert.deepEqual(first, {
      storeId: 'first', enabled: true, bookingWindowDays: 7,
      availableStartTime: '09:00', availableEndTime: '17:00',
      slotIntervalMinutes: 30, closedDays: [], minimumNotice: '2 hours', defaultDurationMinutes: 30, storeTimeZone: null, reminderMode: 'off', updatedAt: null
    })
    firstClosedDays.push('Mon')
    assert.deepEqual(second, {
      storeId: 'second', enabled: true, bookingWindowDays: 7,
      availableStartTime: '09:00', availableEndTime: '17:00',
      slotIntervalMinutes: 30, closedDays: [], minimumNotice: '2 hours', defaultDurationMinutes: 30, storeTimeZone: null, reminderMode: 'off', updatedAt: null
    })
  })
})
test('availability dates are formatted independently of the customer time zone', () => {
  assert.deepEqual(bookingAvailabilityDateOptions({
    timeZone: 'Pacific/Auckland', durationMinutes: 60,
    days: [
      { date: '2027-01-04', available: true, reason: '', times: [{ time: '10:00', available: true }] },
      { date: '2027-01-05', available: false, reason: 'Closed', times: [] }
    ]
  }), [
    { value: '2027-01-04', title: 'Today', subtitle: 'Jan 4', available: true, reason: '' },
    { value: '2027-01-05', title: 'Tomorrow', subtitle: 'Jan 5', available: false, reason: 'Closed' }
  ])
  assert.deepEqual(bookingAvailabilityDateOptions(null), [])
})

test('booking time ranges preserve store local dates and legacy fallback', () => {
  const base = {
    preferredDate: '2026-12-17', preferredTime: '10:00',
    bookingStartLocal: '2026-12-17T10:00:00',
    bookingEndLocal: '2026-12-17T11:00:00', bookingTimeZone: 'Asia/Shanghai'
  }
  assert.equal(bookingTimeRangeText(base), 'Dec 17, 10:00 – 11:00 (Asia/Shanghai)')
  assert.equal(bookingTimeRangeText({ ...base, bookingEndLocal: '2026-12-18T00:30:00' }),
    'Dec 17, 10:00 – Dec 18, 00:30 (Asia/Shanghai)')
  assert.equal(bookingTimeRangeText({ ...base, bookingEndLocal: null }), 'Dec 17, 10:00')
})


test('booking settings persist edited duration and time zone without losing other settings', () => {
  const current = { ...defaultAppointmentSettings('shop'), defaultDurationMinutes: 30, storeTimeZone: 'UTC' }
  const saved = buildCloudAppointmentSettings(current, '09:00 - 17:00', {
    defaultDurationMinutes: 60, storeTimeZone: 'Asia/Shanghai', bookingWindowDays: 5, reminderMode: 'both'
  }, 123)
  assert.equal(saved.defaultDurationMinutes, 60)
  assert.equal(saved.storeTimeZone, 'Asia/Shanghai')
  assert.equal(saved.bookingWindowDays, 5)
  assert.equal(saved.reminderMode, 'both')
  assert.equal(saved.storeId, 'shop')
  assert.equal(saved.updatedAt, 123)
  assert.equal(current.defaultDurationMinutes, 30)
  const unchanged = buildCloudAppointmentSettings(saved, '09:00 - 17:00', {}, 124)
  assert.equal(unchanged.defaultDurationMinutes, 60)
  assert.equal(unchanged.storeTimeZone, 'Asia/Shanghai')
  assert.equal(unchanged.reminderMode, 'both')
})


test('employee booking settings can be enabled and disabled without changing other settings @BOOKSET-03', () => {
  const initial = defaultAppointmentSettings('store-1')
  const enabled = buildCloudAppointmentSettings(initial, '09:00 - 17:00', { employeeBookingEnabled: true }, 1)
  assert.equal(enabled.employeeBookingEnabled, true)
  assert.equal(enabled.storeId, initial.storeId)
  const disabled = buildCloudAppointmentSettings(enabled, '09:00 - 17:00', { employeeBookingEnabled: false }, 2)
  assert.equal(disabled.employeeBookingEnabled, false)
})

test('customer cancellation and refund deadlines are independent @MYBOOK-03', () => {
  const booking: CloudAppointmentRequest = {
    id: 'b', storeId: 's', clientId: 'c', customerName: '', customerContact: '', serviceTitle: '',
    preferredDate: '2026-12-20', preferredTime: '15:00', bookingStartLocal: '2026-12-20T15:00:00',
    bookingTimeZone: 'Asia/Shanghai', note: '', sourceDishId: null, sourcePriceSnapshot: null,
    sourceImageUrlSnapshot: null, sourceCategorySnapshot: null, sourceRecommendedSnapshot: false,
    status: 'confirmed', cancelledBy: null, cancelledAt: null, createdAt: null,
    deposit: { state: 'paid', amountMinor: 1000, refundedMinor: 0, currency: 'usd', cancelNoticeHours: 24 }
  }
  const start = Date.parse('2026-12-20T07:00:00Z')
  assert.equal(bookingStartMillis(booking), start)
  assert.equal(canCancelCustomerBooking(booking, start - 1), true)
  assert.equal(canCancelCustomerBooking(booking, start), false)
  assert.equal(canCancelCustomerBooking({ ...booking, status: 'completed' }, start - 1), false)
  assert.equal(canCancelCustomerBooking({ ...booking, status: 'cancelled' }, start - 1), false)
  assert.equal(canCancelCustomerBooking({ ...booking, bookingTimeZone: 'Invalid/Zone' }, start - 1), false)
  assert.match(customerCancellationMessage(booking, start - 86400000), /full refund/)
  assert.match(customerCancellationMessage(booking, start - 86400000 + 1), /may be retained/)
})

test('reschedule previews use the saved notice and the new local time', () => {
  const now = Date.parse('2030-01-03T03:00:00Z')
  const early = bookingRescheduleRefundPreview('2030-01-04', '10:00', 'Asia/Shanghai', 24, now)
  const later = bookingRescheduleRefundPreview('2030-01-08', '12:00', 'Asia/Shanghai', 24, now)
  assert.match(early!.text, /3 Jan 2030, 10:00.*Asia\/Shanghai/)
  assert.equal(early!.passed, true)
  assert.match(later!.text, /7 Jan 2030, 12:00/)
  assert.equal(later!.passed, false)
  assert.equal(bookingRescheduleRefundPreview('2030-01-04', '10:00', 'UTC', null, now), null)
  assert.equal(bookingRescheduleRefundPreview('2030-01-04', '10:00', 'Invalid/Zone', 24, now), null)
  assert.equal(bookingRescheduleRefundPreview('2030-01-04', '', 'UTC', 24, now), null)
})

test('refund deadlines use PostgreSQL timezone rules across daylight saving transitions', () => {
  const start = (preferredDate: string, preferredTime: string) => bookingStartMillis({
    bookingStartLocal: null, bookingTimeZone: 'America/New_York', preferredDate, preferredTime
  })
  assert.equal(start('2025-11-02', '01:30'), Date.parse('2025-11-02T06:30:00Z'))
  assert.equal(start('2025-03-09', '02:30'), Date.parse('2025-03-09T07:30:00Z'))
})

test('appointment status and service filters intersect and distinguish customer cancellations', () => {
  const card = { statusLabel: 'Cancelled', cancelledBy: 'customer', serviceTitle: 'Haircut' }
  assert.equal(matchesAppointmentStatusAndService(card, 'Cancelled by customer', 'Haircut'), true)
  assert.equal(matchesAppointmentStatusAndService(card, 'Cancelled', 'Haircut'), false)
  assert.equal(matchesAppointmentStatusAndService({ ...card, cancelledBy: 'merchant' }, 'Cancelled', 'Haircut'), true)
  assert.equal(matchesAppointmentStatusAndService(card, 'All', 'Facial'), false)
  assert.equal(matchesAppointmentStatusAndService({ ...card, statusLabel: 'Pending' }, 'Confirmed', 'All'), false)
})
