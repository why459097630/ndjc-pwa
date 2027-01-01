import type { ShowcaseEmployeeManagement } from './employees'
import type { BookingCalendarData, BookingCalendarRange } from './calendar'
import type {
  ShowcaseBottomBarUiState,
  ShowcaseBottomNavigationActions,
  ShowcaseImageVariants,
  ShowcasePaginationUiState
} from './common'

export type BookingDateCacheEntry = { dates: string[]; updatedAt: number }

export type BookingDateCache = {
  subscribe: (listener: () => void) => () => void
  getVersion: () => number
  read: (key: string) => BookingDateCacheEntry | undefined
  isFresh: (entry: BookingDateCacheEntry) => boolean
  load: (key: string, fetchDates: () => Promise<string[]>, force?: boolean) => Promise<string[]>
}

export type ShowcaseAppointmentProductCard = {
  dishId: string
  title: string
  priceText: string | null
  originalPriceText: string | null
  discountPriceText: string | null
  imageUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
  categoryText: string | null
  isRecommended: boolean
}

export type ShowcaseAppointmentCard = {
  id: string
  depositStatusUnavailable?: boolean
  deposit?: import('./bookingPayments').BookingDepositSummary
  customerName: string
  customerContact: string
  serviceTitle: string
  preferredDate: string
  preferredTime: string
  employeeId?: string | null
  employeeName?: string | null
  updatedAt?: string | null
  timeRangeText?: string
  note: string
  statusLabel: string
  cancelledBy: string | null
  cancelledAt: number | null
  canCancelByCustomer: boolean
  customerCancelStartMs?: number | null
  customerCancelMessage?: string
  depositRefundPolicyText?: string
  depositRefundDeadlineText?: string
  canReschedule?: boolean
  bookingStartMs?: number | null
  noShowAvailableAt?: number | null
  createdAtText: string
  imageUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
  sourceDishId: string | null
  priceText: string | null
  originalPriceText: string | null
  discountPriceText: string | null
  categoryText: string | null
  isRecommended: boolean
  itemAvailable: boolean
}

export type ShowcaseAppointment = ShowcaseAppointmentCard

export type ShowcaseAppointmentDateOption = {
  value: string
  title: string
  subtitle: string
  available: boolean
  reason: string
}

export type ShowcaseAppointmentsUiState = {
  enabled: boolean
  product: ShowcaseAppointmentProductCard | null
  serviceDraft: string
  nameDraft: string
  contactDraft: string
  dateDraft: string
  timeDraft: string
  noteDraft: string
  errorMessage: string | null
  successMessage: string | null
  canSubmit: boolean
  depositQuote?: import('./bookingPayments').BookingDepositQuote | null
  depositQuoteFailed?: boolean
  depositQuoteLoading?: boolean
  bookingItemStatus?: 'checking' | 'available' | 'unavailable' | 'error'
  isSubmitting: boolean

  bookingRuleSummary: string
  dateOptions: ShowcaseAppointmentDateOption[]
  timeOptions: string[]
  timeSlots?: { time: string; available: boolean }[]
  availabilityMessage?: string | null
  availabilityFailed?: boolean
}

export type ShowcaseAppointmentsActions = {
  onRetryDepositQuote?: () => void
  onRetryBookingItem?: () => void
  onBackToHome: () => void
  onBack: () => void
  onServiceChange: (value: string) => void
  onNameChange: (value: string) => void
  onContactChange: (value: string) => void
  onDateChange: (value: string) => void
  onTimeChange: (value: string) => void
  onRefreshAvailability?: () => void
  onNoteChange: (value: string) => void
  onOpenProductDetail: (dishId: string) => void
  onSubmit: () => void | Promise<void>
}

export type ShowcaseRescheduleUiState = {
  bookingId: string
  date: string
  time: string
  dateOptions: ShowcaseAppointmentDateOption[]
  timeOptions: string[]
  timeSlots: { time: string; available: boolean }[]
  refundDeadlinePreview: string | null
  refundDeadlinePassed: boolean
  message: string | null
  failed: boolean
  submitting: boolean
}

