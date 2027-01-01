import { MERCHANT_NO_SHOW_GRACE_MS } from './merchantBookingStatusPolicy'
import type {
  CloudAppointmentFilterRow,
  CloudAppointmentRequest,
  CloudAppointmentSettings
} from '../showcaseCloudRepository'
import type {
  ShowcaseAppointmentCard,
  ShowcaseAppointmentProductCard
} from '@/contracts/showcase-ui/booking'
import type { ShowcaseChatAppointmentShare } from '@/contracts/showcase-ui/chat'
import {
  appointmentStatusAlertKey,
  appointmentsStatusFromCloud,
  canCustomerCancelAppointmentStatus,
  getDishTitle,
  isCustomerBookingAlertStatus,
  normalizeStringList,
  type DemoDish
} from '../showcaseModels'
import {
  buildDishPriceTextSnapshot,
  getCatalogEntityById,
  type ShowcaseDishPriceTextSnapshot
} from '../catalog/showcaseCatalogDomain'
import {
  appointmentDetailTimeText,
  formatShowcaseDateTime,
  normalizeAppointmentAvailableHoursText,
  normalizeAppointmentBookingWindowDays,
  normalizeAppointmentClosedDays,
  normalizeAppointmentMinimumNotice,
  normalizeAppointmentSlotIntervalMinutes
} from '../showcaseDateTime'
import { createRemoteOnlyShowcaseImageVariants, selectDishImageUrl } from '../showcaseImageVariants'

export function withAppointmentStatus(
  items: CloudAppointmentRequest[],
  appointmentId: string,
  status: string,
  actor: 'merchant' | 'customer',
  cancelledAt: number | null
): CloudAppointmentRequest[] {
  return items.map(item => {
    if (item.id !== appointmentId) return item

    return {
      ...item,
      status,
      cancelledBy: status === 'cancelled' ? actor : null,
      cancelledAt: status === 'cancelled' ? cancelledAt : null
    }
  })
}

export function sortedAppointmentsForStorage(items: CloudAppointmentRequest[]): CloudAppointmentRequest[] {
  return items.slice().sort((left, right) => {
    return (right.createdAt || 0) - (left.createdAt || 0)
  })
}

export function pendingAppointmentCount(
  items: ReadonlyArray<CloudAppointmentRequest | ShowcaseAppointmentCard>,
  today: string
): number {
  return items.filter(item => {
    return item.preferredDate >= today &&
      ('statusLabel' in item ? item.statusLabel : appointmentsStatusFromCloud(item.status)) === 'Pending'
  }).length
}

export function customerAppointmentAlertKeys(cards: ShowcaseAppointmentCard[]): string[] {
  return cards
    .filter(item => isCustomerBookingAlertStatus(item.statusLabel))
    .map(item => appointmentStatusAlertKey(item.id, item.statusLabel))
    .filter(Boolean)
}

export function activeDishForAppointment(
  sourceDishId: string | null,
  entities: Record<string, DemoDish>,
  selectedDish: DemoDish | null
): DemoDish | null {
  return sourceDishId ? getCatalogEntityById(entities, sourceDishId) : selectedDish || null
}

export function missingAppointmentDishIds(
  requests: CloudAppointmentRequest[],
  dishes: DemoDish[],
  linked: Record<string, DemoDish>
): string[] {
  const ids = normalizeStringList(requests.map(item => item.sourceDishId))
  if (!ids.length) return []

  const loadedIds = new Set([...dishes.map(item => item.id), ...Object.keys(linked)])
  return ids.filter(id => !loadedIds.has(id))
}

export function mergeAppointmentLinkedDishes(
  current: Record<string, DemoDish>,
  fetchedItems: DemoDish[]
): Record<string, DemoDish> {
  const next = { ...current }
  fetchedItems.forEach(item => {
    if (item.id) next[item.id] = item
  })
  return next
}

export function appointmentProductFromDish(dish: DemoDish | null): ShowcaseAppointmentProductCard | null {
  if (!dish) return null

  return {
    dishId: dish.id,
    title: getDishTitle(dish),
    ...buildDishPriceTextSnapshot(dish),
    imageUrl: selectDishImageUrl(dish, 'list'),
    imageVariants: dish.imageVariants ?? null,
    categoryText: dish.category || null,
    isRecommended: Boolean(dish.isRecommended)
  }
}

