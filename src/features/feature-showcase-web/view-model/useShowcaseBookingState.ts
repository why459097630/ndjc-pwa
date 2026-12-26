'use client'

import { type ShowcaseAppointmentsUiState, type ShowcaseAppointmentProductCard, type ShowcaseAppointmentDateOption, type ShowcaseCustomerBookingsUiState, type ShowcaseAdminAppointmentsUiState } from '../showcaseUiContract'
import { pageStateForUi } from './showcaseViewModelUtils'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { getDishTitle, type DemoDish } from '../showcaseModels'
import {
  type CloudBookingAvailability,
  type CloudAppointmentFilterRow,
  type CloudAppointmentRequest,
  type CloudAppointmentSettings,
  type ShowcaseCloudRepository
} from '../showcaseCloudRepository'
import {
  SHOWCASE_PAGE_SIZE
} from '../showcaseCloudConfig'
import type {
  ShowcaseAppointmentCard
} from '../showcaseUiContract'
import {
  type ShowcasePaginationRuntimeState,
  normalizeStoreId,
  readJson,
  writeJson,
  loadAppointmentsFromStorage,
  loadCachedAppointmentSettings,
  appointmentLocalDateKey,
  customerAppointmentTimeOptionsForDate,
  buildAppointmentDateOptions
} from './showcaseViewModelUtils'
import {
  appointmentCardsForClient,
  appointmentToCard,
  bookingRescheduleRefundPreview,
  buildAppointmentCards,
  defaultAppointmentSettings,
  indexAppointmentCards,
  mergeAppointmentLinkedDishes,
  missingAppointmentDishIds,
  pendingAppointmentCount
} from '../booking/showcaseBookingDomain'
import { bookingAvailabilityDateOptions } from '../showcaseDateTime'
import { useShowcaseBookingAvailability } from './useShowcaseBookingAvailability'
import { ShowcaseReadCache, showcaseReadKey } from './showcaseReadCache'
import type { ShowcaseUiState } from '../ui-wiring/showcaseUiState'
import type { ShowcaseRescheduleUiState } from '../showcaseUiContract'

export type ShowcaseRescheduleDraft = {
  bookingId: string
  storeId: string
  clientId: string
  expectedUpdatedAt: string
  cancelNoticeHours: number | null
  employeeId: string | null
  date: string
  time: string
}

function bookingsEntryDotVisibleStorageKey(storeId: string, clientId: string): string {
  return `ndjc_showcase_bookings_entry_dot_${normalizeStoreId(storeId)}_${clientId.trim()}`
}

function loadBookingsEntryDotVisibleLocally(storeId: string, clientId: string): boolean {
  const normalizedClientId = clientId.trim()

  if (!normalizedClientId) return false

  return readJson<boolean>(bookingsEntryDotVisibleStorageKey(storeId, normalizedClientId), false) === true
}

function saveBookingsEntryDotVisibleLocally(storeId: string, clientId: string, visible: boolean): void {
  const normalizedClientId = clientId.trim()

  if (!normalizedClientId) return

  writeJson(bookingsEntryDotVisibleStorageKey(storeId, normalizedClientId), visible)
}

function adminPendingAppointmentCountStorageKey(storeId: string): string {
  return `ndjc_showcase_admin_pending_appointment_count_${normalizeStoreId(storeId)}`
}