export type ShowcaseRescheduleActions = {
  onStartReschedule: (id: string) => void
  onRescheduleDateChange: (date: string) => void
  onRescheduleTimeChange: (time: string) => void
  onRefreshReschedule: () => void
}

export type ShowcaseBookingReminderMode = 'off' | 'both' | `${number}h`

export type ShowcaseMerchantBookingEditorState = {
  status: string
  employeeId: string
  canSave: boolean
  allowedStatuses: string[]
  canEditSchedule: boolean
  saving: boolean
  message: string
  pendingExit: { kind: 'back' | 'home' } | { kind: 'product'; id: string } | null
}

export type ShowcaseAdminAppointmentsUiState = {
  editor?: ShowcaseMerchantBookingEditorState | null
  detailItem?: ShowcaseAppointmentCard | null
  initialListLoading?: boolean
  reschedule?: ShowcaseRescheduleUiState | null
  enabled: boolean
  items: ShowcaseAppointmentCard[]
  statusMessage: string | null
  isRefreshing: boolean
  statusSubmittingId: string | null
  settingsSubmitting: boolean
  settingsReadOnly?: boolean
  focusedAdminAppointmentId: string | null

  bookingWindowDays: number
  availableHoursText: string
  breakStartTime?: string | null
  breakEndTime?: string | null
  slotIntervalMinutes: number
  closedDays: string[]
  minimumNotice: string
  defaultDurationMinutes?: number
  storeTimeZone?: string
  deviceBookingTimeZone?: string
  bookingToday?: string
  employeeBookingEnabled?: boolean
  reminderMode?: ShowcaseBookingReminderMode

  dateFilterOptions: string[]
  statusFilterOptions: string[]
  serviceFilterOptions: string[]

  selectedDateFilter: string
  selectedStatusFilter: string
  selectedServiceFilter: string
  selectedEmployeeFilter: string
  historyDateFilter: string | null

  pagination: ShowcasePaginationUiState
}

export type ShowcaseAppointmentSettingsSaveInput = {
  enabled: boolean
  bookingWindowDays: number
  availableHoursText: string
  breakStartTime?: string | null
  breakEndTime?: string | null
  slotIntervalMinutes: number
  closedDays: string[]
  minimumNotice: string
  defaultDurationMinutes?: number
  storeTimeZone?: string | null
  employeeBookingEnabled?: boolean
  reminderMode?: ShowcaseBookingReminderMode
}

export type ShowcaseBookingSettingsDraft = {
  enabled: boolean
  bookingWindowDays: number
  availableHoursText: string
  breakEnabled: boolean
  breakStartTime: string
  breakEndTime: string
  slotIntervalMinutes: number
  closedDays: string[]
  minimumNotice: string
  defaultDurationMinutes: number
  storeTimeZone: string
  employeeBookingEnabled: boolean
  reminderMode: ShowcaseBookingReminderMode
}

export type BookingSettingsIssue = {
  field: 'zone' | 'hoursStart' | 'hoursEnd' | 'breakStart' | 'breakEnd' | 'duration' | 'reminder' | 'depositValue' | 'depositHours'
  message: string
}

export type ShowcaseBookingSettingsEditor = {
  draft: ShowcaseBookingSettingsDraft
  update: (patch: Partial<ShowcaseBookingSettingsDraft>) => void
  toggleClosedDay: (day: string) => void
  saving: boolean
  validationAttempt: number
  issue: BookingSettingsIssue | null
  pendingExit: 'back' | 'home' | null
  requestExit: (target: 'back' | 'home') => boolean
  cancelExit: () => void
  takeExitTarget: () => 'back' | 'home' | null
  save: () => Promise<void>
}

export type ShowcaseCustomerBookingsUiState = {
  detailItem?: ShowcaseAppointmentCard | null
  initialListLoading?: boolean
  bottomBar: ShowcaseBottomBarUiState

  enabled: boolean
  items: ShowcaseAppointmentCard[]
  statusMessage: string | null
  isRefreshing: boolean
  cancellationSubmittingId: string | null
  focusedCustomerAppointmentId: string | null

  dateFilterOptions: string[]
  statusFilterOptions: string[]
  serviceFilterOptions: string[]

  selectedDateFilter: string
  selectedStatusFilter: string
  selectedServiceFilter: string

  pagination: ShowcasePaginationUiState
}