export function buildAppointmentCards(
  requests: CloudAppointmentRequest[],
  entities: Record<string, DemoDish>,
  toCard: (item: CloudAppointmentRequest, dish: DemoDish | null) => ShowcaseAppointmentCard
): ShowcaseAppointmentCard[] {
  return requests.map(item => toCard(item, getCatalogEntityById(entities, item.sourceDishId)))
}

export function indexAppointmentCards(cards: ShowcaseAppointmentCard[]): Map<string, ShowcaseAppointmentCard> {
  const result = new Map<string, ShowcaseAppointmentCard>()
  cards.forEach(item => {
    const id = item.id.trim()
    if (id) result.set(id, item)
  })
  return result
}

export function appointmentCardsForClient(
  cards: ShowcaseAppointmentCard[],
  requests: CloudAppointmentRequest[],
  clientId: string
): ShowcaseAppointmentCard[] {
  const currentClientId = clientId.trim()
  if (!currentClientId) return []

  const ids = new Set(
    requests
      .filter(item => item.clientId.trim() === currentClientId)
      .map(item => item.id.trim())
      .filter(Boolean)
  )

  return ids.size ? cards.filter(item => ids.has(item.id.trim())) : []
}

function appointmentShareStatusLabelFromCard(item: ShowcaseAppointmentCard): string {
  const status = String(item.statusLabel || '').trim() || 'Pending'
  const cancelledBy = String(item.cancelledBy || '').trim().toLowerCase()

  if (status === 'Cancelled' && cancelledBy === 'customer') {
    return 'Cancelled by customer'
  }

  return status
}

export function buildPendingAppointmentFromCard(item: ShowcaseAppointmentCard): ShowcaseChatAppointmentShare {
  const linkedItemAvailable = Boolean(item.itemAvailable && item.sourceDishId)

  return {
    appointmentId: item.id,
    title: item.serviceTitle || 'General appointment',
    preferredDate: item.preferredDate,
    preferredTime: item.preferredTime,
    statusLabel: appointmentShareStatusLabelFromCard(item),
    cancelledBy: item.cancelledBy,
    cancelledAt: item.cancelledAt,
    imageUrl: item.imageUrl,
    imageVariants: item.imageVariants ?? createRemoteOnlyShowcaseImageVariants(item.imageUrl),
    customerName: item.customerName || 'Customer',
    customerContact: item.customerContact || '',
    note: item.note || '',
    sourceDishId: item.sourceDishId,
    priceText: item.priceText,
    originalPriceText: item.originalPriceText,
    discountPriceText: item.discountPriceText,
    categoryText: item.categoryText,
    itemAvailable: linkedItemAvailable,
    createdAtText: item.createdAtText
  }
}

export function hydrateChatAppointmentShareFromCard(
  appointment: ShowcaseChatAppointmentShare,
  appointmentCardsById: ReadonlyMap<string, ShowcaseAppointmentCard>
): ShowcaseChatAppointmentShare {
  const appointmentId = appointment.appointmentId.trim()
  const card = appointmentId ? appointmentCardsById.get(appointmentId) || null : null

  if (!card) return appointment

  const linkedItemAvailable = Boolean(card.itemAvailable && card.sourceDishId)

  return {
    ...appointment,
    title: card.serviceTitle || appointment.title || 'General appointment',
    preferredDate: card.preferredDate || appointment.preferredDate,
    preferredTime: card.preferredTime || appointment.preferredTime,
    statusLabel: appointmentShareStatusLabelFromCard(card),
    cancelledBy: card.cancelledBy,
    cancelledAt: card.cancelledAt,
    imageUrl: card.imageUrl || appointment.imageUrl,
    imageVariants: card.imageVariants ?? appointment.imageVariants ?? createRemoteOnlyShowcaseImageVariants(card.imageUrl || appointment.imageUrl),
    customerName: card.customerName || appointment.customerName || 'Customer',
    customerContact: card.customerContact || appointment.customerContact || '',
    note: card.note || appointment.note || '',
    sourceDishId: card.sourceDishId || appointment.sourceDishId,
    priceText: card.priceText || appointment.priceText,
    originalPriceText: card.originalPriceText || appointment.originalPriceText,
    discountPriceText: card.discountPriceText || appointment.discountPriceText,
    categoryText: card.categoryText || appointment.categoryText,
    itemAvailable: linkedItemAvailable,
    createdAtText: card.createdAtText || appointment.createdAtText
  }
}