function loadAdminPendingAppointmentCountLocally(storeId: string): number {
  const value = readJson<number>(adminPendingAppointmentCountStorageKey(storeId), 0)

  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function saveAdminPendingAppointmentCountLocally(storeId: string, count: number): void {
  const safeCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0

  writeJson(adminPendingAppointmentCountStorageKey(storeId), safeCount)
}

export function useShowcaseBookingState(
  storeId: string,
  clientId: string,
  defaultUiState: ShowcaseUiState,
  dishes: DemoDish[],
  dishEntitiesById: Record<string, DemoDish>,
  repository: ShowcaseCloudRepository,
  mergeDishEntities: (items: DemoDish[]) => void,
  bookingScreenOpen: boolean,
  detailDishId: string | null
) {
  const [appointmentSettings, setAppointmentSettings] = useState<CloudAppointmentSettings>(
    () => loadCachedAppointmentSettings(storeId) || defaultAppointmentSettings(storeId))
  const settingsStoreRef = useRef(storeId)
  const [appointmentsEnabled, setAppointmentsEnabled] = useState(() => appointmentSettings.enabled)

  const [appointmentRequests, setAppointmentRequests] = useState<CloudAppointmentRequest[]>([])

  const [adminPendingAppointmentCountSnapshot, setAdminPendingAppointmentCountSnapshot] = useState(() => {
    return loadAdminPendingAppointmentCountLocally(storeId)
  })

  const [adminAppointmentFilterRows, setAdminAppointmentFilterRows] = useState<CloudAppointmentFilterRow[]>([])

  const [customerAppointmentFilterRows, setCustomerAppointmentFilterRows] = useState<CloudAppointmentFilterRow[]>([])

  const [appointmentLinkedDishesById, setAppointmentLinkedDishesById] = useState<Record<string, DemoDish>>({})

  const [appointmentSourceDishId, setAppointmentSourceDishId] = useState<string | null>(defaultUiState.appointmentSourceDishId)

  const [appointmentServiceDraft, setAppointmentServiceDraft] = useState(defaultUiState.appointmentServiceDraft)

  const [appointmentNameDraft, setAppointmentNameDraft] = useState(defaultUiState.appointmentNameDraft)

  const [appointmentContactDraft, setAppointmentContactDraft] = useState(defaultUiState.appointmentContactDraft)

  const [appointmentDateDraft, setAppointmentDateDraft] = useState(defaultUiState.appointmentDateDraft)

  const [appointmentTimeDraft, setAppointmentTimeDraft] = useState(defaultUiState.appointmentTimeDraft)

  const [appointmentNoteDraft, setAppointmentNoteDraft] = useState(defaultUiState.appointmentNoteDraft)

  const [appointmentError, setAppointmentError] = useState<string | null>(defaultUiState.appointmentError)

  const [appointmentSuccess, setAppointmentSuccess] = useState<string | null>(defaultUiState.appointmentSuccess)

  const [appointmentsRefreshing, setAppointmentsRefreshing] = useState(defaultUiState.appointmentsRefreshing)

  const [appointmentStatusSubmittingId, setAppointmentStatusSubmittingId] = useState<string | null>(null)

  const [appointmentSettingsSubmitting, setAppointmentSettingsSubmitting] = useState(false)

  const [appointmentBookingWindowDays, setAppointmentBookingWindowDays] = useState(appointmentSettings.bookingWindowDays)

  const [appointmentAvailableHoursText, setAppointmentAvailableHoursText] = useState(`${appointmentSettings.availableStartTime} - ${appointmentSettings.availableEndTime}`)

  const [appointmentSlotIntervalMinutes, setAppointmentSlotIntervalMinutes] = useState(appointmentSettings.slotIntervalMinutes)

  const [appointmentClosedDays, setAppointmentClosedDays] = useState<string[]>(appointmentSettings.closedDays)

  const [appointmentMinimumNotice, setAppointmentMinimumNotice] = useState(appointmentSettings.minimumNotice)

  useEffect(() => {
    if (settingsStoreRef.current === storeId) return
    settingsStoreRef.current = storeId
    const settings = loadCachedAppointmentSettings(storeId) || defaultAppointmentSettings(storeId)
    setAppointmentSettings(settings)
    setAppointmentsEnabled(settings.enabled)
    setAppointmentBookingWindowDays(settings.bookingWindowDays)
    setAppointmentAvailableHoursText(`${settings.availableStartTime} - ${settings.availableEndTime}`)
    setAppointmentSlotIntervalMinutes(settings.slotIntervalMinutes)
    setAppointmentClosedDays(settings.closedDays)
    setAppointmentMinimumNotice(settings.minimumNotice)
  }, [storeId])

  const [appointmentAdminDateFilter, setAppointmentAdminDateFilter] = useState(defaultUiState.appointmentAdminDateFilter)

  const [appointmentAdminStatusFilter, setAppointmentAdminStatusFilter] = useState(defaultUiState.appointmentAdminStatusFilter)

  const [appointmentAdminServiceFilter, setAppointmentAdminServiceFilter] = useState(defaultUiState.appointmentAdminServiceFilter)

  const [appointmentAdminEmployeeFilter, setAppointmentAdminEmployeeFilter] = useState('all')

  const [appointmentAdminHistoryDateFilter, setAppointmentAdminHistoryDateFilter] = useState<string | null>(defaultUiState.appointmentAdminHistoryDateFilter)

  const [focusedAdminAppointmentId, setFocusedAdminAppointmentId] = useState<string | null>(null)

  const [focusedCustomerAppointmentId, setFocusedCustomerAppointmentId] = useState<string | null>(null)

  const [appointmentCustomerDateFilter, setAppointmentCustomerDateFilter] = useState(defaultUiState.appointmentCustomerDateFilter)

  const [appointmentCustomerStatusFilter, setAppointmentCustomerStatusFilter] = useState(defaultUiState.appointmentCustomerStatusFilter)

  const [appointmentCustomerServiceFilter, setAppointmentCustomerServiceFilter] = useState(defaultUiState.appointmentCustomerServiceFilter)

  const [bookingsEntryDotVisible, setBookingsEntryDotVisible] = useState(() => {
    return loadBookingsEntryDotVisibleLocally(storeId, clientId)
  })

  const [customerAppointmentsPagination, setCustomerAppointmentsPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.clientAppointments,
    hasMore: true,
    isLoadingMore: false
  })

  const [adminAppointmentsPagination, setAdminAppointmentsPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.merchantAppointments,
    hasMore: true,
    isLoadingMore: false
  })

  const [rescheduleDraft, setRescheduleDraft] = useState<ShowcaseRescheduleDraft | null>(null)
  const [rescheduleError, setRescheduleError] = useState<string | null>(null)
  const [rescheduleRevision, setRescheduleRevision] = useState(0)
  const rescheduleCache = useRef(new ShowcaseReadCache<CloudBookingAvailability>(24))
  const [rescheduleResult, setRescheduleResult] = useState<{
    key: string
    data: CloudBookingAvailability | null
    failed: boolean
  } | null>(null)
  const activeReschedule = rescheduleDraft?.storeId === storeId &&
    rescheduleDraft.clientId === clientId ? rescheduleDraft : null
  useEffect(() => {
    rescheduleCache.current.clear()
    setRescheduleResult(null)
    setRescheduleDraft(null)
    setRescheduleError(null)
  }, [storeId, clientId])
  const rescheduleKey = activeReschedule
    ? showcaseReadKey(storeId, clientId, activeReschedule.bookingId, activeReschedule.employeeId, activeReschedule.expectedUpdatedAt) : ''
  const rescheduleId = activeReschedule?.bookingId
  const rescheduleEmployeeId = activeReschedule?.employeeId
  const refreshReschedule = useCallback(() => setRescheduleRevision(value => value + 1), [])
  useEffect(() => {
    if (!rescheduleId || !rescheduleKey) return
    let active = true
    const cache = rescheduleCache.current
    const version = cache.version()
    const cached = cache.get(rescheduleKey) ?? null
    setRescheduleResult({ key: rescheduleKey, data: cached, failed: false })
    void repository.fetchRescheduleSlots({ storeId, bookingId: rescheduleId, employeeId: rescheduleEmployeeId })
      .then(data => {
        if (!active) return
        if (data) cache.set(rescheduleKey, data, version)
        setRescheduleResult({ key: rescheduleKey, data: data ?? cached, failed: !data })
      })
      .catch(() => {
        if (active) setRescheduleResult({ key: rescheduleKey, data: cached, failed: true })
      })
    return () => { active = false }
  }, [repository, storeId, clientId, rescheduleId, rescheduleEmployeeId, rescheduleKey, rescheduleRevision])
  const rescheduleAvailability = rescheduleResult?.key === rescheduleKey ? rescheduleResult : null
  const rescheduleRefund = activeReschedule && rescheduleAvailability?.data
    ? bookingRescheduleRefundPreview(activeReschedule.date, activeReschedule.time,
      rescheduleAvailability.data.timeZone, activeReschedule.cancelNoticeHours) : null
  const rescheduleTimeSlots = rescheduleAvailability?.data?.days.find(day => day.date === activeReschedule?.date)?.times || []
  const rescheduleUi: ShowcaseRescheduleUiState | null = activeReschedule ? {
    bookingId: activeReschedule.bookingId,
    date: activeReschedule.date,
    time: activeReschedule.time,
    dateOptions: bookingAvailabilityDateOptions(rescheduleAvailability?.data || null),
    timeOptions: rescheduleTimeSlots.filter(slot => slot.available).map(slot => slot.time),
    timeSlots: rescheduleTimeSlots,
    refundDeadlinePreview: rescheduleRefund?.text ?? null,
    refundDeadlinePassed: rescheduleRefund?.passed ?? false,
    message: rescheduleError || (!rescheduleAvailability ? 'Loading available times…' :
      rescheduleAvailability.failed ? 'Unable to refresh available times. Please retry.' : null),
    failed: Boolean(rescheduleAvailability?.failed),
    submitting: appointmentStatusSubmittingId === activeReschedule.bookingId
  } : null

  const [itemVerificationRevision, setItemVerificationRevision] = useState(0)
  const [itemVerification, setItemVerification] = useState<{
    key: string; status: 'available' | 'unavailable' | 'error'
  } | null>(null)
  const itemVerificationKey = JSON.stringify([storeId, appointmentSourceDishId])
  const retryBookingItem = useCallback(() => setItemVerificationRevision(value => value + 1), [])
  useEffect(() => {
    if (!bookingScreenOpen || !appointmentSourceDishId) return
    let active = true
    setItemVerification(null)
    const dishId = appointmentSourceDishId
    void repository.fetchDishesByIds(storeId, [dishId], true).then(items => {
      if (!active) return
      const current = items.find(item => item.id === dishId)
      if (!current || current.isHidden || current.isSoldOut) {
        setItemVerification({ key: itemVerificationKey, status: 'unavailable' })
        return
      }
      const previous = dishEntitiesById[dishId]
      const merged = current.bookingDepositQuote || !previous?.bookingDepositQuote
        ? current : { ...current, bookingDepositQuote: previous.bookingDepositQuote }
      mergeDishEntities([merged])
      setAppointmentServiceDraft(getDishTitle(merged).trim() || 'Selected item')
      setItemVerification({ key: itemVerificationKey, status: 'available' })
    }).catch(() => {
      if (active) setItemVerification({ key: itemVerificationKey, status: 'error' })
    })
    return () => { active = false }
    // The request uses the item snapshot for this navigation. Catalog updates do not
    // restart verification; a new navigation or explicit retry does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingScreenOpen, appointmentSourceDishId, storeId, repository, itemVerificationKey, itemVerificationRevision])
  const bookingItemStatus = !bookingScreenOpen ? 'checking' as const :
    itemVerification?.key === itemVerificationKey ? itemVerification.status : 'checking' as const

  const availability = useShowcaseBookingAvailability({
    repository, storeId, clientId, detailDishId: appointmentsEnabled ? detailDishId : null, bookingDishId: appointmentSourceDishId,
    bookingOpen: bookingScreenOpen, employeeMode: appointmentSettings.employeeBookingEnabled === true
  })
  const refreshBookingAvailability = availability.retry
  const bookingAvailability = bookingScreenOpen ? availability.data : null
  const availabilityFailed = bookingScreenOpen && availability.failed
  const availabilityMessage = availabilityFailed ? 'Unable to refresh available times. Please retry.' :
    !bookingAvailability && bookingScreenOpen ? 'Loading available times…' :
      bookingAvailability ? bookingAvailability.durationMinutes + ' min · ' + bookingAvailability.timeZone : null

  useEffect(() => {
    if (!bookingScreenOpen || !bookingAvailability || availabilityFailed || !appointmentDateDraft) return
    const day = bookingAvailability.days.find(item => item.date === appointmentDateDraft && item.available)
    if (!day) {
      setAppointmentDateDraft('')
      setAppointmentTimeDraft('')
      setAppointmentError('Selected date is no longer available. Please choose another date.')
    } else if (appointmentTimeDraft && !day.times.some(slot => slot.time === appointmentTimeDraft && slot.available)) {
      setAppointmentTimeDraft('')
      setAppointmentError('Selected time is no longer available. Please choose another time.')
    }
  }, [bookingScreenOpen, bookingAvailability, availabilityFailed, appointmentDateDraft, appointmentTimeDraft])

  const bookingDateChoices = () => bookingAvailabilityDateOptions(bookingAvailability)
  const bookingTimeChoices = (date?: string | null) =>
    bookingAvailability?.days.find(day => day.date === (date || appointmentDateDraft))?.times
      .filter(slot => slot.available).map(slot => slot.time) || []

  const appointmentDateOptions = useMemo(() => {
    return buildAppointmentDateOptions(appointmentSettings)
  }, [appointmentSettings])

  const appointmentTimeOptions = useMemo(() => {
    return customerAppointmentTimeOptionsForDate(appointmentSettings, appointmentDateDraft)
  }, [appointmentDateDraft, appointmentSettings])

  const appointmentCards = useMemo<ShowcaseAppointmentCard[]>(() => {
    return buildAppointmentCards(appointmentRequests, dishEntitiesById, appointmentToCard)
  }, [appointmentRequests, dishEntitiesById])

  const appointmentCardsById = useMemo(() => {
    return indexAppointmentCards(appointmentCards)
  }, [appointmentCards])

  const customerAppointmentCards = useMemo<ShowcaseAppointmentCard[]>(() => {
    return appointmentCardsForClient(appointmentCards, appointmentRequests, clientId)
  }, [appointmentCards, appointmentRequests, clientId])

  function setBookingsEntryDotVisibleAndPersist(
    value: boolean | ((current: boolean) => boolean)
  ): void {
    setBookingsEntryDotVisible(current => {
      const next = typeof value === 'function'
        ? Boolean(value(current))
        : Boolean(value)

      saveBookingsEntryDotVisibleLocally(storeId, clientId, next)

      return next
    })
  }

  function applyAdminPendingAppointmentCount(nextCount: number): void {
    setAdminPendingAppointmentCountSnapshot(nextCount)
    saveAdminPendingAppointmentCountLocally(storeId, nextCount)
  }

  async function hydrateAppointmentLinkedDishesFromRequests(
    requestsInput: CloudAppointmentRequest[]
  ): Promise<void> {
    const missingIds = missingAppointmentDishIds(requestsInput, dishes, appointmentLinkedDishesById)

    if (!missingIds.length) return

    const fetchedItems = await repository.fetchDishesByIds(storeId, missingIds)

    if (!fetchedItems.length) return

    mergeDishEntities(fetchedItems)

    setAppointmentLinkedDishesById(current => mergeAppointmentLinkedDishes(current, fetchedItems))
  }

  return {
    appointmentSettings,
    setAppointmentSettings,
    appointmentsEnabled,
    setAppointmentsEnabled,
    appointmentRequests,
    setAppointmentRequests,
    adminPendingAppointmentCountSnapshot,
    adminAppointmentFilterRows,
    setAdminAppointmentFilterRows,
    customerAppointmentFilterRows,
    setCustomerAppointmentFilterRows,
    appointmentLinkedDishesById,
    appointmentSourceDishId,
    setAppointmentSourceDishId,
    appointmentServiceDraft,
    setAppointmentServiceDraft,
    appointmentNameDraft,
    setAppointmentNameDraft,
    appointmentContactDraft,
    setAppointmentContactDraft,
    appointmentDateDraft,
    setAppointmentDateDraft,
    appointmentTimeDraft,
    setAppointmentTimeDraft,
    appointmentNoteDraft,
    setAppointmentNoteDraft,
    appointmentError,
    setAppointmentError,
    appointmentSuccess,
    setAppointmentSuccess,
    appointmentsRefreshing,
    setAppointmentsRefreshing,
    appointmentStatusSubmittingId,
    setAppointmentStatusSubmittingId,
    appointmentSettingsSubmitting,
    setAppointmentSettingsSubmitting,
    appointmentBookingWindowDays,
    setAppointmentBookingWindowDays,
    appointmentAvailableHoursText,
    setAppointmentAvailableHoursText,
    appointmentSlotIntervalMinutes,
    setAppointmentSlotIntervalMinutes,
    appointmentClosedDays,
    setAppointmentClosedDays,
    appointmentMinimumNotice,
    setAppointmentMinimumNotice,
    appointmentAdminDateFilter,
    setAppointmentAdminDateFilter,
    appointmentAdminStatusFilter,
    setAppointmentAdminStatusFilter,
    appointmentAdminServiceFilter,
    setAppointmentAdminServiceFilter,
    appointmentAdminEmployeeFilter,
    setAppointmentAdminEmployeeFilter,
    appointmentAdminHistoryDateFilter,
    setAppointmentAdminHistoryDateFilter,
    focusedAdminAppointmentId,
    setFocusedAdminAppointmentId,
    focusedCustomerAppointmentId,
    setFocusedCustomerAppointmentId,
    appointmentCustomerDateFilter,
    setAppointmentCustomerDateFilter,
    appointmentCustomerStatusFilter,
    setAppointmentCustomerStatusFilter,
    appointmentCustomerServiceFilter,
    setAppointmentCustomerServiceFilter,
    bookingsEntryDotVisible,
    customerAppointmentsPagination,
    setCustomerAppointmentsPagination,
    adminAppointmentsPagination,
    setAdminAppointmentsPagination,
    appointmentDateOptions,
    appointmentTimeOptions,
    bookingDateChoices,
    bookingTimeSlots: appointmentSettings.employeeBookingEnabled ? bookingAvailability?.days.find(day => day.date === appointmentDateDraft)?.times : undefined,
    bookingTimeChoices,
    refreshBookingAvailability,
    bookingItemStatus,
    retryBookingItem,
    rescheduleDraft,
    setRescheduleDraft,
    setRescheduleError,
    refreshReschedule,
    rescheduleUi,
    availabilityMessage,
    availabilityFailed,
    appointmentCards,
    appointmentCardsById,
    customerAppointmentCards,
    setBookingsEntryDotVisibleAndPersist,
    applyAdminPendingAppointmentCount,
    hydrateAppointmentLinkedDishesFromRequests
  }
}
type ShowcaseAppointmentsUiInput = {
  appointmentsEnabled: boolean
  activeProductForAppointment: ShowcaseAppointmentProductCard | null
  appointmentServiceDraft: string
  appointmentNameDraft: string
  appointmentContactDraft: string
  appointmentDateDraft: string
  appointmentTimeDraft: string
  appointmentNoteDraft: string
  appointmentError: string | null
  appointmentSuccess: string | null
  appointmentSourceDishId: string | null
  customerAppointmentDateChoices: () => ShowcaseAppointmentDateOption[]
  customerAppointmentTimeOptions: (dateValue?: string | null) => string[]
  appointmentsRefreshing: boolean
  customerAppointmentRuleSummary: () => string
  availabilityMessage?: string | null
  availabilityFailed?: boolean
}

export function buildShowcaseAppointmentsUiState(input: ShowcaseAppointmentsUiInput): ShowcaseAppointmentsUiState {
  const {
    appointmentsEnabled,
    activeProductForAppointment,
    appointmentServiceDraft,
    appointmentNameDraft,
    appointmentContactDraft,
    appointmentDateDraft,
    appointmentTimeDraft,
    appointmentNoteDraft,
    appointmentError,
    appointmentSuccess,
    appointmentSourceDishId,
    customerAppointmentDateChoices,
    customerAppointmentTimeOptions,
    appointmentsRefreshing,
    customerAppointmentRuleSummary,
  } = input

  return {
    enabled: appointmentsEnabled,
    product: activeProductForAppointment,
    serviceDraft: appointmentServiceDraft,
    nameDraft: appointmentNameDraft,
    contactDraft: appointmentContactDraft,
    dateDraft: appointmentDateDraft,
    timeDraft: appointmentTimeDraft,
    noteDraft: appointmentNoteDraft,
    errorMessage: appointmentError,
    successMessage: appointmentSuccess,
    canSubmit: Boolean(
      appointmentsEnabled &&
      activeProductForAppointment &&
      appointmentSourceDishId &&
      appointmentServiceDraft.trim() &&
      appointmentNameDraft.trim() &&
      appointmentContactDraft.trim() &&
      appointmentDateDraft.trim() &&
      appointmentTimeDraft.trim() &&
      customerAppointmentDateChoices()
        .filter(option => option.available)
        .some(option => option.value === appointmentDateDraft.trim()) &&
      customerAppointmentTimeOptions(appointmentDateDraft)
        .includes(appointmentTimeDraft.trim())
    ) && !appointmentsRefreshing,
    isSubmitting: appointmentsRefreshing,

    availabilityMessage: input.availabilityMessage || null,
    availabilityFailed: Boolean(input.availabilityFailed),
    bookingRuleSummary: customerAppointmentRuleSummary(),
    dateOptions: customerAppointmentDateChoices(),
    timeOptions: customerAppointmentTimeOptions()
  }
}

type ShowcaseCustomerBookingsUiInput = {
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  appointmentsEnabled: boolean
  filteredCustomerAppointmentCards: ShowcaseAppointmentCard[]
  statusMessage: string | null
  snackbarMessage: string | null
  appointmentsRefreshing: boolean
  appointmentStatusSubmittingId: string | null
  focusedCustomerAppointmentId: string | null
  customerDateFilterOptions: string[]
  statusFilterOptions: string[]
  customerServiceFilterOptions: string[]
  appointmentCustomerDateFilter: string
  appointmentCustomerStatusFilter: string
  appointmentCustomerServiceFilter: string
  customerAppointmentsPagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseCustomerBookingsUiState(input: ShowcaseCustomerBookingsUiInput): ShowcaseCustomerBookingsUiState {
  const {
    bottomBarState,
    appointmentsEnabled,
    filteredCustomerAppointmentCards,
    statusMessage,
    snackbarMessage,
    appointmentsRefreshing,
    appointmentStatusSubmittingId,
    focusedCustomerAppointmentId,
    customerDateFilterOptions,
    statusFilterOptions,
    customerServiceFilterOptions,
    appointmentCustomerDateFilter,
    appointmentCustomerStatusFilter,
    appointmentCustomerServiceFilter,
    customerAppointmentsPagination,
  } = input

  return {
    bottomBar: bottomBarState,

    enabled: appointmentsEnabled,
    items: filteredCustomerAppointmentCards,
    statusMessage: statusMessage || snackbarMessage,
    isRefreshing: appointmentsRefreshing,
    cancellationSubmittingId: appointmentStatusSubmittingId,
    focusedCustomerAppointmentId,

    dateFilterOptions: customerDateFilterOptions,
    statusFilterOptions,
    serviceFilterOptions: customerServiceFilterOptions,

    selectedDateFilter: appointmentCustomerDateFilter,
    selectedStatusFilter: appointmentCustomerStatusFilter,
    selectedServiceFilter: appointmentCustomerServiceFilter,

    pagination: pageStateForUi(customerAppointmentsPagination)
  }
}

type ShowcaseAdminAppointmentsUiInput = {
  appointmentsEnabled: boolean
  filteredAdminAppointmentCards: ShowcaseAppointmentCard[]
  statusMessage: string | null
  snackbarMessage: string | null
  appointmentsRefreshing: boolean
  appointmentStatusSubmittingId: string | null
  appointmentSettingsSubmitting: boolean
  focusedAdminAppointmentId: string | null
  appointmentBookingWindowDays: number
  appointmentAvailableHoursText: string
  appointmentSlotIntervalMinutes: number
  appointmentClosedDays: string[]
  appointmentMinimumNotice: string
  appointmentSettings: CloudAppointmentSettings
  dateFilterOptions: string[]
  statusFilterOptions: string[]
  adminServiceFilterOptions: string[]
  appointmentAdminDateFilter: string
  appointmentAdminStatusFilter: string
  appointmentAdminServiceFilter: string
  appointmentAdminEmployeeFilter: string
  appointmentAdminHistoryDateFilter: string | null
  adminAppointmentsPagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseAdminAppointmentsUiState(input: ShowcaseAdminAppointmentsUiInput): ShowcaseAdminAppointmentsUiState {
  const {
    appointmentsEnabled,
    filteredAdminAppointmentCards,
    statusMessage,
    snackbarMessage,
    appointmentsRefreshing,
    appointmentStatusSubmittingId,
    appointmentSettingsSubmitting,
    focusedAdminAppointmentId,
    appointmentBookingWindowDays,
    appointmentAvailableHoursText,
    appointmentSlotIntervalMinutes,
    appointmentClosedDays,
    appointmentMinimumNotice,
    dateFilterOptions,
    statusFilterOptions,
    adminServiceFilterOptions,
    appointmentAdminDateFilter,
    appointmentAdminStatusFilter,
    appointmentAdminServiceFilter,
    appointmentAdminEmployeeFilter,
    appointmentAdminHistoryDateFilter,
    adminAppointmentsPagination,
  } = input

  return {
    enabled: appointmentsEnabled,
    items: filteredAdminAppointmentCards,
    statusMessage: statusMessage || snackbarMessage,
    isRefreshing: appointmentsRefreshing,
    statusSubmittingId: appointmentStatusSubmittingId,
    settingsSubmitting: appointmentSettingsSubmitting,
    focusedAdminAppointmentId,

    bookingWindowDays: appointmentBookingWindowDays,
    availableHoursText: appointmentAvailableHoursText,
    breakStartTime: input.appointmentSettings.breakStartTime ?? null,
    breakEndTime: input.appointmentSettings.breakEndTime ?? null,
    slotIntervalMinutes: appointmentSlotIntervalMinutes,
    closedDays: appointmentClosedDays,
    minimumNotice: appointmentMinimumNotice,
    defaultDurationMinutes: input.appointmentSettings.defaultDurationMinutes ?? 30,
    storeTimeZone: input.appointmentSettings.storeTimeZone || undefined,
    reminderMode: input.appointmentSettings.reminderMode ?? 'off',
    employeeBookingEnabled: input.appointmentSettings.employeeBookingEnabled ?? false,

    dateFilterOptions,
    statusFilterOptions,
    serviceFilterOptions: adminServiceFilterOptions,

    selectedDateFilter: appointmentAdminDateFilter,
    selectedStatusFilter: appointmentAdminStatusFilter,
    selectedServiceFilter: appointmentAdminServiceFilter,
    selectedEmployeeFilter: appointmentAdminEmployeeFilter,
    historyDateFilter: appointmentAdminHistoryDateFilter,

    pagination: pageStateForUi(adminAppointmentsPagination)
  }
}
