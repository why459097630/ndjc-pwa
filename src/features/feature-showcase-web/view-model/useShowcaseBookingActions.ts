'use client'
import { validateBookingSettings } from '../booking/showcaseBookingSettingsValidation'
import { ShowcaseReadCache, showcaseReadKey } from './showcaseReadCache'
import { pagedReadAppend, pagedReadPagination, refreshScopedPagedRead, type ShowcasePagedRead } from './showcasePagedRead'
import { refreshCustomerBookingWindow } from './showcaseCustomerBookingRefresh'
import { customerBookingCacheRevision, loadCustomerBookingSnapshot, saveCustomerBookingSnapshot } from './showcaseCustomerBookingCache'
import { cacheAppointmentSettings, loadAppointmentsFromStorage as loadScopedAppointments, saveAppointmentsToStorage } from './showcaseViewModelUtils'
import { BookingDepositQuoteChangedError } from '@/contracts/showcase-ui/bookingPayments'
import { canCancelCustomerBooking } from '../booking/showcaseBookingDomain'

import { type ShowcaseAppointmentsActions, type ShowcaseBottomNavigationActions, type ShowcaseCustomerBookingsActions, type ShowcaseAdminAppointmentsActions } from '../showcaseUiContract'
import { type Dispatch, type SetStateAction } from 'react'
import { saveSeenAppointmentStatusAlertKeys, appointmentStatusPushTitle } from './showcaseViewModelUtils'
import type { DemoDish } from '../showcaseModels'
import { redirectToBookingCheckout, parseBookingDepositQuote, sameBookingDepositQuote, type BookingDepositQuote } from './useShowcaseBookingDeposit'

import type {
  CloudAppointmentFilterRow,
  CloudAppointmentRequest,
  CloudAppointmentSettings
} from '../showcaseCloudRepository'
import type {
  AppointmentCloudQueryFilters,
  ShowcasePaginationRuntimeState
} from './showcaseViewModelUtils'
import type {
  ShowcaseAppointmentCard,
  ShowcaseAppointmentDateOption,
  ShowcaseAppointmentSettingsSaveInput
} from '../showcaseUiContract'
import type { appointmentsStatusFromCloud } from '../showcaseModels'
import {
  appointmentDateRange,
  nextClosedDaysAfterToggle,
  normalizeAppointmentAvailableHoursText,
  normalizeAppointmentBookingWindowDays,
  normalizeAppointmentClosedDays,
  normalizeAppointmentMinimumNotice,
  normalizeAppointmentSlotIntervalMinutes
} from '../showcaseDateTime'
import {
  buildCloudAppointmentSettings,
  appointmentFilterRowMatchesService,
  appointmentFilterRowMatchesStatus,
  appointmentRuleSummary,
  filterAppointmentCards,
  withAppointmentStatus
} from '../booking/showcaseBookingDomain'

type StateSetter = {
  (updater: (current: any) => any): void
  (value: any): void
}

type MutableRefLike<T = any> = { current: T }

type ShowcaseBookingActionsContext = {
  notificationBadgeEpochRef: { current: { announcement: number; booking: number } }
  isWriteAllowed: boolean
  setUnavailableBookingDish: Dispatch<SetStateAction<{ storeId: string; id: string } | null>>
  depositQuote: BookingDepositQuote | null
  depositQuoteCanAttempt: boolean
  bookingItemVerified: boolean
  retryDepositQuote: () => void
  calendarRequestsRef: { current: { storeId: string; rows: Map<string, CloudAppointmentRequest> } }
  setRescheduleDraft: Dispatch<SetStateAction<import('./useShowcaseBookingState').ShowcaseRescheduleDraft | null>>
  setRescheduleError: Dispatch<SetStateAction<string | null>>
  refreshReschedule: () => void
  bookingReadCacheRef: { current: ShowcaseReadCache<ShowcasePagedRead<CloudAppointmentRequest>> }
  bookingDateCache: import('../booking/showcaseBookingDateCache').ShowcaseBookingDateCache
  appointmentCacheScope: string | null
  invalidateBookingReadCaches: () => void
  invalidateBookingCalendarCache: () => void
  bookingListRequestSeqRef: { current: { storeId: string; merchant: number; customer: number; merchantRefreshing: number | null; customerRefreshing: number | null; merchantMore: symbol | null; customerMore: symbol | null } }
  bookingMutationRef: { current: symbol | null }
  bookingMutationStoreRef: { current: string }
  isMountedRef: { current: boolean }
  bookingSubmissionRef: { current: { fingerprint: string; requestId: string; inFlight: boolean } | null }
  repository: import('../showcaseCloudRepository').ShowcaseCloudRepository
  storeId: string
  clientId: string
  SHOWCASE_PAGE_SIZE: typeof import('../showcaseCloudConfig').SHOWCASE_PAGE_SIZE
  ensureValidMerchantSessionLoadedForCloud: () => Promise<import('../showcaseCloudRepository').MerchantAuthSession | null>
  merchantSessionEnsureFailureMessage: () => string
  setStoreMerchantSessionFromAuthSession: typeof import('../auth/showcaseStoreSession').setMerchantSessionFromAuthSession
  bindMerchantSessionToRepository: typeof import('../auth/showcaseStoreSession').bindMerchantSessionToRepository
  hydrateAppointmentLinkedDishesFromRequests: (requests: CloudAppointmentRequest[]) => Promise<void>
  hasLoadedInitialCloudRef: { current: boolean }
  ensureLoaded: () => Promise<void>
  prepareLoginScreen: (message: string | null) => void
  currentChatRole: () => 'merchant' | 'user'
  selectedDish: DemoDish | null
  [key: string]: any
  adminAppointmentsPagination: ShowcasePaginationRuntimeState
  appointmentAdminDateFilter: string
  appointmentAdminHistoryDateFilter: string | null
  appointmentAdminServiceFilter: string
  appointmentAdminEmployeeFilter: string
  appointmentAdminStatusFilter: string
  appointmentCustomerDateFilter: string
  appointmentCustomerServiceFilter: string
  appointmentCustomerStatusFilter: string
  appointmentLocalDateKey: (date: Date) => string
  appointmentsEnabled: boolean
  appointmentsStatusFromCloud: typeof appointmentsStatusFromCloud
  appointmentsStatusToCloud: (value: string) => string
  appointmentCards: ShowcaseAppointmentCard[]
  appointmentClosedDays: string[]
  appointmentRequests: CloudAppointmentRequest[]
  appointmentSettings: CloudAppointmentSettings
  merchantBookingToday: string
  currentScreenRef: MutableRefLike
  customerAppointmentCards: ShowcaseAppointmentCard[]
  customerAppointmentsPagination: ShowcasePaginationRuntimeState
  isAdminLoggedInRef: MutableRefLike<boolean>
  loadAppointmentsFromStorage: (storeId: string) => CloudAppointmentRequest[]
  loadSeenAppointmentStatusAlertKeys: (storeId: string, clientId: string) => string[]
  mergeUniqueById: <T extends { id: string }>(current: T[], incoming: T[]) => T[]
  persistAppointmentsLocally: (storeId: string, items: CloudAppointmentRequest[]) => void
  applyAdminPendingAppointmentCount: (count: number) => void
  sortedAppointmentsForStorage: (items: CloudAppointmentRequest[]) => CloudAppointmentRequest[]
  setAdminAppointmentFilterRows: StateSetter
  setAdminAppointmentsPagination: StateSetter
  setAppointmentAdminDateFilter: StateSetter
  setAppointmentAdminHistoryDateFilter: StateSetter
  setAppointmentAdminServiceFilter: StateSetter
  setAppointmentAdminEmployeeFilter: StateSetter
  setAppointmentAdminStatusFilter: StateSetter
  setAppointmentAvailableHoursText: StateSetter
  setAppointmentBookingWindowDays: StateSetter
  setAppointmentClosedDays: StateSetter
  setAppointmentContactDraft: StateSetter
  setAppointmentCustomerDateFilter: StateSetter
  setAppointmentCustomerServiceFilter: StateSetter
  setAppointmentCustomerStatusFilter: StateSetter
  setAppointmentDateDraft: StateSetter
  setAppointmentError: StateSetter
  setAppointmentMinimumNotice: StateSetter
  setAppointmentNameDraft: StateSetter
  setAppointmentNoteDraft: StateSetter
  setAppointmentRequests: StateSetter
  setAppointmentServiceDraft: StateSetter
  setAppointmentSettings: StateSetter
  setAppointmentSettingsSubmitting: StateSetter
  setAppointmentSlotIntervalMinutes: StateSetter
  setAppointmentSourceDishId: StateSetter
  setAppointmentStatusSubmittingId: StateSetter
  setAppointmentSuccess: StateSetter
  setAppointmentTimeDraft: StateSetter
  setAppointmentsEnabled: StateSetter
  setAppointmentsRefreshing: StateSetter
  setBookingsEntryDotVisible: StateSetter
  setCustomerAppointmentFilterRows: StateSetter
  setCustomerAppointmentsPagination: StateSetter
  setFocusedAdminAppointmentId: Dispatch<SetStateAction<string | null>>
  setFocusedCustomerAppointmentId: Dispatch<SetStateAction<string | null>>
  setPreviousScreen: StateSetter
  setScreen: StateSetter
  setStatusMessage: StateSetter
}

type ShowcaseBookingUiActionsInput = {
  onOpenCustomerBookingDetails: (item: ShowcaseAppointmentCard) => void
  onOpenAdminBookingDetails: (item: ShowcaseAppointmentCard) => void
  closeToHome: () => void
  handleShowcaseBack: () => boolean
  openDetail: (dishId: string) => void
  bottomNavigationActions: ShowcaseBottomNavigationActions
  copyText: (label: string, value: string) => void
  setFocusedCustomerAppointmentId: Dispatch<SetStateAction<string | null>>
  openChatFromCustomerBooking: (appointmentIdInput: string) => void
  setFocusedAdminAppointmentId: Dispatch<SetStateAction<string | null>>
  openChatFromAppointment: (appointmentIdInput: string) => Promise<void>
}

