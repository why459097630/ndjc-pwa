import type { ReactNode } from 'react'
import type { CloudRenewalActions, CloudRenewalUiState } from './cloudRenewal'
import type { ShowcaseEmployeeManagerActions } from './employees'
import type {
  BackHomeActions,
  ShowcaseBottomNavigationActions,
  ShowcasePaginationUiState,
  ShowcaseRendererBottomBarTab,
  ShowcaseStoreUnavailableUiState
} from './common'
import type {
  ShowcaseDetailActions,
  ShowcaseDetailUiState,
  ShowcaseEditDishActions,
  ShowcaseEditDishUiState,
  ShowcaseFavoritesActions,
  ShowcaseFavoritesUiState,
  ShowcaseHomeActions,
  ShowcaseHomeUiState
} from './catalog'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointmentsActions,
  ShowcaseAppointmentsUiState,
  ShowcaseCustomerBookingsActions,
  ShowcaseCustomerBookingsUiState
} from './booking'
import type {
  ShowcaseChatActions,
  ShowcaseChatMediaActions,
  ShowcaseChatThreadSummaryUi,
  ShowcaseChatUiState,
  ShowcaseMerchantChatListActions
} from './chat'
import type {
  ShowcaseAnnouncementEditActions,
  ShowcaseAnnouncementEditUiState,
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState
} from './announcement'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState,
  ShowcaseChangePasswordActions,
  ShowcaseChangePasswordUiState,
  ShowcaseLoginActions,
  ShowcaseLoginUiState,
  ShowcaseStoreProfileActions,
  ShowcaseStoreProfileUiState
} from './admin'
import type {
  ShowcaseNotificationMessageCode,
  ShowcaseNotificationPermissionState,
  ShowcaseNotificationRegistrationState,
  ShowcasePwaInstallState
} from './pwa'

export type ShowcaseUiRenderer = {
  Startup: () => ReactNode
  OfflineStatusBanner: (input: { message?: string | null }) => ReactNode
  StoreUnavailableOverlay: (input: {
    state: ShowcaseStoreUnavailableUiState
    children: ReactNode
  }) => ReactNode
  PwaUpdateBanner: (input: {
    refreshing: boolean
    onRefresh: () => void
    onDismiss: () => void
  }) => ReactNode
  NotificationOptInPanel: (input: {
    audience: 'customer' | 'merchant'
    open: boolean
    busy: boolean
    registered: boolean
    permissionState: ShowcaseNotificationPermissionState
    registrationState: ShowcaseNotificationRegistrationState
    messageCode: ShowcaseNotificationMessageCode
    debugMessage?: string | null
    installState: ShowcasePwaInstallState
    installBusy: boolean
    notificationsEnabled: boolean
    activityNotificationsEnabled: boolean
    cleanupPending: boolean
    settingsError: string | null
    onSetNotifications: (enabled: boolean) => void
    onSetActivityNotifications: (enabled: boolean) => void
    onRetry: () => void
    onInstall: () => void
    onClose: () => void
  }) => ReactNode
  NotificationOptInFloatingButton: (input: {
    open: boolean
    permissionState: ShowcaseNotificationPermissionState
    registrationState: ShowcaseNotificationRegistrationState
    onToggle: () => void
  }) => ReactNode
  Home: (input: { state: ShowcaseHomeUiState; actions: ShowcaseHomeActions }) => ReactNode
  BottomBarHost: (input: {
    children: ReactNode
    actions: ShowcaseBottomNavigationActions
    activeTab?: ShowcaseRendererBottomBarTab | null
    showAppointments?: boolean
    showChatDot?: boolean
    showBookingsDot?: boolean
    showAnnouncementsDot?: boolean
  }) => ReactNode

  Login: (input: { state: ShowcaseLoginUiState; actions: ShowcaseLoginActions }) => ReactNode

  AdminCloudRenewal: (input: { state: CloudRenewalUiState; actions: CloudRenewalActions }) => ReactNode
  Admin: (input: { state: ShowcaseAdminUiState; actions: ShowcaseAdminActions }) => ReactNode
  AdminItems: (input: { state: ShowcaseAdminUiState; actions: ShowcaseAdminActions }) => ReactNode
  AdminCategories: (input: { state: ShowcaseAdminUiState; actions: ShowcaseAdminActions }) => ReactNode

  Detail: (input: { state: ShowcaseDetailUiState; actions: ShowcaseDetailActions }) => ReactNode
  EditDish: (input: { state: ShowcaseEditDishUiState; actions: ShowcaseEditDishActions }) => ReactNode

  StoreProfileView: (input: { state: ShowcaseStoreProfileUiState; actions: ShowcaseStoreProfileActions }) => ReactNode
  StoreProfileEdit: (input: { state: ShowcaseStoreProfileUiState; actions: ShowcaseStoreProfileActions }) => ReactNode

  ChangePassword: (input: { state: ShowcaseChangePasswordUiState; actions: ShowcaseChangePasswordActions }) => ReactNode

  ChatThread: (input: { state: ShowcaseChatUiState; actions: ShowcaseChatActions }) => ReactNode
  ChatMedia: (input: { state: ShowcaseChatUiState; actions: ShowcaseChatMediaActions }) => ReactNode

  Favorites: (input: { state: ShowcaseFavoritesUiState; actions: ShowcaseFavoritesActions }) => ReactNode

  Appointments: (input: { state: ShowcaseAppointmentsUiState; actions: ShowcaseAppointmentsActions }) => ReactNode
  CustomerBookings: (input: { state: ShowcaseCustomerBookingsUiState; actions: ShowcaseCustomerBookingsActions }) => ReactNode

  Announcements: (input: { state: ShowcaseAnnouncementsUiState; actions: ShowcaseAnnouncementsActions }) => ReactNode

  AdminEmployeeManager: (input: { actions: ShowcaseEmployeeManagerActions }) => ReactNode
  AdminAppointmentManager: (input: { state: ShowcaseAdminAppointmentsUiState; actions: ShowcaseAdminAppointmentsActions }) => ReactNode
  AdminPaymentSettings: (input: { actions: import('./bookingPayments').PaymentSettingsActions }) => ReactNode
  AdminBookingSettings: (input: { state: ShowcaseAdminAppointmentsUiState; actions: ShowcaseAdminAppointmentsActions }) => ReactNode
  AdminAnnouncementEdit: (input: { state: ShowcaseAnnouncementEditUiState; actions: ShowcaseAnnouncementEditActions }) => ReactNode

  MerchantChatList: (input: {
    initialLoading: boolean
    threads: ShowcaseChatThreadSummaryUi[]
    searchQuery: string
    refreshing: boolean
    pagination: ShowcasePaginationUiState
    actions: ShowcaseMerchantChatListActions
  }) => ReactNode
  ChatSearchResults: (input: { state: ShowcaseChatUiState; actions: ShowcaseChatActions }) => ReactNode

  Placeholder: (input: { title: string; actions?: BackHomeActions }) => ReactNode
}