// Older shares can retain a product ID without an image snapshot. Recover only
// the image, leaving the shared appointment's status and other fields intact.
export function hydrateChatAppointmentImageFromDish(
  appointment: ShowcaseChatAppointmentShare,
  dish: DemoDish | null
): ShowcaseChatAppointmentShare {
  if (appointment.imageUrl?.trim() || !dish || dish.id !== appointment.sourceDishId?.trim()) return appointment
  const imageUrl = selectDishImageUrl(dish, 'list')
  if (!imageUrl) return appointment
  return { ...appointment, imageUrl, imageVariants: dish.imageVariants ?? createRemoteOnlyShowcaseImageVariants(imageUrl) }
}

export function adminAppointmentStatusFilterForPushType(pushTypeInput?: string | null): string {
  const pushType = String(pushTypeInput || '').trim().toLowerCase()

  if (pushType === 'appointment_cancelled') {
    return 'Cancelled by customer'
  }

  return 'Pending'
}

export function customerAppointmentStatusFilterForPush(input: {
  pushType?: string | null
  appointmentStatus?: string | null
}): string {
  const pushType = String(input.pushType || '').trim().toLowerCase()
  const status = String(input.appointmentStatus || '').trim()

  if (pushType === 'appointment_created') {
    return 'Pending'
  }

  if (pushType === 'appointment_cancelled') {
    return 'Cancelled by customer'
  }

  if (pushType === 'appointment_status' && status) {
    return appointmentsStatusFromCloud(status)
  }

  return 'All'
}

export function matchesAppointmentStatusAndService(
  item: Pick<ShowcaseAppointmentCard, 'statusLabel' | 'cancelledBy' | 'serviceTitle'>,
  status: string, service: string
): boolean {
  const selectedStatus = status.trim() || 'All'
  const selectedService = service.trim() || 'All'
  const statusKey = selectedStatus.toLowerCase()
  if (selectedService !== 'All' && (item.serviceTitle?.trim() || 'General appointment') !== selectedService) return false
  if (statusKey === 'all') return true
  if (statusKey === 'cancelled' || statusKey === 'cancelled by customer') {
    return String(item.statusLabel || '').trim().toLowerCase() === 'cancelled' &&
      (String(item.cancelledBy || '').trim().toLowerCase() === 'customer') === (statusKey === 'cancelled by customer')
  }
  return item.statusLabel === selectedStatus
}

export function filterAppointmentCards(
  cards: ShowcaseAppointmentCard[],
  filters: {
    audience: 'merchant' | 'customer'
    date: string
    historyDate?: string | null
    status: string
    service: string
    today: string
  }
): ShowcaseAppointmentCard[] {
  const merchant = filters.audience === 'merchant'
  const historyDate = merchant ? filters.historyDate?.trim() || '' : ''
  const selectedDate = historyDate || filters.date.trim() || 'All'
  const selectedStatus = filters.status.trim() || 'All'
  const selectedService = filters.service.trim() || 'All'
  const statusKey = selectedStatus.toLowerCase()
  const customerHistory = !merchant && selectedDate === 'History'
  const newestFirst = merchant
    ? ['cancelled', 'cancelled by customer', 'completed', 'no-show'].includes(statusKey)
    : customerHistory

  return cards
    .filter(item => {
      if (historyDate) return item.preferredDate === historyDate
      if (customerHistory) return item.preferredDate < filters.today
      if (selectedDate === 'All') return item.preferredDate >= filters.today
      return item.preferredDate === selectedDate
    })
    .filter(item => matchesAppointmentStatusAndService(item, selectedStatus, selectedService))
    .sort((left, right) => {
      if (newestFirst) {
        return right.preferredDate.localeCompare(left.preferredDate) ||
          right.preferredTime.localeCompare(left.preferredTime) ||
          right.createdAtText.localeCompare(left.createdAtText)
      }

      const leftRank = left.statusLabel === 'Pending' ? 0 : 1
      const rightRank = right.statusLabel === 'Pending' ? 0 : 1
      return leftRank - rightRank ||
        left.preferredDate.localeCompare(right.preferredDate) ||
        left.preferredTime.localeCompare(right.preferredTime) ||
        right.createdAtText.localeCompare(left.createdAtText)
    })
}