export type ShowcaseAdminAppointmentsActions = ShowcaseRescheduleActions & {
  calendarDateScope: string
  calendarDateCache?: BookingDateCache
  onLoadCalendarDates: (calendarOnly?: boolean) => Promise<string[]>
  onBookingStatusDraftChange: (status: string) => void
  onBookingEmployeeDraftChange: (employeeId: string) => void
  onSaveBookingEditor: () => Promise<boolean>
  onConfirmBookingExit: () => void
  onDismissBookingExit: () => void
  onOpenBookingDetails: (item: ShowcaseAppointmentCard) => void
  onConfirmBookingSettingsExit?: () => void
  bookingSettingsEditor?: ShowcaseBookingSettingsEditor
  depositSettings?: import('./bookingPayments').DepositSettingsController
  paymentAction?: import('./bookingPayments').BookingPaymentAction
  employeeManagement?: ShowcaseEmployeeManagement
  onLoadCalendar?: (range: BookingCalendarRange) => Promise<BookingCalendarData>
  calendarRefreshRevision?: number
  readCachedCalendar?: (range: BookingCalendarRange) => BookingCalendarData | undefined
  onAssignEmployee?: (id: string, employeeId: string, updatedAt: string) => Promise<boolean>
  onSaveBookingChanges: (id: string, status: string, employeeId: string | null, updatedAt: string,
    schedule?: { date: string; time: string }) => Promise<boolean>
  onBackToHome: () => void
  onBack: () => void
  onRefresh: () => void
  onCopy: (label: string, text: string) => void
  onEnabledChange: (value: boolean) => void

  onBookingWindowDaysChange: (value: number) => void
  onAvailableHoursTextChange: (value: string) => void
  onSlotIntervalMinutesChange: (value: number) => void
  onClosedDayToggle: (value: string) => void
  onMinimumNoticeChange: (value: string) => void
  onSettingsSave: (value: ShowcaseAppointmentSettingsSaveInput) => void | Promise<void | boolean>
  onSaveAllBookingSettings?: (value: ShowcaseAppointmentSettingsSaveInput, bookingChanged: boolean) =>
    Promise<{ bookingSaved: boolean; complete: boolean }>

  onDateFilterChange: (value: string) => void
  onStatusFilterChange: (value: string) => void
  onServiceFilterChange: (value: string) => void
  onEmployeeFilterChange: (value: string) => void
  onHistoryDateSelected: (value: string) => void
  onHistoryDateClear: () => void
  onConsumeFocusedAppointment: () => void

  onContactCustomer: (id: string) => void
  onOpenAppointmentProductDetail: (dishId: string) => void
  onLoadMore: () => Promise<void> | void

  onPending: (id: string) => void | Promise<void | boolean>
  onConfirm: (id: string) => void | Promise<void | boolean>
  onCancel: (id: string) => void | Promise<void | boolean>
  onComplete: (id: string) => void | Promise<void | boolean>
  onNoShow: (id: string) => void | Promise<void | boolean>
}

export type ShowcaseCustomerBookingsActions = ShowcaseBottomNavigationActions & {
  calendarDateScope: string
  calendarDateCache?: BookingDateCache
  onLoadCalendarDates: () => Promise<string[]>
  onOpenBookingDetails: (item: ShowcaseAppointmentCard) => void
  onBackToHome: () => void
  onBack: () => void
  onRefresh: () => void
  onCopy: (label: string, text: string) => void
  onDateFilterChange: (value: string) => void
  onStatusFilterChange: (value: string) => void
  onServiceFilterChange: (value: string) => void
  onConsumeFocusedAppointment: () => void
  onContactMerchant: (id: string) => void
  onCancelBooking: (id: string) => void | Promise<void | boolean>
  onContinuePayment: (id: string) => void | Promise<void>
  onOpenAppointmentProductDetail: (dishId: string) => void
  onLoadMore: () => Promise<void> | void
}
