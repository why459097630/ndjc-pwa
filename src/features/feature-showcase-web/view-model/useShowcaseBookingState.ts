'use client'

import {
  useMemo,
  useState
} from 'react'
import {
  type DemoDish
} from '../showcaseModels'
import {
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
  appointmentLocalDateKey,
  customerAppointmentTimeOptionsForDate,
  buildAppointmentDateOptions
} from './showcaseViewModelUtils'
import {
  appointmentCardsForClient,
  appointmentToCard,
  buildAppointmentCards,
  defaultAppointmentSettings,
  indexAppointmentCards,
  mergeAppointmentLinkedDishes,
  missingAppointmentDishIds,
  pendingAppointmentCount
} from '../booking/showcaseBookingDomain'
import type { ShowcaseUiState } from '../showcaseUiState'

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
  mergeDishEntities: (items: DemoDish[]) => void
) {
  const [appointmentSettings, setAppointmentSettings] = useState<CloudAppointmentSettings>(() => defaultAppointmentSettings(storeId))

  const [appointmentsEnabled, setAppointmentsEnabled] = useState(defaultUiState.appointmentsEnabled)

  const [appointmentRequests, setAppointmentRequests] = useState<CloudAppointmentRequest[]>(() => loadAppointmentsFromStorage(storeId))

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

  const [appointmentBookingWindowDays, setAppointmentBookingWindowDays] = useState(defaultUiState.appointmentBookingWindowDays)

  const [appointmentAvailableHoursText, setAppointmentAvailableHoursText] = useState(defaultUiState.appointmentAvailableHoursText)

  const [appointmentSlotIntervalMinutes, setAppointmentSlotIntervalMinutes] = useState(defaultUiState.appointmentSlotIntervalMinutes)

  const [appointmentClosedDays, setAppointmentClosedDays] = useState<string[]>(defaultUiState.appointmentClosedDays)

  const [appointmentMinimumNotice, setAppointmentMinimumNotice] = useState(defaultUiState.appointmentMinimumNotice)

  const [appointmentAdminDateFilter, setAppointmentAdminDateFilter] = useState(defaultUiState.appointmentAdminDateFilter)

  const [appointmentAdminStatusFilter, setAppointmentAdminStatusFilter] = useState(defaultUiState.appointmentAdminStatusFilter)

  const [appointmentAdminServiceFilter, setAppointmentAdminServiceFilter] = useState(defaultUiState.appointmentAdminServiceFilter)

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

  function updateAdminPendingAppointmentCountSnapshotFromItems(items: CloudAppointmentRequest[]): void {
    const todayDateKey = appointmentLocalDateKey(new Date())
    const nextCount = pendingAppointmentCount(items, todayDateKey)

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
    appointmentCards,
    appointmentCardsById,
    customerAppointmentCards,
    setBookingsEntryDotVisibleAndPersist,
    updateAdminPendingAppointmentCountSnapshotFromItems,
    hydrateAppointmentLinkedDishesFromRequests
  }
}