export function appointmentRuleSummary(
  appointmentsEnabled: boolean,
  appointmentSettings: CloudAppointmentSettings
): string {
  if (!appointmentsEnabled) {
    return 'Booking unavailable'
  }

  const availableStartTime = appointmentSettings.availableStartTime.trim() || '09:00'
  const availableEndTime = appointmentSettings.availableEndTime.trim() || '18:00'
  const minimumNotice = appointmentSettings.minimumNotice.trim()
  const minimumNoticeText = !minimumNotice || minimumNotice.toLowerCase() === 'no notice'
    ? 'Book anytime'
    : `Book ${minimumNotice} ahead`

  return `Open for booking · ${availableStartTime}-${availableEndTime} · ${minimumNoticeText}`
}

export function appointmentFilterRowMatchesStatus(
  row: CloudAppointmentFilterRow,
  statusFilterInput: string
): boolean {
  const statusFilter = String(statusFilterInput || '').trim() || 'All'
  const rowStatus = appointmentsStatusFromCloud(row.status)
  const rowCancelledBy = String(row.cancelledBy || '').trim().toLowerCase()

  if (statusFilter === 'All') return true

  if (statusFilter === 'Cancelled by customer') {
    return rowStatus === 'Cancelled' && rowCancelledBy === 'customer'
  }

  if (statusFilter === 'Cancelled') {
    return rowStatus === 'Cancelled' && rowCancelledBy !== 'customer'
  }

  return rowStatus === statusFilter
}

export function appointmentFilterRowMatchesService(
  row: CloudAppointmentFilterRow,
  serviceFilterInput: string
): boolean {
  const serviceFilter = String(serviceFilterInput || '').trim() || 'All'
  const rowService = row.serviceTitle.trim() || 'General appointment'

  return serviceFilter === 'All' || rowService === serviceFilter
}

export function encodeAppointmentPriceSnapshotFromDish(dish: DemoDish): string {
  const priceSnapshot = buildDishPriceTextSnapshot(dish)

  return JSON.stringify({
    priceText: priceSnapshot.priceText,
    originalPriceText: priceSnapshot.originalPriceText,
    discountPriceText: priceSnapshot.discountPriceText
  })
}

export function decodeAppointmentPriceSnapshot(value: string | null | undefined): ShowcaseDishPriceTextSnapshot {
  const raw = String(value || '').trim()

  if (!raw) {
    return {
      priceText: '',
      originalPriceText: null,
      discountPriceText: null
    }
  }

  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Partial<ShowcaseDishPriceTextSnapshot>
      const priceText = String(parsed.priceText || '').trim()
      const originalPriceText = String(parsed.originalPriceText || '').trim() || priceText || null
      const discountPriceText = String(parsed.discountPriceText || '').trim() || null

      return {
        priceText,
        originalPriceText,
        discountPriceText
      }
    } catch {
      return {
        priceText: raw,
        originalPriceText: raw,
        discountPriceText: null
      }
    }
  }

  return {
    priceText: raw,
    originalPriceText: raw,
    discountPriceText: null
  }
}

export function bookingTimeRangeText(item: Pick<CloudAppointmentRequest, 'bookingStartLocal' | 'bookingEndLocal' | 'bookingTimeZone' | 'preferredDate' | 'preferredTime'>): string {
  const start = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(item.bookingStartLocal || '')
  const end = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(item.bookingEndLocal || '')
  if (!start || !end) return appointmentDetailTimeText(item.preferredDate, item.preferredTime)
  const endText = start[1] === end[1] ? end[2] : appointmentDetailTimeText(end[1], end[2])
  const zone = item.bookingTimeZone?.trim()
  return `${appointmentDetailTimeText(start[1], start[2])} – ${endText}${zone ? ` (${zone})` : ''}`
}

export function bookingStartMillis(item: Pick<CloudAppointmentRequest, 'bookingStartLocal' | 'bookingTimeZone' | 'preferredDate' | 'preferredTime'>): number | null {
  const local = (item.bookingStartLocal || item.preferredDate + 'T' + item.preferredTime).replace(' ', 'T')
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(local)
  if (!match) return null
  const [, y, m, d, h, min, sec = '00'] = match
  const target = Date.UTC(+y, +m - 1, +d, +h, +min, +sec)
  if (!Number.isFinite(target)) return null
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: item.bookingTimeZone?.trim() || 'UTC', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    })
    const localMillis = (instant: number) => {
      const parts = Object.fromEntries(formatter.formatToParts(instant).map(p => [p.type, p.value]))
      return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
    }
    // Match PostgreSQL's later instant for ambiguous or skipped local times at DST transitions.
    const candidates = [-36, 0, 36].map(hours => {
      const probe = target + hours * 3600000
      return target - (localMillis(probe) - probe)
    })
    const exact = candidates.filter(instant => localMillis(instant) === target)
    return Math.max(...(exact.length ? exact : candidates))
  } catch { return null }
}