export function createShowcaseBookingActions(context: ShowcaseBookingActionsContext) {
const {
    depositQuote,
    depositQuoteCanAttempt,
    bookingItemVerified,
    retryDepositQuote,
    setRescheduleDraft,
    setRescheduleError,
    refreshReschedule,
    calendarRequestsRef,
    bookingReadCacheRef, bookingDateCache, appointmentCacheScope, invalidateBookingReadCaches, invalidateBookingCalendarCache,
    bookingListRequestSeqRef,
    bookingMutationRef,
    bookingMutationStoreRef,
    setUnavailableBookingDish,
    isMountedRef,
    bookingSubmissionRef,
    bookingDateChoices,
    bookingTimeChoices,
    refreshBookingAvailability,
    hasLoadedInitialCloudRef,
    ensureLoaded,
    prepareLoginScreen,
    currentChatRole,
    selectedDish,
  SHOWCASE_PAGE_SIZE, ShowcaseScreens, adminAppointmentsPagination, appointmentAdminDateFilter, appointmentAdminHistoryDateFilter, appointmentAdminServiceFilter,
  appointmentAdminEmployeeFilter, appointmentAdminStatusFilter, appointmentAvailableHoursText, appointmentBookingWindowDays, appointmentCards, appointmentClosedDays, appointmentCloudCancelledByFilterFromUi,
  appointmentCloudCancelledByNotFilterFromUi, appointmentCloudDateFiltersFromUi, appointmentCloudServiceFilterFromUi, appointmentCloudStatusFilterFromUi, appointmentContactDraft, appointmentCustomerDateFilter,
  appointmentCustomerServiceFilter, appointmentCustomerStatusFilter, appointmentDateDraft, appointmentDetailBackTargetRef, appointmentBackTargetRef, appointmentLocalDateKey, appointmentMinimumNotice,
  appointmentNameDraft, appointmentNoteDraft, appointmentRequests, appointmentServiceDraft, appointmentSettings, merchantBookingToday, appointmentSlotIntervalMinutes,
  appointmentSourceDishId, appointmentStatusAlertKey, appointmentStatusSubmittingId, appointmentTimeDraft, appointmentsEnabled, appointmentsRefreshing,
  appointmentsStatusFromCloud, appointmentsStatusToCloud, bindMerchantSessionToRepository, clientId, currentScreenRef,
  customerAppointmentCards, customerAppointmentDateOptions, customerAppointmentTimeOptionsForDate, customerAppointmentsPagination, defaultAppointmentSettings, detailBackTargetRef,
  encodeAppointmentPriceSnapshotFromDish, ensureDishEntityLoaded, ensureValidMerchantSessionLoadedForCloud,
  formatDateTimeText, formatShowcaseDateAndTimeParts, getDishEntityById, getDishTitle, guardOfflineWriteOperation, hydrateAppointmentLinkedDishesFromRequests,
  mergeDishEntities, isWriteAllowed, isAdminLoggedIn, isAdminLoggedInRef, isCustomerBookingAlertStatus, isMerchantLoggedInInStoreSession, loadAppointmentsFromStorage, loadSeenAppointmentStatusAlertKeys,
  merchantSessionEnsureFailureMessage, merchantSessionEnsureSnackbarMessage, mergeUniqueById, nowMillis, parseShowcaseDateInput, persistAppointmentsLocally,
  applyAdminPendingAppointmentCount, pruneBookingSeenWhenCompletePageLoaded, pushPendingSync, registerAppointmentClientPushDevice, removePendingSync, repository, resolveDishImage,
  retryMerchantCloudOperationAfterAuthRefresh, screen, setAdminAppointmentFilterRows, setAdminAppointmentsPagination, setAppointmentAdminDateFilter, setAppointmentAdminHistoryDateFilter,
  setAppointmentAdminServiceFilter, setAppointmentAdminEmployeeFilter, setAppointmentAdminStatusFilter, setAppointmentAvailableHoursText, setAppointmentBookingWindowDays, setAppointmentClosedDays, setAppointmentContactDraft,
  setAppointmentCustomerDateFilter, setAppointmentCustomerServiceFilter, setAppointmentCustomerStatusFilter, setAppointmentDateDraft, setAppointmentError, setAppointmentMinimumNotice,
  setAppointmentNameDraft, setAppointmentNoteDraft, setAppointmentRequests, setAppointmentServiceDraft, setAppointmentSettings, setAppointmentSettingsSubmitting,
  setAppointmentSlotIntervalMinutes, setAppointmentSourceDishId, setAppointmentStatusSubmittingId, setAppointmentSuccess, setAppointmentTimeDraft, setAppointmentsEnabled,
  setAppointmentsRefreshing, setBookingsEntryDotVisible, setCustomerAppointmentFilterRows, setCustomerAppointmentsPagination, setFocusedAdminAppointmentId, setFocusedCustomerAppointmentId, setPreviousScreen, setScreen,
  setStatusMessage, setStoreMerchantSessionFromAuthSession, showSnackbar, sortedAppointmentsForStorage, storeId
} = context

  async function openAdminAppointmentManager(): Promise<void> {
    if (!isAdminLoggedIn) {
      setPreviousScreen(screen)
      prepareLoginScreen(null)
      setScreen('Login')
      return
    }

    if (!hasLoadedInitialCloudRef.current) {
      void ensureLoaded()
    }

    setPreviousScreen(screen)
    setStatusMessage(null)
    setScreen('AdminAppointmentManager')
    void refreshAdminAppointmentsFromCloud()
  }

  function openCustomerBookings(): void {
    void registerAppointmentClientPushDevice('customer-bookings-opened', true)

    if (screen === ShowcaseScreens.CustomerBookings) {
      setStatusMessage(appointmentsEnabled
        ? null
        : 'Checking appointment booking status...')
      void refreshCustomerAppointmentsFromCloud()
      return
    }

    setPreviousScreen(screen)
    setStatusMessage(appointmentsEnabled
      ? null
      : 'Checking appointment booking status...')
    setScreen(ShowcaseScreens.CustomerBookings)
    void refreshCustomerAppointmentsFromCloud()
  }

  function openAppointmentFromDish(dishId: string): void {
    void openAppointmentForDish(dishId)
  }

  function openAppointmentFromSelectedDish(): void {
    if (!selectedDish) {
      setStatusMessage('Please select an item first.')
      return
    }

    openAppointmentFromDish(selectedDish.id)
  }

  async function dispatchNewAppointmentPushToMerchant(appointment: CloudAppointmentRequest): Promise<void> {
    const body = formatNewAppointmentMerchantPushBody(appointment)

    const pushOk = await repository.dispatchAppointmentPush({
      storeId,
      appointmentId: appointment.id,
      targetAudience: 'appointment_merchant',
      openAs: 'merchant',
      actor: 'public',
      scopeClientId: appointment.clientId,
      targetClientId: appointment.clientId,
      title: 'New booking request',
      body,
      bodyPreview: body
    })

    if (!pushOk) {
      console.warn('[NDJC_PUSH] New appointment push to merchant failed.', {
        storeId,
        appointmentId: appointment.id,
        clientId: appointment.clientId,
        code: repository.lastAnnouncementPushCode,
        body: repository.lastAnnouncementPushBody
      })
    }
  }

  async function dispatchCustomerCancelledAppointmentPushToMerchant(appointment: CloudAppointmentRequest): Promise<void> {
  const body = formatCancelledAppointmentMerchantPushBody(appointment)

  console.log('[NDJC_PUSH] Customer cancelled appointment push to merchant started.', {
    storeId,
    appointmentId: appointment.id,
    clientId: appointment.clientId,
    targetAudience: 'appointment_merchant',
    actor: 'public',
    pushType: 'appointment_cancelled'
  })

  const pushOk = await repository.dispatchAppointmentPush({
    storeId,
    appointmentId: appointment.id,
    targetAudience: 'appointment_merchant',
    openAs: 'merchant',
    actor: 'public',
    pushType: 'appointment_cancelled',
    scopeClientId: appointment.clientId,
    targetClientId: appointment.clientId,
    title: 'Booking cancelled by customer',
    body,
    bodyPreview: body
  })

  console.log('[NDJC_PUSH] Customer cancelled appointment push to merchant finished.', {
    storeId,
    appointmentId: appointment.id,
    clientId: appointment.clientId,
    pushOk,
    code: repository.lastAnnouncementPushCode,
    responseBody: repository.lastAnnouncementPushBody
  })

  if (!pushOk) {
    const detail = [
      repository.lastAnnouncementPushCode != null ? `code=${repository.lastAnnouncementPushCode}` : '',
      repository.lastAnnouncementPushBody ? `body=${repository.lastAnnouncementPushBody.slice(0, 500)}` : ''
    ].filter(Boolean).join(' ')

    console.error('[NDJC_PUSH] Customer cancelled appointment push to merchant failed.', {
      storeId,
      appointmentId: appointment.id,
      clientId: appointment.clientId,
      code: repository.lastAnnouncementPushCode,
      body: repository.lastAnnouncementPushBody
    })

    throw new Error(detail || 'Customer cancelled appointment push to merchant failed.')
  }
}

  async function dispatchAppointmentStatusPushToCustomer(appointment: CloudAppointmentRequest, nextStatus: string): Promise<void> {
    const targetClientId = appointment.clientId.trim()

    if (!targetClientId) return

    const body = formatAppointmentStatusCustomerPushBody(appointment)

    let pushOk = await repository.dispatchAppointmentPush({
      storeId,
      appointmentId: appointment.id,
      targetAudience: 'appointment_client',
      openAs: 'client',
      targetClientId,
      actor: 'merchant',
      pushType: 'appointment_status',
      appointmentStatus: nextStatus,
      title: appointmentStatusPushTitle(nextStatus),
      body,
      bodyPreview: body
    })

    if (!pushOk) {
      const detail = [
        repository.lastAnnouncementPushCode != null ? `code=${repository.lastAnnouncementPushCode}` : '',
        repository.lastAnnouncementPushBody ? `body=${repository.lastAnnouncementPushBody.slice(0, 300)}` : ''
      ].filter(Boolean).join(' ')

      const retry = await retryMerchantCloudOperationAfterAuthRefresh({
        errorInput: new Error(detail || 'Appointment status push failed.'),
        operation: () => repository.dispatchAppointmentPush({
          storeId,
          appointmentId: appointment.id,
          targetAudience: 'appointment_client',
          openAs: 'client',
          targetClientId,
          actor: 'merchant',
          pushType: 'appointment_status',
          appointmentStatus: nextStatus,
          title: appointmentStatusPushTitle(nextStatus),
          body,
          bodyPreview: body
        }),
        isSuccess: (value: boolean) => value
      })

      if (retry.status === 'retried_success') {
        pushOk = true
      }
    }
    if (!pushOk) throw new Error('Booking status changed, but the push notification failed.')
  }

  async function openAppointmentForDish(dishIdInput: string): Promise<void> {
      const dishId = dishIdInput.trim()
      const cachedDish = getDishEntityById(dishId)
      const dish = cachedDish || await ensureDishEntityLoaded(dishId)
      if (!cachedDish && (bookingMutationStoreRef.current !== storeId ||
          currentScreenRef.current !== screen || !isMountedRef.current)) return

      if (!dish || dish.isSoldOut) {
        setStatusMessage('Please select an item first.')
        return
      }

      if (!appointmentsEnabled) {
        setStatusMessage('Appointment booking is not enabled.')
        return
      }

      if (dish.isHidden) {
        setStatusMessage('This item is no longer available.')
        return
      }

      const serviceTitle = getDishTitle(dish).trim() || 'Selected item'
      const originalDetailBackTarget = screen === ShowcaseScreens.Detail
        ? detailBackTargetRef.current === ShowcaseScreens.Appointments
          ? appointmentDetailBackTargetRef.current
          : detailBackTargetRef.current || ShowcaseScreens.Home
        : ShowcaseScreens.Home

      appointmentBackTargetRef.current = screen === ShowcaseScreens.Appointments ? ShowcaseScreens.Home : screen
      appointmentDetailBackTargetRef.current = originalDetailBackTarget

      setAppointmentSourceDishId(dish.id)
      setAppointmentServiceDraft(serviceTitle)
      setAppointmentDateDraft('')
      setAppointmentTimeDraft('')
      setAppointmentError(null)
      setAppointmentSuccess(null)
      setPreviousScreen(screen)
      setScreen('Appointments')
    }

    function merchantBookingById(id: string): CloudAppointmentRequest | undefined {
      const listed = appointmentRequests.find(item => item.id === id)
      const calendar = calendarRequestsRef.current.storeId === storeId
        ? calendarRequestsRef.current.rows.get(id) : undefined
      if (!calendar) return listed
      if (!listed) return calendar
      const calendarTime = Date.parse(calendar.updatedAt || '')
      const listedTime = Date.parse(listed.updatedAt || '')
      return !Number.isFinite(listedTime) || calendarTime >= listedTime ? calendar : listed
    }

    function startReschedule(id: string): void {
      if (!isWriteAllowed || !isAdminLoggedIn) return
      if (bookingMutationRef.current || guardOfflineWriteOperation()) return
      const target = merchantBookingById(id)
      if (!target || !target.updatedAt || !['pending', 'confirmed'].includes(target.status.toLowerCase()) ||
          target.depositStatusUnavailable || (target.deposit && target.deposit.state !== 'paid')) {
        showSnackbar('Booking changed. Please refresh the list.')
        return
      }
      setRescheduleError(null)
      setRescheduleDraft({ bookingId: id, storeId, clientId, expectedUpdatedAt: target.updatedAt,
        cancelNoticeHours: target.deposit?.cancelNoticeHours ?? null, employeeId: target.employeeId ?? null,
        date: target.preferredDate, time: target.preferredTime || '' })
    }

    async function submitAppointmentRequest(): Promise<void> {
      if (!clientId) {
        setAppointmentError('Connecting your guest session. Please try again shortly.')
        return
      }
      if (appointmentsRefreshing || bookingSubmissionRef.current?.inFlight) {
        return
      }

      setAppointmentError(null)
      setAppointmentSuccess(null)

      if (guardOfflineWriteOperation()) {
        setAppointmentError('You are offline. Please reconnect and try again.')
        setAppointmentSuccess(null)
        return
      }

      if (!appointmentsEnabled) {
        setAppointmentError('Appointment booking is not enabled.')
        setAppointmentSuccess(null)
        return
      }

      if (!depositQuoteCanAttempt) {
        setAppointmentError('Please verify the deposit details before submitting.')
        return
      }

      if (!bookingItemVerified) {
        setAppointmentError('Please verify the service before submitting.')
        return
      }

      const sourceDish = appointmentSourceDishId
        ? getDishEntityById(appointmentSourceDishId) || await ensureDishEntityLoaded(appointmentSourceDishId)
        : null

      const serviceTitle = appointmentServiceDraft.trim()

      const customerName = appointmentNameDraft.trim()
      const customerContact = appointmentContactDraft.trim()
      const preferredDate = appointmentDateDraft.trim()
      const preferredTime = appointmentTimeDraft.trim()
      const note = appointmentNoteDraft.trim()

      if (!customerName) {
        setAppointmentError('Please enter your name.')
        setAppointmentSuccess(null)
        return
      }

      if (!customerContact) {
        setAppointmentError('Please enter your contact information.')
        setAppointmentSuccess(null)
        return
      }

      if (!sourceDish || !serviceTitle) {
        setAppointmentError('Please select an item to book.')
        setAppointmentSuccess(null)
        return
      }

      if (!preferredDate) {
        setAppointmentError('Please select your preferred date.')
        setAppointmentSuccess(null)
        return
      }

      const availableDateValues = customerAppointmentDateChoices()
        .filter(option => option.available)
        .map(option => option.value)

      if (!availableDateValues.includes(preferredDate)) {
        setAppointmentError('Please select an available date.')
        setAppointmentSuccess(null)
        return
      }

      if (!preferredTime) {
        setAppointmentError('Please select your preferred time.')
        setAppointmentSuccess(null)
        return
      }

      const availableTimeValues = customerAppointmentTimeOptions(preferredDate)

      if (!availableTimeValues.includes(preferredTime)) {
        setAppointmentError('Please select an available time.')
        setAppointmentSuccess(null)
        return
      }

      if (bookingSubmissionRef.current?.inFlight) return
      setAppointmentsRefreshing(true)

      let bookingSubmitStage = 'before submitAppointmentRequest'

      try {
        const freshQuote = parseBookingDepositQuote(await repository.fetchDepositQuote(storeId, clientId, sourceDish.id))
        if (!depositQuote || !sameBookingDepositQuote(depositQuote, freshQuote)) {
          throw new BookingDepositQuoteChangedError()
        }
        const fingerprint = JSON.stringify([
          storeId, clientId, sourceDish.id, serviceTitle, customerName,
          customerContact, preferredDate, preferredTime, note
        ])
        const previousAttempt = bookingSubmissionRef.current
        const requestId = previousAttempt?.fingerprint === fingerprint
          ? previousAttempt.requestId
          : crypto.randomUUID()
        bookingSubmissionRef.current = { fingerprint, requestId, inFlight: true }

        if (!depositQuote || (depositQuote.required && (!depositQuote.available || depositQuote.amount_minor == null))) {
          throw new Error('Deposit quote unavailable')
        }
        if (depositQuote.required) {
          const checkout = await repository.bookingPaymentAction(storeId, 'checkout', {
            requestId, dishId: sourceDish.id,
            customerName, customerContact, date: preferredDate, time: preferredTime, note,
            expectedAmountMinor: depositQuote.amount_minor, expectedCurrency: depositQuote.currency,
            expectedNoticeHours: depositQuote.cancel_notice_hours
          }, clientId)
          if (checkout && typeof checkout === 'object' && 'state' in checkout && checkout.state === 'paid') {
            bookingSubmissionRef.current = null
            await refreshCustomerAppointmentsFromCloud()
            setStatusMessage('Deposit paid. Booking request sent.')
            setScreen(ShowcaseScreens.CustomerBookings)
            return
          }
          redirectToBookingCheckout(checkout)
          return
        }

        bookingSubmitStage = 'submitAppointmentRequest'

        const created = await repository.submitAppointmentRequest({
          requestId,
          storeId,
          clientId,
          customerName,
          customerContact,
          serviceTitle: serviceTitle || 'Selected item',
          preferredDate,
          preferredTime,
          note,
          sourceDishId: sourceDish.id,
          sourcePriceSnapshot: encodeAppointmentPriceSnapshotFromDish(sourceDish),
          sourceImageUrlSnapshot: resolveDishImage(sourceDish),
          sourceCategorySnapshot: sourceDish.category || null,
          sourceRecommendedSnapshot: Boolean(sourceDish.isRecommended)
        })

        bookingSubmitStage = 'after submitAppointmentRequest'

        if (!created) {
          const detail = [
            repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
            repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          throw new Error(detail || 'Booking request failed. Please check your connection.')
        }

        bookingSubmissionRef.current = null
        invalidateBookingReadCaches()

        bookingSubmitStage = 'build next appointment list'

        const next = [created, ...appointmentRequests.filter(item => item.id !== created.id)]

        bookingSubmitStage = 'setAppointmentRequests'
        setAppointmentRequests(next)

        bookingSubmitStage = 'persistAppointmentsLocally'
        persistAppointmentsLocally(storeId, next)

        bookingSubmitStage = 'setScreen CustomerBookings'
        setScreen(ShowcaseScreens.CustomerBookings)

        bookingSubmitStage = 'clear appointment form drafts'
        setAppointmentNameDraft('')
        setAppointmentContactDraft('')
        setAppointmentDateDraft('')
        setAppointmentTimeDraft('')
        setAppointmentNoteDraft('')

        bookingSubmitStage = 'clear appointment messages'
        setAppointmentError(null)
        setAppointmentSuccess(null)
        setStatusMessage('Booking request sent. Check the status here.')

        bookingSubmitStage = 'start background appointment side effects'

        void registerAppointmentClientPushDevice('customer-booking-submitted', true)
          .catch((error: unknown) => {
            console.warn('Appointment client push registration failed after booking submit.', error)
          })

        void dispatchNewAppointmentPushToMerchant(created)
          .catch((error: unknown) => {
            console.warn('Merchant appointment push failed after booking submit.', error)
          })

        void refreshCustomerAppointmentsFromCloud()
          .catch((error: unknown) => {
            console.warn('Customer bookings refresh failed after booking submit.', error)
          })

        bookingSubmitStage = 'booking submit success path finished'
      } catch (error) {
        console.error('Booking submit failed at stage:', bookingSubmitStage, error)
        console.error('Booking submit repository response:', {
          code: repository.lastUpsertCode,
          body: repository.lastUpsertBody
        })

        const quoteChanged = error instanceof BookingDepositQuoteChangedError ||
          bookingSubmitStage === 'submitAppointmentRequest' && Boolean(repository.lastUpsertBody?.includes('Deposit quote has changed') || repository.lastUpsertBody?.includes('Deposit payment required'))
        if (quoteChanged) {
          bookingSubmissionRef.current = null
          retryDepositQuote()
          setAppointmentError('The deposit or refund policy changed. Review the updated details and confirm again.')
          setAppointmentSuccess(null)
          return
        }
        if (repository.lastUpsertCode === 409 && bookingSubmitStage === 'submitAppointmentRequest') {
          setAppointmentTimeDraft('')
          refreshBookingAvailability()
        }
        setAppointmentError(repository.lastUpsertCode === 409 && bookingSubmitStage === 'submitAppointmentRequest'
          ? 'This time is no longer available. Please select another time.'
          : 'Booking request failed. Please check your connection.')
        setAppointmentSuccess(null)
      } finally {
        if (bookingSubmissionRef.current) bookingSubmissionRef.current.inFlight = false
        setAppointmentsRefreshing(false)
      }
    }

    async function saveAppointmentSettings(
      value?: ShowcaseAppointmentSettingsSaveInput, options: { quietSuccess?: boolean; deferLocalUntilSaved?: boolean } = {}
    ): Promise<boolean> {
      if (guardOfflineWriteOperation()) return false
      if (!value) return saveAppointmentSettingsToCloud()

      const issue = validateBookingSettings(value)
      if (issue) {
        showSnackbar(issue.message)
        return false
      }
      const zone = value.storeTimeZone?.trim()
      const duration = value.defaultDurationMinutes
      const breakStart = value.breakStartTime
      const breakEnd = value.breakEndTime
      const normalizedHours = normalizeAppointmentAvailableHoursText(value.availableHoursText)
      const nextSettings = currentAppointmentSettingsForCloud({
        enabled: value.enabled,
        bookingWindowDays: value.bookingWindowDays,
        availableStartTime: normalizedHours.start,
        availableEndTime: normalizedHours.end,
        ...(breakStart === undefined ? {} : { breakStartTime: breakStart }),
        ...(breakEnd === undefined ? {} : { breakEndTime: breakEnd }),
        slotIntervalMinutes: value.slotIntervalMinutes,
        closedDays: value.closedDays,
        minimumNotice: value.minimumNotice,
        ...(duration === undefined ? {} : { defaultDurationMinutes: duration }),
        ...(zone ? { storeTimeZone: zone } : {}),
        ...(value.employeeBookingEnabled === undefined ? {} : { employeeBookingEnabled: value.employeeBookingEnabled }),
        ...(value.reminderMode === undefined ? {} : { reminderMode: value.reminderMode })
      })

      return saveAppointmentSettingsToCloud(nextSettings, options)
    }

    async function refreshAppointments(): Promise<void> {
      if (isAdminLoggedIn) {
        await refreshAdminAppointmentsFromCloud()
      } else {
        await refreshCustomerAppointmentsFromCloud()
      }

      showSnackbar('Bookings refreshed.')
    }

    async function updateAppointmentStatus(appointmentIdInput: string, statusInput: string,
      changes?: { employeeId: string | null; updatedAt: string; schedule?: { date: string; time: string } }): Promise<boolean> {
      if (!isWriteAllowed) return false
      if (bookingMutationRef.current || guardOfflineWriteOperation()) return false

      const appointmentId = appointmentIdInput.trim()
      const statusLabel = appointmentsStatusFromCloud(statusInput)
      const status = appointmentsStatusToCloud(statusLabel)
      const target = merchantBookingById(appointmentId)
      if (!appointmentId || !status || !target) return false
      if (changes && (!changes.updatedAt || target.updatedAt !== changes.updatedAt)) {
        await refreshAdminAppointmentsFromCloud()
        showSnackbar('Booking changed. Review the latest details.')
        return false
      }
      if (target.status === status && !changes?.employeeId && !changes?.schedule) return true
      if (!target.updatedAt || (target.status === 'cancelled' && target.cancelledBy === 'customer')) {
        await refreshAdminAppointmentsFromCloud()
        if (bookingMutationStoreRef.current === storeId && isMountedRef.current) {
          showSnackbar('Booking changed. Please review the latest status.')
        }
        return false
      }

      const token = Symbol('booking-status')
      bookingMutationRef.current = token
      const isCurrent = () => bookingMutationRef.current === token &&
        bookingMutationStoreRef.current === storeId && isMountedRef.current
      setAppointmentStatusSubmittingId(appointmentId)

      try {
        const validSession = await ensureValidMerchantSessionLoadedForCloud()
        if (!validSession) {
          if (isCurrent()) {
            setStatusMessage(merchantSessionEnsureFailureMessage())
            showSnackbar(merchantSessionEnsureSnackbarMessage())
          }
          return false
        }
        if (!isCurrent()) return false
        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)

        const change = {
          storeId, appointmentId, status,
          expectedStatus: target.status, expectedUpdatedAt: target.updatedAt
        }
        const save = () => changes
          ? repository.saveBookingChanges({ storeId, bookingId: appointmentId, employeeId: changes.employeeId,
              status, updatedAt: changes.updatedAt, schedule: changes.schedule })
          : repository.updateAppointmentStatus(change)
        let ok = await save()
        if (!ok && (changes ? [401, 403].includes(repository.lastUpsertCode || 0) : repository.lastUpsertCode !== 409)) {
          const detail = `code=${repository.lastUpsertCode ?? 'unknown'}`
          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail),
            operation: save,
            isSuccess: (value: boolean) => value
          })
          ok = retry.status === 'retried_success'
        }
        if (!ok) {
          if (isCurrent()) {
            await refreshAdminAppointmentsFromCloud()
            setStatusMessage('Booking changed or could not be updated. Review the latest status.')
            showSnackbar('Booking changed or could not be updated.')
          }
          return false
        }

        invalidateBookingReadCaches()
        // The database has committed. Notification failure must never roll it back in the UI.
        const changed = withAppointmentStatus([target], appointmentId, status, 'merchant',
          status === 'cancelled' ? Date.now() : null)[0]
        let pushFailed = false
        if (target.status !== status && changed && isCustomerBookingAlertStatus(statusLabel)) {
          try {
            await dispatchAppointmentStatusPushToCustomer(changed, statusLabel)
          } catch (error) {
            pushFailed = true
            console.warn('Booking updated but notification failed.', error)
          }
        }
        if (isCurrent()) {
          await refreshAdminAppointmentsFromCloud()
          const message = pushFailed ? 'Booking updated, but notification failed.' : changes ? 'Appointment changes saved.' : 'Appointment status updated.'
          setStatusMessage(message)
          showSnackbar(message)
        }
        return true
      } catch (error) {
        console.error('Booking status update failed.', error)
        if (isCurrent()) {
          await refreshAdminAppointmentsFromCloud()
          setStatusMessage('Booking status update failed.')
          showSnackbar('Booking status update failed.')
        }
        return false
      } finally {
        if (bookingMutationRef.current === token) {
          bookingMutationRef.current = null
          if (bookingMutationStoreRef.current === storeId && isMountedRef.current) setAppointmentStatusSubmittingId(null)
        }
      }
    }

    async function handleUnpaidBooking(appointmentId: string, action: 'resume_checkout' | 'cancel_checkout'): Promise<boolean> {
      if (bookingMutationRef.current || guardOfflineWriteOperation()) return false
      const target = appointmentRequests.find(item => item.id === appointmentId && item.clientId.trim() === clientId.trim())
      if (!target || target.deposit?.state !== 'awaiting') {
        await refreshCustomerAppointmentsFromCloud()
        return false
      }
      const token = Symbol('unpaid-booking')
      bookingMutationRef.current = token
      const isCurrent = () => bookingMutationRef.current === token &&
        bookingMutationStoreRef.current === storeId && isMountedRef.current
      setAppointmentStatusSubmittingId(appointmentId)
      try {
        const result = await repository.bookingPaymentAction(storeId, action, { bookingId: appointmentId }, clientId) as
          { state?: string; url?: string }
        if (!isCurrent()) return false
        if (action === 'resume_checkout' && result.state === 'awaiting' && result.url) {
          redirectToBookingCheckout(result)
          return true
        }
        await refreshCustomerAppointmentsFromCloud()
        if (isCurrent()) {
          const message = result.state === 'expired' ? 'Payment reservation expired or cancelled.' :
            result.state === 'paid' ? 'Deposit paid. Booking request sent.' : 'Payment is being checked. Please refresh your bookings.'
          setStatusMessage(message)
          showSnackbar(message)
        }
        return result.state === 'expired'
      } catch (error) {
        console.warn('Unable to update unpaid booking.', error)
        if (isCurrent()) {
          await refreshCustomerAppointmentsFromCloud()
          showSnackbar('Unable to update payment. Please try again.')
        }
        return false
      } finally {
        if (bookingMutationRef.current === token) {
          bookingMutationRef.current = null
          if (bookingMutationStoreRef.current === storeId && isMountedRef.current) setAppointmentStatusSubmittingId(null)
        }
      }
    }

    async function cancelCustomerBooking(appointmentIdInput: string): Promise<boolean> {
      if (bookingMutationRef.current) return false
      const appointmentId = appointmentIdInput.trim()
      const currentClientId = clientId.trim()
      const target = appointmentRequests.find(item => item.id === appointmentId && item.clientId.trim() === currentClientId)
      if (target?.deposit?.state === 'awaiting') return handleUnpaidBooking(appointmentId, 'cancel_checkout')
      if (!target || !canCancelCustomerBooking(target) || !target.updatedAt) {
        await refreshCustomerAppointmentsFromCloud()
        showSnackbar('This booking changed. Please review the latest status.')
        return false
      }
      if (guardOfflineWriteOperation()) {
        showSnackbar('You are offline. Please reconnect and try again.')
        return false
      }

      const token = Symbol('booking-cancel')
      bookingMutationRef.current = token
      const isCurrent = () => bookingMutationRef.current === token &&
        bookingMutationStoreRef.current === storeId && isMountedRef.current
      setAppointmentStatusSubmittingId(appointmentId)
      try {
        const ok = await repository.cancelAppointmentByCustomer({
          storeId, appointmentId, clientId: currentClientId, expectedUpdatedAt: target.updatedAt
        })
        if (!ok) {
          if (isCurrent()) {
            await refreshCustomerAppointmentsFromCloud()
            setStatusMessage('Booking changed or could not be cancelled. Review the latest status.')
            showSnackbar('Booking changed or could not be cancelled.')
          }
          return false
        }

        invalidateBookingReadCaches()
        const cancelled = withAppointmentStatus([target], appointmentId, 'cancelled', 'customer', Date.now())[0]
        let pushFailed = false
        if (cancelled) {
          try {
            await dispatchCustomerCancelledAppointmentPushToMerchant(cancelled)
          } catch (error) {
            pushFailed = true
            console.warn('Booking cancelled but notification failed.', error)
          }
        }
        if (isCurrent()) {
          await refreshCustomerAppointmentsFromCloud()
          const message = pushFailed ? 'Booking cancelled, but notification failed.' : 'Booking cancelled.'
          setStatusMessage(message)
          showSnackbar(message)
        }
        return true
      } catch (error) {
        console.error('Booking cancellation failed.', error)
        if (isCurrent()) {
          await refreshCustomerAppointmentsFromCloud()
          setStatusMessage('Booking cancellation failed.')
          showSnackbar('Booking cancellation failed.')
        }
        return false
      } finally {
        if (bookingMutationRef.current === token) {
          bookingMutationRef.current = null
          if (bookingMutationStoreRef.current === storeId && isMountedRef.current) setAppointmentStatusSubmittingId(null)
        }
      }
    }

    function applyCloudAppointmentSettings(settingsInput: CloudAppointmentSettings | null): void {
      const settings = settingsInput || defaultAppointmentSettings(storeId)
      if (settingsInput) cacheAppointmentSettings(settingsInput)

      setAppointmentSettings(settings)
      setAppointmentsEnabled(settings.enabled)
      setAppointmentBookingWindowDays(settings.bookingWindowDays)
      setAppointmentAvailableHoursText(`${settings.availableStartTime} - ${settings.availableEndTime}`)
      setAppointmentSlotIntervalMinutes(settings.slotIntervalMinutes)
      setAppointmentClosedDays(settings.closedDays)
      setAppointmentMinimumNotice(settings.minimumNotice)
    }

    function formatAppointmentPushShortTime(
      dateInput: string | number | Date | null | undefined,
      timeInput: string | null | undefined
    ): string {
      const combined = formatShowcaseDateAndTimeParts(dateInput, timeInput)
      const date = parseShowcaseDateInput(dateInput)
      const rawTime = String(timeInput || '').trim()

      if (!date) return combined || rawTime

      const now = new Date()
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
      const diffDays = Math.round((targetDay.getTime() - today.getTime()) / 86400000)
      const timeText = rawTime || date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      })

      if (diffDays === 0) return timeText ? `Today ${timeText}` : 'Today'
      if (diffDays === 1) return timeText ? `Tomorrow ${timeText}` : 'Tomorrow'

      return combined
    }

  function formatNewAppointmentMerchantPushBody(appointment: CloudAppointmentRequest): string {
    const customerName = String(appointment.customerName || '').trim() || 'A customer'
    const serviceTitle = String(appointment.serviceTitle || '').trim()
    const shortTime = formatAppointmentPushShortTime(appointment.preferredDate, appointment.preferredTime)
    const parts = [
      customerName,
      serviceTitle,
      shortTime
    ].map(value => String(value || '').trim()).filter(Boolean)

    if (parts.length > 0) return parts.join(' · ')

    return 'A customer submitted a booking request'
  }

  function formatCancelledAppointmentMerchantPushBody(appointment: CloudAppointmentRequest): string {
    const customerName = String(appointment.customerName || '').trim() || 'A customer'
    const serviceTitle = String(appointment.serviceTitle || '').trim()
    const shortTime = formatAppointmentPushShortTime(appointment.preferredDate, appointment.preferredTime)
    const parts = [
      customerName,
      serviceTitle,
      shortTime
    ].map(value => String(value || '').trim()).filter(Boolean)

    if (parts.length > 0) {
      return parts.join(' · ')
    }

    return 'A customer booking request'
  }

    function formatAppointmentStatusCustomerPushBody(appointment: CloudAppointmentRequest): string {
      const serviceTitle = String(appointment.serviceTitle || '').trim()
      const shortTime = formatAppointmentPushShortTime(appointment.preferredDate, appointment.preferredTime)
      const parts = [
        serviceTitle,
        shortTime
      ].map(value => String(value || '').trim()).filter(Boolean)

      if (parts.length > 0) return parts.join(' · ')

      return 'Your booking was updated'
    }

    function appointmentPushTimeText(valueInput: number | string | null | undefined): string {
      if (typeof valueInput === 'number') {
        return formatDateTimeText(valueInput) || 'Just now'
      }

      if (typeof valueInput === 'string' && valueInput.trim()) {
        return valueInput.trim()
      }

      return 'Just now'
    }

    function appointmentStatusFromCloud(valueInput: string | null | undefined): string {
      return appointmentsStatusFromCloud(valueInput)
    }

    function appointmentStatusLabelForAdminFilter(valueInput: string | null | undefined): string {
      return appointmentStatusFromCloud(valueInput)
    }

    function currentAppointmentSettingsForCloud(
      overrides: Partial<CloudAppointmentSettings> = {}
    ): CloudAppointmentSettings {
      return buildCloudAppointmentSettings({
        ...appointmentSettings,
        storeId,
        enabled: appointmentsEnabled,
        bookingWindowDays: appointmentBookingWindowDays,
        slotIntervalMinutes: appointmentSlotIntervalMinutes,
        closedDays: appointmentClosedDays,
        minimumNotice: appointmentMinimumNotice
      }, appointmentAvailableHoursText, overrides, nowMillis())
    }

    function applyAppointmentSettingsLocally(settings: CloudAppointmentSettings): void {
      setAppointmentSettings(settings)
      setAppointmentsEnabled(settings.enabled)
      setAppointmentBookingWindowDays(settings.bookingWindowDays)
      setAppointmentAvailableHoursText(`${settings.availableStartTime} - ${settings.availableEndTime}`)
      setAppointmentSlotIntervalMinutes(settings.slotIntervalMinutes)
      setAppointmentClosedDays(settings.closedDays)
      setAppointmentMinimumNotice(settings.minimumNotice)
    }

    function customerAppointmentDateChoices(): ShowcaseAppointmentDateOption[] {
      return bookingDateChoices()
    }

    function customerAppointmentRuleSummary(): string {
      return appointmentRuleSummary(appointmentsEnabled, appointmentSettings)
    }

    function customerAppointmentTimeOptions(dateValue?: string | null): string[] {
      return bookingTimeChoices(dateValue || appointmentDateDraft)
    }

    function filteredAdminAppointments(): ShowcaseAppointmentCard[] {
      return filterAppointmentCards(appointmentCards, {
        audience: 'merchant',
        date: appointmentAdminDateFilter,
        historyDate: appointmentAdminHistoryDateFilter,
        status: appointmentAdminStatusFilter,
        service: appointmentAdminServiceFilter,
        today: merchantBookingToday
      }).filter(item => appointmentAdminEmployeeFilter === 'all' ||
        (appointmentAdminEmployeeFilter === 'unassigned' ? !item.employeeId : item.employeeId === appointmentAdminEmployeeFilter))
    }

    function filteredCustomerAppointments(): ShowcaseAppointmentCard[] {
      return filterAppointmentCards(customerAppointmentCards, {
        audience: 'customer',
        date: appointmentCustomerDateFilter,
        status: appointmentCustomerStatusFilter,
        service: appointmentCustomerServiceFilter,
        today: appointmentLocalDateKey(new Date())
      })
    }

    function currentAdminAppointmentCloudFilters(input: {
      dateFilter?: string | null
      statusFilter?: string | null
      serviceFilter?: string | null
      historyDateFilter?: string | null
      employee?: string | null
    } = {}): AppointmentCloudQueryFilters {
      const dateFilter = String(input.dateFilter ?? appointmentAdminDateFilter).trim() || 'All'
      const statusFilter = String(input.statusFilter ?? appointmentAdminStatusFilter).trim() || 'All'
      const serviceFilter = String(input.serviceFilter ?? appointmentAdminServiceFilter).trim() || 'All'
      const historyDateFilter = input.historyDateFilter === undefined
        ? appointmentAdminHistoryDateFilter
        : input.historyDateFilter

      return {
        employee: input.employee ?? appointmentAdminEmployeeFilter,
        ...appointmentDateRange(dateFilter, historyDateFilter, merchantBookingToday),
        status: appointmentCloudStatusFilterFromUi(statusFilter),
        cancelledBy: appointmentCloudCancelledByFilterFromUi(statusFilter),
        cancelledByNot: appointmentCloudCancelledByNotFilterFromUi(statusFilter),
        serviceTitle: appointmentCloudServiceFilterFromUi(serviceFilter)
      }
    }

    function currentCustomerAppointmentCloudFilters(input: {
      dateFilter?: string | null
      statusFilter?: string | null
      serviceFilter?: string | null
    } = {}): AppointmentCloudQueryFilters {
      const dateFilter = String(input.dateFilter ?? appointmentCustomerDateFilter).trim() || 'All'
      const statusFilter = String(input.statusFilter ?? appointmentCustomerStatusFilter).trim() || 'All'
      const serviceFilter = String(input.serviceFilter ?? appointmentCustomerServiceFilter).trim() || 'All'

      return {
        ...appointmentCloudDateFiltersFromUi(dateFilter, null),
        status: appointmentCloudStatusFilterFromUi(statusFilter),
        cancelledBy: appointmentCloudCancelledByFilterFromUi(statusFilter),
        cancelledByNot: appointmentCloudCancelledByNotFilterFromUi(statusFilter),
        serviceTitle: appointmentCloudServiceFilterFromUi(serviceFilter)
      }
    }

    function appointmentFilterRowsToFutureDateOptions(
      rows: CloudAppointmentFilterRow[],
      statusFilterInput: string = 'All',
      serviceFilterInput: string = 'All',
      today: string = appointmentLocalDateKey(new Date())
    ): string[] {

      return [
        'All',
        ...Array.from(
          new Set(
            rows
              .filter(item => appointmentFilterRowMatchesStatus(item, statusFilterInput))
              .filter(item => appointmentFilterRowMatchesService(item, serviceFilterInput))
              .map(item => item.preferredDate.trim())
              .filter(value => value && value >= today)
          )
        ).sort((left, right) => left.localeCompare(right))
      ]
    }

    function appointmentFilterRowMatchesDate(
      row: CloudAppointmentFilterRow,
      dateFilterInput: string,
      historyDateInput: string | null = null
    ): boolean {
      const today = appointmentLocalDateKey(new Date())
      const historyDate = String(historyDateInput || '').trim()
      const dateFilter = historyDate || String(dateFilterInput || '').trim() || 'All'

      if (dateFilter === 'History') return row.preferredDate < today
      if (dateFilter === 'All') return row.preferredDate >= today

      return row.preferredDate === dateFilter
    }

    function appointmentFilterRowsToServiceOptions(
      rows: CloudAppointmentFilterRow[],
      dateFilterInput: string,
      statusFilterInput: string,
      historyDateInput: string | null = null
    ): string[] {
      return [
        'All',
        ...Array.from(
          new Set(
            rows
              .filter(item => appointmentFilterRowMatchesDate(item, dateFilterInput, historyDateInput))
              .filter(item => appointmentFilterRowMatchesStatus(item, statusFilterInput))
              .map(item => item.serviceTitle.trim() || 'General appointment')
              .filter(Boolean)
          )
        )
      ]
    }

    function resetAdminAppointmentsPaginationForFirstPage(itemsLength: number): void {
      setAdminAppointmentsPagination({
        nextOffset: itemsLength,
        hasMore: itemsLength >= SHOWCASE_PAGE_SIZE.merchantAppointments,
        isLoadingMore: false
      })
    }

    function resetCustomerAppointmentsPaginationForFirstPage(itemsLength: number): void {
      setCustomerAppointmentsPagination({
        nextOffset: itemsLength,
        hasMore: itemsLength >= SHOWCASE_PAGE_SIZE.clientAppointments,
        isLoadingMore: false
      })
    }

    function onAppointmentAdminDateFilterChange(value: string): void {
      const nextDateFilter = value.trim() || 'All'

      setAppointmentAdminDateFilter(nextDateFilter)
      setAppointmentAdminHistoryDateFilter(null)

      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
        dateFilter: nextDateFilter,
        historyDateFilter: null,
      }))
    }

    function onAppointmentAdminHistoryDateClear(): void {
      setAppointmentAdminHistoryDateFilter(null)
      setAppointmentAdminDateFilter('All')

      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
        dateFilter: 'All',
        historyDateFilter: null,
      }))
    }

    function onAppointmentAdminHistoryDateSelected(value: string): void {
      const safeValue = value.trim()

      if (!/^\d{4}-\d{2}-\d{2}$/.test(safeValue)) return

      setAppointmentAdminHistoryDateFilter(safeValue)
      setAppointmentAdminDateFilter('All')

      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
        dateFilter: 'All',
        historyDateFilter: safeValue,
      }))
    }

    function onAppointmentAdminServiceFilterChange(value: string): void {
      const nextServiceFilter = value.trim() || 'All'

      setAppointmentAdminServiceFilter(nextServiceFilter)

      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
        serviceFilter: nextServiceFilter
      }))
    }

    function onAppointmentAdminStatusFilterChange(value: string): void {
      const nextStatusFilter = value.trim() || 'All'

      setAppointmentAdminStatusFilter(nextStatusFilter)

      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({
        statusFilter: nextStatusFilter
      }))
    }

    function onAppointmentAvailableHoursTextChange(value: string): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const normalizedHours = normalizeAppointmentAvailableHoursText(value)
      const nextSettings = currentAppointmentSettingsForCloud({
        availableStartTime: normalizedHours.start,
        availableEndTime: normalizedHours.end
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage('Available hours updated.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }

    function onAppointmentBookingWindowDaysChange(value: number): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const safeDays = normalizeAppointmentBookingWindowDays(value)
      const nextSettings = currentAppointmentSettingsForCloud({
        bookingWindowDays: safeDays
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage('Booking window updated.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }

    function onAppointmentClosedDayToggle(value: string): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const nextClosedDays = nextClosedDaysAfterToggle(appointmentClosedDays, value)
      const nextSettings = currentAppointmentSettingsForCloud({
        closedDays: nextClosedDays
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage('Closed days updated.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }

    function onAppointmentContactDraftChange(value: string): void {
      setAppointmentContactDraft(value)
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentAdminEmployeeFilterChange(value: string): void {
      const employee = value.trim() || 'all'
      setAppointmentAdminEmployeeFilter(employee)
      void refreshAdminAppointmentsFromCloud(null, currentAdminAppointmentCloudFilters({ employee }))
    }

    function onAppointmentCustomerDateFilterChange(value: string): void {
      const nextDateFilter = value.trim() || 'All'

      setAppointmentCustomerDateFilter(nextDateFilter)

      void refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters({
        dateFilter: nextDateFilter
      }))
    }

    function onAppointmentCustomerServiceFilterChange(value: string): void {
      const nextServiceFilter = value.trim() || 'All'

      setAppointmentCustomerServiceFilter(nextServiceFilter)

      void refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters({
        serviceFilter: nextServiceFilter
      }))
    }

    function onAppointmentCustomerStatusFilterChange(value: string): void {
      const nextStatusFilter = value.trim() || 'All'

      setAppointmentCustomerStatusFilter(nextStatusFilter)
      setAppointmentCustomerDateFilter('All')
      setAppointmentCustomerServiceFilter('All')

      void refreshCustomerAppointmentsFromCloud(null, currentCustomerAppointmentCloudFilters({
        dateFilter: 'All',
        statusFilter: nextStatusFilter,
        serviceFilter: 'All'
      }))
    }

    function onAppointmentDateDraftChange(value: string): void {
      setAppointmentDateDraft(value)
      setAppointmentTimeDraft('')
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentMinimumNoticeChange(value: string): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const safeValue = normalizeAppointmentMinimumNotice(value)
      const nextSettings = currentAppointmentSettingsForCloud({
        minimumNotice: safeValue
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage('Minimum notice updated.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }

    function onAppointmentNameDraftChange(value: string): void {
      setAppointmentNameDraft(value)
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentNoteDraftChange(value: string): void {
      setAppointmentNoteDraft(value)
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentServiceDraftChange(value: string): void {
      setAppointmentServiceDraft(value)
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentSlotIntervalMinutesChange(value: number): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const safeMinutes = normalizeAppointmentSlotIntervalMinutes(value)
      const nextSettings = currentAppointmentSettingsForCloud({
        slotIntervalMinutes: safeMinutes
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage('Slot interval updated.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }

    function onAppointmentTimeDraftChange(value: string): void {
      setAppointmentTimeDraft(value)
      setAppointmentError(null)
      setAppointmentSuccess(null)
    }

    function onAppointmentsEnabledChange(value: boolean): void {
      if (guardOfflineWriteOperation()) {
        return
      }

      const nextSettings = currentAppointmentSettingsForCloud({
        enabled: value
      })

      applyAppointmentSettingsLocally(nextSettings)
      setStatusMessage(value ? 'Appointment booking enabled.' : 'Appointment booking disabled.')

      void saveAppointmentSettingsToCloud(nextSettings)
    }


    function cachedAppointmentsForFilters(scope: string, filters: AppointmentCloudQueryFilters): CloudAppointmentRequest[] {
      return loadScopedAppointments(storeId, scope).filter(item =>
        (!filters.preferredDate || item.preferredDate === filters.preferredDate) &&
        (!filters.preferredDateGte || item.preferredDate >= filters.preferredDateGte) &&
        (!filters.preferredDateLt || item.preferredDate < filters.preferredDateLt) &&
        (!filters.status || item.status === filters.status) &&
        (!filters.cancelledBy || item.cancelledBy === filters.cancelledBy) &&
        (!filters.cancelledByNot || item.cancelledBy !== filters.cancelledByNot) &&
        (!filters.serviceTitle || item.serviceTitle === filters.serviceTitle) &&
        (!filters.employee || filters.employee === 'all' || (filters.employee === 'unassigned' ? !item.employeeId : item.employeeId === filters.employee)))
    }

    async function refreshAdminAppointmentsFromCloud(
      statusMessageOverride: string | null = null,
      filtersInput: AppointmentCloudQueryFilters = currentAdminAppointmentCloudFilters(),
      background = false
    ): Promise<void> {
      const requests = bookingListRequestSeqRef.current
      if (background && requests.merchantRefreshing != null) return
      const seq = ++requests.merchant
      requests.merchantRefreshing = seq
      requests.merchantMore = null
      const cache = bookingReadCacheRef.current
      const version = cache.version()
      const key = showcaseReadKey(storeId, appointmentCacheScope, 'merchant', filtersInput)
      const cached = appointmentCacheScope?.startsWith('merchant:') ? cache.get(key) : undefined
      const local = !cached && appointmentCacheScope?.startsWith('merchant:') && isAdminLoggedInRef.current
        ? cachedAppointmentsForFilters(appointmentCacheScope, filtersInput) : []
      setAppointmentRequests(cached ? sortedAppointmentsForStorage(cached.rows) : local)
      setAdminAppointmentsPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
        { nextOffset: 0, hasMore: false, isLoadingMore: false })
      const current = () => bookingListRequestSeqRef.current === requests && requests.merchant === seq && cache.version() === version
      if (!background) setAppointmentsRefreshing(true)
      try {
        const validSession = await ensureValidMerchantSessionLoadedForCloud()
        if (!current()) return
        if (!validSession) {
          setStatusMessage(merchantSessionEnsureFailureMessage())
          setAdminAppointmentFilterRows([])
          return
        }
        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)
        void repository.fetchAppointmentSettings(storeId).then(settings => {
          if (current() && settings) applyCloudAppointmentSettings(settings)
        }).catch(error => { if (current()) console.warn('Appointment settings refresh failed.', error) })
        void repository.fetchAppointmentFilterRows({ storeId, merchant: true }).then(rows => {
          if (current()) setAdminAppointmentFilterRows(rows)
        }).catch(error => { if (current()) console.warn('Appointment filters refresh failed.', error) })
        const snapshot = await refreshScopedPagedRead(offset => repository.fetchAppointmentRequests({
          orderedForList: true, storeId, merchant: true,
          preferredDate: filtersInput.preferredDate, preferredDateGte: filtersInput.preferredDateGte,
          preferredDateLt: filtersInput.preferredDateLt, status: filtersInput.status,
          cancelledBy: filtersInput.cancelledBy, cancelledByNot: filtersInput.cancelledByNot,
          serviceTitle: filtersInput.serviceTitle, employee: filtersInput.employee,
          limit: SHOWCASE_PAGE_SIZE.merchantAppointments, offset,
          onPageReady: !cached && offset === 0 ? rows => {
            if (!current()) return
            const first = sortedAppointmentsForStorage(rows)
            setAppointmentRequests(first)
            void hydrateAppointmentLinkedDishesFromRequests(first)
          } : undefined
        }), SHOWCASE_PAGE_SIZE.merchantAppointments, cached, item => item.id, current, cache, key, background)
        if (!snapshot || !current()) return
        cache.set(key, snapshot, version)
        const rows = sortedAppointmentsForStorage(snapshot.rows)
        setAppointmentRequests(rows)
        setAdminAppointmentsPagination(pagedReadPagination(snapshot))
        saveAppointmentsToStorage(storeId, rows, 'merchant:' + validSession.authUserId)
        void hydrateAppointmentLinkedDishesFromRequests(rows)
        void refreshAdminBookingBadge()
        if (!background) setStatusMessage(statusMessageOverride || 'Appointments refreshed.')
      } catch (error) {
        if (!current()) return
        const message = error instanceof Error ? error.message : 'Appointments refresh failed.'
        setStatusMessage(message)
        if (!background) showSnackbar(message)
      } finally {
        if (requests.merchantRefreshing === seq) requests.merchantRefreshing = null
        if (current()) {
          setAppointmentsRefreshing(false)
          if (cached) setAdminAppointmentsPagination(pagedReadPagination(cache.get(key) ?? cached))
        }
      }
    }

    async function refreshCustomerAppointmentsFromCloud(
      statusMessageOverride: string | null = null,
      filtersInput: AppointmentCloudQueryFilters = currentCustomerAppointmentCloudFilters(),
      background = false
    ): Promise<void> {
      if (!clientId) return
      const requests = bookingListRequestSeqRef.current
      if (background && requests.customerRefreshing != null) return
      const seq = ++requests.customer
      requests.customerRefreshing = seq
      requests.customerMore = null
      const cache = bookingReadCacheRef.current
      const version = cache.version()
      const key = showcaseReadKey(storeId, 'client:' + clientId, 'customer', filtersInput)
      const diskRevision = customerBookingCacheRevision(storeId, clientId)
      const memory = cache.get(key)
      const persisted = memory ? undefined : loadCustomerBookingSnapshot(storeId, clientId, key)
      // A restored deposit summary must be verified before booking actions are enabled.
      const cached = memory ?? (persisted ? {
        ...persisted, rows: persisted.rows.map(row => ({ ...row, depositStatusUnavailable: true }))
      } : undefined)
      if (cached) cache.set(key, cached, version)
      const local = cached ? [] : cachedAppointmentsForFilters('client:' + clientId, filtersInput)
      setAppointmentRequests(cached ? sortedAppointmentsForStorage(cached.rows) : local)
      setCustomerAppointmentsPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
        { nextOffset: 0, hasMore: false, isLoadingMore: false })
      const current = () => bookingListRequestSeqRef.current === requests && requests.customer === seq && cache.version() === version
      if (!background) setAppointmentsRefreshing(true)
      try {
        void repository.fetchAppointmentSettings(storeId).then(settings => {
          if (current() && settings) applyCloudAppointmentSettings(settings)
        }).catch(error => { if (current()) console.warn('Booking settings refresh failed.', error) })
        void repository.fetchAppointmentFilterRows({ storeId, clientId, merchant: false }).then(rows => {
          if (current()) setCustomerAppointmentFilterRows(rows)
        }).catch(error => { if (current()) console.warn('Booking filters refresh failed.', error) })
        const snapshot = await refreshScopedPagedRead(offset => repository.fetchAppointmentRequests({
          orderedForList: true, storeId, clientId, merchant: false,
          preferredDate: filtersInput.preferredDate, preferredDateGte: filtersInput.preferredDateGte,
          preferredDateLt: filtersInput.preferredDateLt, status: filtersInput.status,
          cancelledBy: filtersInput.cancelledBy, cancelledByNot: filtersInput.cancelledByNot,
          serviceTitle: filtersInput.serviceTitle, limit: SHOWCASE_PAGE_SIZE.clientAppointments, offset,
          onPageReady: !cached && offset === 0 ? rows => {
            if (!current()) return
            const first = sortedAppointmentsForStorage(rows)
            setAppointmentRequests(first)
            void hydrateAppointmentLinkedDishesFromRequests(first)
          } : undefined
        }), SHOWCASE_PAGE_SIZE.clientAppointments, cached, item => item.id, current, cache, key, background, refreshCustomerBookingWindow)
        if (!snapshot || !current()) return
        cache.set(key, snapshot, version)
        if (customerBookingCacheRevision(storeId, clientId) === diskRevision) saveCustomerBookingSnapshot(storeId, clientId, key, snapshot)
        const rows = sortedAppointmentsForStorage(snapshot.rows)
        setAppointmentRequests(rows)
        setCustomerAppointmentsPagination(pagedReadPagination(snapshot))
        saveAppointmentsToStorage(storeId, rows, 'client:' + clientId)
        void hydrateAppointmentLinkedDishesFromRequests(rows)
        if (!background) setStatusMessage(statusMessageOverride || 'Bookings refreshed.')
      } catch (error) {
        if (!current()) return
        const message = error instanceof Error ? error.message : 'Appointments refresh failed.'
        setStatusMessage(message)
        if (!background) showSnackbar(message)
      } finally {
        if (requests.customerRefreshing === seq) requests.customerRefreshing = null
        if (current()) {
          setAppointmentsRefreshing(false)
          if (cached) setCustomerAppointmentsPagination(pagedReadPagination(cache.get(key) ?? cached))
        }
      }
    }

    async function saveAppointmentSettingsToCloud(settingsInput?: CloudAppointmentSettings, options: { quietSuccess?: boolean; deferLocalUntilSaved?: boolean } = {}): Promise<boolean> {
      if (!isWriteAllowed) {
        showSnackbar('This store is read-only.')
        return false
      }
      const nextSettings = settingsInput || currentAppointmentSettingsForCloud()

      setAppointmentSettingsSubmitting(true)
      if (!options.deferLocalUntilSaved) applyAppointmentSettingsLocally(nextSettings)

      try {
        const validSession = await ensureValidMerchantSessionLoadedForCloud()

        if (!validSession) {
          setStatusMessage(merchantSessionEnsureFailureMessage())
          showSnackbar(merchantSessionEnsureSnackbarMessage())
          return false
        }

        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)

        let ok = await repository.upsertAppointmentSettings(nextSettings)

        if (!ok) {
          const detail = [
            repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
            repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
          ].filter(Boolean).join(' ')

          const retry = await retryMerchantCloudOperationAfterAuthRefresh({
            errorInput: new Error(detail || 'Appointment settings save failed.'),
            operation: () => repository.upsertAppointmentSettings(nextSettings),
            isSuccess: (value: boolean) => value
          })

          if (retry.status === 'handled_without_retry') return false

          if (retry.status === 'retried_success') {
            ok = true
          } else {
            throw new Error('Appointment settings save failed.')
          }
        }

        if (options.deferLocalUntilSaved) applyAppointmentSettingsLocally(nextSettings)
        cacheAppointmentSettings(nextSettings)
        invalidateBookingCalendarCache()
        refreshBookingAvailability()
        removePendingSync('appointment-settings-upsert')
        if (!options.quietSuccess) {
          setStatusMessage('Booking settings saved.')
          showSnackbar('Booking settings saved.')
        }
        return true
      } catch (error) {
        if (error instanceof Error && error.message.includes('another device')) {
          removePendingSync('appointment-settings-upsert')
          setStatusMessage(error.message)
          showSnackbar(error.message)
          return false
        }
        if (options.deferLocalUntilSaved) {
          setStatusMessage('Unable to save booking settings. Please retry.')
          showSnackbar('Unable to save booking settings. Please retry.')
          return false
        }
        pushPendingSync({
          id: 'appointment-settings-upsert',
          type: 'appointment-settings-upsert',
          createdAt: nowMillis()
        })

        setStatusMessage('Booking settings saved locally, but cloud sync failed.')
        showSnackbar('Booking settings queued for sync.')
        return false
      } finally {
        setAppointmentSettingsSubmitting(false)
      }
    }

    async function loadMoreCustomerAppointments(): Promise<void> {
      const requests = bookingListRequestSeqRef.current
      const seq = requests.customer
      if (requests.customerRefreshing !== null || requests.customerMore || customerAppointmentsPagination.isLoadingMore || !customerAppointmentsPagination.hasMore) return
      const filters = currentCustomerAppointmentCloudFilters()
      const cache = bookingReadCacheRef.current
      const version = cache.version()
      const key = showcaseReadKey(storeId, 'client:' + clientId, 'customer', filters)
      const diskRevision = customerBookingCacheRevision(storeId, clientId)
      const previous = cache.get(key)
      if (!previous) return
      const token = Symbol()
      requests.customerMore = token
      const current = () => bookingListRequestSeqRef.current === requests && requests.customer === seq &&
        cache.version() === version && cache.get(key) === previous
      setCustomerAppointmentsPagination({ ...pagedReadPagination(previous), isLoadingMore: true })
      try {
        const next = await repository.fetchAppointmentRequests({
          orderedForList: true, storeId, clientId, merchant: false,
          preferredDate: filters.preferredDate, preferredDateGte: filters.preferredDateGte,
          preferredDateLt: filters.preferredDateLt, status: filters.status,
          cancelledBy: filters.cancelledBy, cancelledByNot: filters.cancelledByNot,
          serviceTitle: filters.serviceTitle, limit: SHOWCASE_PAGE_SIZE.clientAppointments, offset: previous.nextOffset
        })
        if (!current()) return
        const snapshot = pagedReadAppend(previous, next, SHOWCASE_PAGE_SIZE.clientAppointments, item => item.id)
        cache.set(key, snapshot, version)
        if (customerBookingCacheRevision(storeId, clientId) === diskRevision) saveCustomerBookingSnapshot(storeId, clientId, key, snapshot)
        const rows = sortedAppointmentsForStorage(snapshot.rows)
        setAppointmentRequests(rows)
        setCustomerAppointmentsPagination(pagedReadPagination(snapshot))
        saveAppointmentsToStorage(storeId, rows, 'client:' + clientId)
        void hydrateAppointmentLinkedDishesFromRequests(rows)
      } catch (error) {
        if (!current()) return
        setCustomerAppointmentsPagination(pagedReadPagination(previous))
        setStatusMessage(error instanceof Error ? error.message : 'Failed to load more bookings.')
      } finally {
        if (requests.customerMore === token) requests.customerMore = null
      }
    }

    async function loadMoreAdminAppointments(): Promise<void> {
      const requests = bookingListRequestSeqRef.current
      const seq = requests.merchant
      if (requests.merchantRefreshing !== null || requests.merchantMore || adminAppointmentsPagination.isLoadingMore || !adminAppointmentsPagination.hasMore) return
      const filters = currentAdminAppointmentCloudFilters()
      const cache = bookingReadCacheRef.current
      const version = cache.version()
      const key = showcaseReadKey(storeId, appointmentCacheScope, 'merchant', filters)
      const previous = cache.get(key)
      if (!previous) return
      const token = Symbol()
      requests.merchantMore = token
      const current = () => bookingListRequestSeqRef.current === requests && requests.merchant === seq &&
        cache.version() === version && cache.get(key) === previous
      setAdminAppointmentsPagination({ ...pagedReadPagination(previous), isLoadingMore: true })
      try {
        const validSession = await ensureValidMerchantSessionLoadedForCloud()
        if (!current()) return
        if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)
        const next = await repository.fetchAppointmentRequests({
          orderedForList: true, storeId, merchant: true,
          preferredDate: filters.preferredDate, preferredDateGte: filters.preferredDateGte,
          preferredDateLt: filters.preferredDateLt, status: filters.status,
          cancelledBy: filters.cancelledBy, cancelledByNot: filters.cancelledByNot,
          serviceTitle: filters.serviceTitle, employee: filters.employee,
          limit: SHOWCASE_PAGE_SIZE.merchantAppointments, offset: previous.nextOffset
        })
        if (!current()) return
        const snapshot = pagedReadAppend(previous, next, SHOWCASE_PAGE_SIZE.merchantAppointments, item => item.id)
        cache.set(key, snapshot, version)
        const rows = sortedAppointmentsForStorage(snapshot.rows)
        setAppointmentRequests(rows)
        setAdminAppointmentsPagination(pagedReadPagination(snapshot))
        if (appointmentCacheScope) saveAppointmentsToStorage(storeId, rows, appointmentCacheScope)
        void hydrateAppointmentLinkedDishesFromRequests(rows)
      } catch (error) {
        if (!current()) return
        setAdminAppointmentsPagination(pagedReadPagination(previous))
        setStatusMessage(error instanceof Error ? error.message : 'Failed to load more bookings.')
      } finally {
        if (requests.merchantMore === token) requests.merchantMore = null
      }
    }

    async function markCustomerBookingsViewed(): Promise<boolean> {
      const currentClientId = clientId.trim()
      if (!currentClientId) return false
      context.notificationBadgeEpochRef.current.booking++
      try {
        const badge = await repository.notificationReceipts({
          storeId, clientId: currentClientId, kind: 'booking', mark: true,
          localKeys: loadSeenAppointmentStatusAlertKeys(storeId, currentClientId)
        })
        context.notificationBadgeEpochRef.current.booking++
        const seen = loadSeenAppointmentStatusAlertKeys(storeId, currentClientId)
        saveSeenAppointmentStatusAlertKeys(storeId, currentClientId, [...seen, ...badge.keys])
        setBookingsEntryDotVisible(badge.count > 0)
        return true
      } catch {
        return false
      }
    }

    async function refreshAdminBookingBadge(): Promise<void> {
      try {
        const badge = await repository.fetchBookingBadge({
          storeId, merchant: true, today: merchantBookingToday
        })
        if (isAdminLoggedInRef.current) applyAdminPendingAppointmentCount(badge.count)
      } catch {
        // Keep the last successful count on a failed refresh.
      }
    }

    async function refreshBookingsEntryDotOnce(): Promise<void> {
      const currentClientId = clientId.trim()

      if (!currentClientId) {
        setBookingsEntryDotVisible(false)
        return
      }

      const epoch = context.notificationBadgeEpochRef.current.booking
      try {
        const seenKeys = loadSeenAppointmentStatusAlertKeys(storeId, currentClientId)
        const badge = await repository.notificationReceipts({
          storeId, clientId: currentClientId, kind: 'booking', localKeys: seenKeys
        })
        if (epoch !== context.notificationBadgeEpochRef.current.booking) return
        if (currentScreenRef.current !== ShowcaseScreens.CustomerBookings &&
            currentScreenRef.current !== ShowcaseScreens.CustomerBookingDetails) {
          saveSeenAppointmentStatusAlertKeys(storeId, currentClientId, [...seenKeys, ...badge.keys])
        }
        setBookingsEntryDotVisible(
          currentScreenRef.current === ShowcaseScreens.CustomerBookings ||
            currentScreenRef.current === ShowcaseScreens.CustomerBookingDetails ? false : badge.count > 0
        )
      } catch {
      }
    }
  function buildShowcaseBookingUiActions(input: ShowcaseBookingUiActionsInput) {
    const {
      onOpenCustomerBookingDetails,
      onOpenAdminBookingDetails,
      closeToHome,
      handleShowcaseBack,
      openDetail,
      bottomNavigationActions,
      copyText,
      setFocusedCustomerAppointmentId,
      openChatFromCustomerBooking,
      setFocusedAdminAppointmentId,
      openChatFromAppointment,
    } = input

    const appointmentsActions: ShowcaseAppointmentsActions = {
      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onServiceChange: onAppointmentServiceDraftChange,

      onNameChange: onAppointmentNameDraftChange,

      onContactChange: onAppointmentContactDraftChange,

      onDateChange: onAppointmentDateDraftChange,

      onTimeChange: onAppointmentTimeDraftChange,
      onRefreshAvailability: refreshBookingAvailability,

      onNoteChange: onAppointmentNoteDraftChange,

      onOpenProductDetail: openDetail,

      onSubmit: () => {
        return submitAppointmentRequest()
      }
    }

    const rescheduleActions = {
      onRescheduleDateChange: (date: string) => {
        setRescheduleDraft(current => current ? { ...current, date, time: '' } : null)
        setRescheduleError(null)
      },
      onRescheduleTimeChange: (time: string) => {
        setRescheduleDraft(current => current ? { ...current, time } : null)
        setRescheduleError(null)
      },
      onRefreshReschedule: refreshReschedule
    }

    async function loadAppointmentCalendarDates(merchant: boolean): Promise<string[]> {
      if (merchant) {
        const session = await ensureValidMerchantSessionLoadedForCloud()
        if (!session) throw new Error(merchantSessionEnsureFailureMessage())
        setStoreMerchantSessionFromAuthSession(session)
        bindMerchantSessionToRepository(repository)
      } else if (!clientId) {
        throw new Error('Customer identity is required.')
      }
      const status = merchant ? appointmentAdminStatusFilter : appointmentCustomerStatusFilter
      const service = merchant ? appointmentAdminServiceFilter : appointmentCustomerServiceFilter
      const employee = merchant ? appointmentAdminEmployeeFilter : 'all'
      return repository.fetchAppointmentCalendarDates({
        storeId, clientId: merchant ? undefined : clientId, merchant,
        status: appointmentCloudStatusFilterFromUi(status),
        cancelledBy: appointmentCloudCancelledByFilterFromUi(status),
        cancelledByNot: appointmentCloudCancelledByNotFilterFromUi(status),
        serviceTitle: appointmentCloudServiceFilterFromUi(service),
        employee: employee === 'all' ? null : employee
      })
    }

    const customerBookingsActions: ShowcaseCustomerBookingsActions = {
      calendarDateScope: JSON.stringify([storeId, 'customer', clientId]),
      calendarDateCache: bookingDateCache,
      onLoadCalendarDates: () => loadAppointmentCalendarDates(false),
      onOpenBookingDetails: onOpenCustomerBookingDetails,
      ...bottomNavigationActions,

      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onRefresh: () => refreshCustomerAppointmentsFromCloud(),

      onCopy: copyText,

      onLoadMore: () => {
        void loadMoreCustomerAppointments()
      },

      onDateFilterChange: onAppointmentCustomerDateFilterChange,

      onStatusFilterChange: onAppointmentCustomerStatusFilterChange,

      onServiceFilterChange: onAppointmentCustomerServiceFilterChange,

      onConsumeFocusedAppointment: () => {
        setFocusedCustomerAppointmentId(null)
      },

      onContactMerchant: appointmentId => {
        openChatFromCustomerBooking(appointmentId)
      },

      onCancelBooking: appointmentId => {
        return cancelCustomerBooking(appointmentId)
      },
      onContinuePayment: async appointmentId => { await handleUnpaidBooking(appointmentId, 'resume_checkout') },

      onOpenAppointmentProductDetail: openDetail
    }

    const adminAppointmentsActions: Omit<ShowcaseAdminAppointmentsActions,
      'onBookingStatusDraftChange' | 'onBookingEmployeeDraftChange' | 'onSaveBookingEditor' |
      'onConfirmBookingExit' | 'onDismissBookingExit'> = {
      calendarDateScope: JSON.stringify([storeId, 'merchant', appointmentCacheScope]),
      calendarDateCache: bookingDateCache,
      onLoadCalendarDates: () => loadAppointmentCalendarDates(true),
      onOpenBookingDetails: onOpenAdminBookingDetails,
      ...rescheduleActions,
      onStartReschedule: startReschedule,
      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onRefresh: () => refreshAdminAppointmentsFromCloud(),

      onCopy: copyText,

      onLoadMore: () => {
        void loadMoreAdminAppointments()
      },

      onEnabledChange: onAppointmentsEnabledChange,

      onBookingWindowDaysChange: onAppointmentBookingWindowDaysChange,

      onAvailableHoursTextChange: onAppointmentAvailableHoursTextChange,

      onSlotIntervalMinutesChange: onAppointmentSlotIntervalMinutesChange,

      onClosedDayToggle: onAppointmentClosedDayToggle,

      onMinimumNoticeChange: onAppointmentMinimumNoticeChange,

      onSettingsSave: value => {
        return saveAppointmentSettings(value)
      },

      onDateFilterChange: onAppointmentAdminDateFilterChange,

      onStatusFilterChange: onAppointmentAdminStatusFilterChange,

      onServiceFilterChange: onAppointmentAdminServiceFilterChange,
      onEmployeeFilterChange: onAppointmentAdminEmployeeFilterChange,

      onHistoryDateSelected: onAppointmentAdminHistoryDateSelected,

      onHistoryDateClear: onAppointmentAdminHistoryDateClear,

      onConsumeFocusedAppointment: () => {
        setFocusedAdminAppointmentId(null)
      },

      onContactCustomer: appointmentId => {
        void openChatFromAppointment(appointmentId)
      },

      onOpenAppointmentProductDetail: openDetail,

      onSaveBookingChanges: (id, status, employeeId, updatedAt, schedule) =>
        updateAppointmentStatus(id, status, { employeeId, updatedAt, schedule }),

      onPending: id => {
        return updateAppointmentStatus(id, 'Pending')
      },

      onConfirm: id => {
        return updateAppointmentStatus(id, 'Confirmed')
      },

      onCancel: id => {
        return updateAppointmentStatus(id, 'Cancelled')
      },

      onComplete: id => {
        return updateAppointmentStatus(id, 'Completed')
      },

      onNoShow: id => {
        return updateAppointmentStatus(id, 'No-show')
      }
    }

    return { appointmentsActions, customerBookingsActions, adminAppointmentsActions }
  }

  async function ensureAdminAppointmentPushTargetVisible(
    appointmentIdInput: string,
    statusFilterInput = 'Pending'
  ): Promise<boolean> {
    const appointmentId = appointmentIdInput.trim()
    if (!appointmentId) return false

    const targetStatusFilter = String(statusFilterInput || 'Pending').trim() || 'Pending'

    const pushFilters = currentAdminAppointmentCloudFilters({
      dateFilter: 'All',
      statusFilter: targetStatusFilter,
      serviceFilter: 'All',
      historyDateFilter: null,
      employee: 'all'
    })

    setAppointmentAdminEmployeeFilter('all')
    setAppointmentAdminDateFilter('All')
    setAppointmentAdminHistoryDateFilter(null)
    setAppointmentAdminStatusFilter(targetStatusFilter)
    setAppointmentAdminServiceFilter('All')
    setFocusedAdminAppointmentId(null)
    setAppointmentsRefreshing(true)

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        setAdminAppointmentFilterRows([])
        return false
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const cloudSettings = await repository.fetchAppointmentSettings(storeId)

      if (cloudSettings) {
        applyCloudAppointmentSettings(cloudSettings)
      }

      const filterRows = await repository.fetchAppointmentFilterRows({
        storeId,
        merchant: true
      })

      setAdminAppointmentFilterRows(filterRows)

      const pageSize = SHOWCASE_PAGE_SIZE.merchantAppointments
      let offset = 0
      let hasMore = true
      let found = false
      let collectedItems: CloudAppointmentRequest[] = []

      while (hasMore && !found) {
        const latest = await repository.fetchAppointmentRequests({
          orderedForList: true,
          storeId,
          merchant: true,
          preferredDate: pushFilters.preferredDate,
          preferredDateGte: pushFilters.preferredDateGte,
          preferredDateLt: pushFilters.preferredDateLt,
          status: pushFilters.status,
          cancelledBy: pushFilters.cancelledBy,
          cancelledByNot: pushFilters.cancelledByNot,
          serviceTitle: pushFilters.serviceTitle,
          limit: pageSize,
          offset
        })

        collectedItems = sortedAppointmentsForStorage(
          mergeUniqueById(collectedItems, latest)
        )

        found = latest.some(item => item.id === appointmentId)
        offset += latest.length
        hasMore = latest.length >= pageSize

        if (!latest.length) {
          break
        }
      }

      if (!collectedItems.length) {
        const cachedItems = loadAppointmentsFromStorage(storeId)

        if (cachedItems.length) {
          setAppointmentRequests(cachedItems)
          resetAdminAppointmentsPaginationForFirstPage(cachedItems.length)
        }

        setStatusMessage('Appointment unavailable.')
        return false
      }

      const sortedItems = sortedAppointmentsForStorage(collectedItems)
      const targetVisible = collectedItems.some(item => item.id === appointmentId)

      setAppointmentRequests(sortedItems)
      persistAppointmentsLocally(storeId, sortedItems)
      void refreshAdminBookingBadge()
      void hydrateAppointmentLinkedDishesFromRequests(sortedItems)
      setAdminAppointmentsPagination({
        nextOffset: offset,
        hasMore,
        isLoadingMore: false
      })

      if (!targetVisible) {
        setStatusMessage('Appointment unavailable.')
      } else {
        setStatusMessage(null)
      }

      return targetVisible
    } catch (error) {
      const cachedItems = loadAppointmentsFromStorage(storeId)

      if (cachedItems.length) {
        setAppointmentRequests(cachedItems)
        resetAdminAppointmentsPaginationForFirstPage(cachedItems.length)
      }

      const message = error instanceof Error
        ? error.message
        : 'Appointments refresh failed.'

      setStatusMessage(message || 'Appointment unavailable.')
      return false
    } finally {
      setAppointmentsRefreshing(false)
    }
  }

  async function ensureCustomerAppointmentPushTargetVisible(
    appointmentIdInput: string,
    statusFilterInput = 'All'
  ): Promise<boolean> {
    const appointmentId = appointmentIdInput.trim()
    if (!appointmentId) return false

    const targetStatusFilter = String(statusFilterInput || 'All').trim() || 'All'

    const pushFilters = currentCustomerAppointmentCloudFilters({
      dateFilter: 'All',
      statusFilter: targetStatusFilter,
      serviceFilter: 'All'
    })

    setAppointmentCustomerDateFilter('All')
    setAppointmentCustomerStatusFilter(targetStatusFilter)
    setAppointmentCustomerServiceFilter('All')
    setFocusedCustomerAppointmentId(null)
    setAppointmentsRefreshing(true)

    try {
      const cloudSettings = await repository.fetchAppointmentSettings(storeId)

      if (cloudSettings) {
        applyCloudAppointmentSettings(cloudSettings)
      }

      const filterRows = await repository.fetchAppointmentFilterRows({
        storeId,
        clientId,
        merchant: false
      })

      setCustomerAppointmentFilterRows(filterRows)

      const pageSize = SHOWCASE_PAGE_SIZE.clientAppointments
      let offset = 0
      let hasMore = true
      let found = false
      let collectedItems: CloudAppointmentRequest[] = []

      while (hasMore && !found) {
        const latest = await repository.fetchAppointmentRequests({
          orderedForList: true,
          storeId,
          clientId,
          merchant: false,
          preferredDate: pushFilters.preferredDate,
          preferredDateGte: pushFilters.preferredDateGte,
          preferredDateLt: pushFilters.preferredDateLt,
          status: pushFilters.status,
          cancelledBy: pushFilters.cancelledBy,
          cancelledByNot: pushFilters.cancelledByNot,
          serviceTitle: pushFilters.serviceTitle,
          limit: pageSize,
          offset
        })

        collectedItems = sortedAppointmentsForStorage(
          mergeUniqueById(collectedItems, latest)
        )

        found = latest.some(item => item.id === appointmentId)
        offset += latest.length
        hasMore = latest.length >= pageSize

        if (!latest.length) {
          break
        }
      }

      if (!collectedItems.length) {
        setStatusMessage('Booking unavailable.')
        return false
      }

      const sortedItems = sortedAppointmentsForStorage(collectedItems)
      const targetVisible = collectedItems.some(item => item.id === appointmentId)

      setAppointmentRequests(sortedItems)
      persistAppointmentsLocally(storeId, sortedItems)
      void hydrateAppointmentLinkedDishesFromRequests(sortedItems)
      setCustomerAppointmentsPagination({
        nextOffset: offset,
        hasMore,
        isLoadingMore: false
      })

      if (!targetVisible) {
        setStatusMessage('Booking unavailable.')
      } else {
        setStatusMessage(null)
      }

      return targetVisible
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Bookings refresh failed.'

      setStatusMessage(message || 'Booking unavailable.')
      return false
    } finally {
      setAppointmentsRefreshing(false)
    }
  }

  return {
    ensureAdminAppointmentPushTargetVisible,
    ensureCustomerAppointmentPushTargetVisible,
    buildShowcaseBookingUiActions,
    openAdminAppointmentManager,
    openCustomerBookings,
    openAppointmentFromSelectedDish,
    openAppointmentForDish,
    submitAppointmentRequest,
    saveAppointmentSettings,
    refreshAppointments,
    updateAppointmentStatus,
    cancelCustomerBooking,
    normalizeAppointmentAvailableHoursText,
    normalizeAppointmentBookingWindowDays,
    normalizeAppointmentSlotIntervalMinutes,
    normalizeAppointmentMinimumNotice,
    normalizeAppointmentClosedDays,
    nextClosedDaysAfterToggle,
    applyCloudAppointmentSettings,
    formatAppointmentPushShortTime,
    formatNewAppointmentMerchantPushBody,
    formatCancelledAppointmentMerchantPushBody,
    formatAppointmentStatusCustomerPushBody,
    appointmentPushTimeText,
    appointmentStatusFromCloud,
    appointmentStatusLabelForAdminFilter,
    currentAppointmentSettingsForCloud,
    applyAppointmentSettingsLocally,
    customerAppointmentDateChoices,
    customerAppointmentRuleSummary,
    customerAppointmentTimeOptions,
    filteredAdminAppointments,
    filteredCustomerAppointments,
    currentAdminAppointmentCloudFilters,
    currentCustomerAppointmentCloudFilters,
    appointmentFilterRowMatchesStatus,
    appointmentFilterRowMatchesService,
    appointmentFilterRowsToFutureDateOptions,
    appointmentFilterRowMatchesDate,
    appointmentFilterRowsToServiceOptions,
    resetAdminAppointmentsPaginationForFirstPage,
    resetCustomerAppointmentsPaginationForFirstPage,
    onAppointmentAdminDateFilterChange,
    onAppointmentAdminHistoryDateClear,
    onAppointmentAdminHistoryDateSelected,
    onAppointmentAdminServiceFilterChange,
    onAppointmentAdminStatusFilterChange,
    onAppointmentAvailableHoursTextChange,
    onAppointmentBookingWindowDaysChange,
    onAppointmentClosedDayToggle,
    onAppointmentContactDraftChange,
    onAppointmentCustomerDateFilterChange,
    onAppointmentCustomerServiceFilterChange,
    onAppointmentCustomerStatusFilterChange,
    onAppointmentDateDraftChange,
    onAppointmentMinimumNoticeChange,
    onAppointmentNameDraftChange,
    onAppointmentNoteDraftChange,
    onAppointmentServiceDraftChange,
    onAppointmentSlotIntervalMinutesChange,
    onAppointmentTimeDraftChange,
    onAppointmentsEnabledChange,
    refreshAdminAppointmentsFromCloud,
    refreshCustomerAppointmentsFromCloud,
    saveAppointmentSettingsToCloud,
    loadMoreCustomerAppointments,
    loadMoreAdminAppointments,
    refreshBookingsEntryDotOnce,
    refreshAdminBookingBadge,
    markCustomerBookingsViewed
  }
}
