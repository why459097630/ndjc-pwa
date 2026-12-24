export type ShowcaseImageVariantUrls = {
  originalUrl: string | null
  largeUrl: string | null
  mediumUrl: string | null
  thumbUrl: string | null
  blurDataUrl: string | null
}

export type ShowcaseImageVariants = ShowcaseImageVariantUrls & {
  byUrl?: Record<string, ShowcaseImageVariantUrls>
}

export type BackHomeActions = {
  onBack?: () => void
  onBackToHome?: () => void
}

export type ShowcaseRendererBottomBarTab =
  | 'Store'
  | 'Chat'
  | 'Appointments'
  | 'Favorites'
  | 'Announcements'

export type ShowcaseScreenName =
  | 'Home'
  | 'Login'
  | 'Admin'
  | 'AdminItems'
  | 'AdminCategories'
  | 'Detail'
  | 'Edit'
  | 'StoreProfileView'
  | 'StoreProfile'
  | 'ChangePassword'
  | 'MerchantChatList'
  | 'Chat'
  | 'ChatSearchResults'
  | 'ChatMedia'
  | 'Favorites'
  | 'Appointments'
  | 'CustomerBookings'
  | 'CustomerBookingDetails'
  | 'Announcements'
  | 'AdminEmployeeManager'
  | 'AdminAppointmentManager'
  | 'AdminBookingDetails'
  | 'AdminBookingSettings'
  | 'AdminPaymentSettings'
  | 'AdminCloudRenewal'
  | 'AdminAnnouncementEdit'

export type ShowcaseScreen = ShowcaseScreenName

export type ShowcaseSyncOverviewState =
  | 'Idle'
  | 'HasPending'
  | 'Syncing'
  | 'Failed'

export type ShowcaseRetryOp =
  | 'LoadFromCloud'
  | 'RetryPendingSync'
  | 'RefreshStoreProfile'

export const LoadFromCloud = 'LoadFromCloud' as const

export type LoadFromCloud = typeof LoadFromCloud

export const RetryPendingSync = 'RetryPendingSync' as const

export type RetryPendingSync = typeof RetryPendingSync

export const RefreshStoreProfile = 'RefreshStoreProfile' as const

export type RefreshStoreProfile = typeof RefreshStoreProfile

export type SyncOverviewState = ShowcaseSyncOverviewState

export type ShowcaseRoute =
  | 'Home'
  | 'Login'
  | 'Admin'
  | 'Detail'
  | 'Edit'
  | 'Favorites'

export type ShowcaseStoreProfile = {
  displayName: string
  tagline: string
  address: string
  businessHours: string
  mapUrl: string
}

export type StoreProfile = ShowcaseStoreProfile

export type ShowcaseStoreProfileDraft = {
  displayName: string
  tagline: string
  address: string
  businessHours: string
  mapUrl: string
  isDirty: boolean
}

export type ShowcaseCloudStatusUi = {
  storeId: string
  planLabel: string
  statusLabel: string
  statusTone: 'active' | 'warning' | 'muted'
  daysRemainingLabel: string
  serviceEndAtLabel: string
  deleteAtLabel: string
  canWrite: boolean
}

export type ShowcaseBottomBarUiState = {
  showAppointments: boolean
  showChatDot: boolean
  showBookingsDot: boolean
  showAnnouncementsDot: boolean
}

export type ShowcasePaginationUiState = {
  hasMore: boolean
  isLoadingMore: boolean
  error?: string | null
}

export type ExtraContact = {
  id?: string
  name: string
  value: string
}

export type ExtraContactDraft = {
  id: string
  name: string
  value: string
}

export type ShowcaseExtraContact = ExtraContact

export type ShowcaseBottomNavigationActions = {
  onOpenStoreProfileView: () => void
  onOpenChat: () => void
  onOpenCustomerBookings: () => void
  onOpenAnnouncements: () => void
  onOpenFavorites: () => void
}

export type ShowcaseStoreUnavailableUiState = {
  visible: boolean
  title: string
  message: string
}