export function canCancelCustomerBooking(item: CloudAppointmentRequest, now = Date.now()): boolean {
  const start = bookingStartMillis(item)
  return ['pending', 'confirmed'].includes(item.status.trim().toLowerCase()) && item.cancelledBy !== 'customer' && start != null && now < start
}

export function customerCancellationMessage(item: CloudAppointmentRequest, now = Date.now()): string {
  if (!item.deposit || item.deposit.state !== 'paid') return 'Cancel this booking? Any applicable refund is confirmed by the server.'
  const start = bookingStartMillis(item)
  const hours = item.deposit.cancelNoticeHours
  if (start == null || hours == null) return 'Your deposit refund eligibility will be confirmed by the server.'
  return now <= start - hours * 3600000
    ? 'Your deposit is eligible for a full refund under the cancellation policy.'
    : 'The full-refund deadline has passed. Your deposit may be retained if you cancel.'
}

function bookingRefundDeadline(start: number | null, hours: number, zone: string, now: number): { text: string; passed: boolean } | null {
  if (start == null) return null
  try {
    const instant = start - hours * 3600000
    const deadline = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).format(instant)
    return { text: `Full-refund deadline: ${deadline} (${zone})`, passed: now > instant }
  } catch { return null }
}

export function bookingRescheduleRefundPreview(date: string, time: string, zone: string, hours: number | null, now = Date.now()) {
  if (!date || !time || hours == null) return null
  const start = bookingStartMillis({ bookingStartLocal: null, bookingTimeZone: zone, preferredDate: date, preferredTime: time })
  return bookingRefundDeadline(start, hours, zone, now)
}

export function bookingDepositRefundSnapshot(item: CloudAppointmentRequest): { policy: string; deadline?: string } | null {
  const hours = item.deposit?.cancelNoticeHours
  if (!item.deposit || hours == null) return null
  const policy = hours === 0 ? 'Full refund before the appointment starts.'
    : `Full refund with at least ${hours}h notice.`
  const deadline = bookingRefundDeadline(bookingStartMillis(item), hours, item.bookingTimeZone?.trim() || 'UTC', Date.now())
  return deadline ? { policy, deadline: deadline.text } : { policy }
}

export function cloudAppointmentToUi(item: CloudAppointmentRequest, dish: DemoDish | null = null): ShowcaseAppointmentCard {
  const sourceDishId = String(item.sourceDishId || '').trim()
  const hasLinkedDish = Boolean(sourceDishId)
  const itemAvailable = hasLinkedDish
    ? Boolean(dish && !dish.isSoldOut && !dish.isHidden)
    : true

  const dishPriceSnapshot = dish ? buildDishPriceTextSnapshot(dish) : null
  const storedPriceSnapshot = decodeAppointmentPriceSnapshot(item.sourcePriceSnapshot)
  const snapshotImageUrl = String(item.sourceImageUrlSnapshot || '').trim()
  const snapshotCategory = String(item.sourceCategorySnapshot || '').trim()
  const refundSnapshot = bookingDepositRefundSnapshot(item)
  const startMs = bookingStartMillis(item)

  return {
    id: item.id,
    ...(item.deposit ? { deposit: item.deposit } : {}),
    ...(item.depositStatusUnavailable ? { depositStatusUnavailable: true } : {}),
    ...(item.employeeId ? { employeeId: item.employeeId } : {}),
    ...(item.employeeName === undefined ? {} : { employeeName: item.employeeName }),
    ...(item.updatedAt ? { updatedAt: item.updatedAt } : {}),
    customerName: item.customerName,
    customerContact: item.customerContact,
    serviceTitle: item.serviceTitle,
    preferredDate: item.preferredDate,
    preferredTime: item.preferredTime,
    timeRangeText: bookingTimeRangeText(item),
    note: item.note,
    statusLabel: appointmentsStatusFromCloud(item.status),
    cancelledBy: item.cancelledBy,
    cancelledAt: item.cancelledAt,
    canCancelByCustomer: !item.depositStatusUnavailable && (item.deposit?.state === 'awaiting' || canCancelCustomerBooking(item)),
    customerCancelStartMs: startMs,
    bookingStartMs: startMs,
    noShowAvailableAt: startMs === null ? null : startMs + MERCHANT_NO_SHOW_GRACE_MS,
    customerCancelMessage: customerCancellationMessage(item),
    ...(refundSnapshot ? { depositRefundPolicyText: refundSnapshot.policy, depositRefundDeadlineText: refundSnapshot.deadline } : {}),
    ...(!item.depositStatusUnavailable && ['pending', 'confirmed'].includes(item.status.toLowerCase()) && item.updatedAt &&
      (!item.deposit || item.deposit.state === 'paid') ? { canReschedule: true } : {}),
    createdAtText: formatShowcaseDateTime(item.createdAt) || 'Just now',
    imageUrl: dish ? selectDishImageUrl(dish, 'list') || snapshotImageUrl || null : snapshotImageUrl || null,
    imageVariants: dish?.imageVariants ?? createRemoteOnlyShowcaseImageVariants(snapshotImageUrl),
    sourceDishId: item.sourceDishId,
    priceText: dishPriceSnapshot?.priceText || storedPriceSnapshot.priceText || null,
    originalPriceText: dishPriceSnapshot?.originalPriceText || storedPriceSnapshot.originalPriceText,
    discountPriceText: dishPriceSnapshot?.discountPriceText || storedPriceSnapshot.discountPriceText,
    categoryText: dish?.category || snapshotCategory || null,
    isRecommended: dish ? Boolean(dish.isRecommended) : Boolean(item.sourceRecommendedSnapshot),
    itemAvailable
  }
}

export function appointmentToCard(item: CloudAppointmentRequest, dish: DemoDish | null = null): ShowcaseAppointmentCard {
  return cloudAppointmentToUi(item, dish)
}

export function buildCloudAppointmentSettings(
  current: CloudAppointmentSettings,
  availableHoursText: string,
  overrides: Partial<CloudAppointmentSettings>,
  updatedAt: number
): CloudAppointmentSettings {
  const normalizedHours = normalizeAppointmentAvailableHoursText(
    overrides.availableStartTime && overrides.availableEndTime
      ? `${overrides.availableStartTime} - ${overrides.availableEndTime}`
      : availableHoursText
  )

  return {
    ...current,
    storeId: current.storeId,
    enabled: Boolean(overrides.enabled ?? current.enabled),
    bookingWindowDays: normalizeAppointmentBookingWindowDays(
      Number(overrides.bookingWindowDays ?? current.bookingWindowDays)
    ),
    availableStartTime: String(overrides.availableStartTime || normalizedHours.start),
    availableEndTime: String(overrides.availableEndTime || normalizedHours.end),
    ...(overrides.breakStartTime === undefined ? {} : { breakStartTime: overrides.breakStartTime }),
    ...(overrides.breakEndTime === undefined ? {} : { breakEndTime: overrides.breakEndTime }),
    slotIntervalMinutes: normalizeAppointmentSlotIntervalMinutes(
      Number(overrides.slotIntervalMinutes ?? current.slotIntervalMinutes)
    ),
    closedDays: normalizeAppointmentClosedDays(
      Array.isArray(overrides.closedDays) ? overrides.closedDays : current.closedDays
    ),
    minimumNotice: normalizeAppointmentMinimumNotice(String(overrides.minimumNotice ?? current.minimumNotice)),
    ...(overrides.defaultDurationMinutes === undefined ? {} : { defaultDurationMinutes: overrides.defaultDurationMinutes }),
    ...(overrides.storeTimeZone === undefined ? {} : { storeTimeZone: overrides.storeTimeZone }),
    ...(overrides.employeeBookingEnabled === undefined ? {} : { employeeBookingEnabled: overrides.employeeBookingEnabled }),
    ...(overrides.reminderMode === undefined ? {} : { reminderMode: overrides.reminderMode }),
    updatedAt
  }
}

export function defaultAppointmentSettings(storeId: string): CloudAppointmentSettings {
  return {
    storeId,
    enabled: true,
    bookingWindowDays: 7,
    availableStartTime: '09:00',
    availableEndTime: '17:00',
    slotIntervalMinutes: 30,
    closedDays: [],
    minimumNotice: '2 hours',
    defaultDurationMinutes: 30,
    storeTimeZone: null,
    reminderMode: 'off',
    updatedAt: null
  }
}
