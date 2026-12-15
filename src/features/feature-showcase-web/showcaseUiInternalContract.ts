import type { DemoDish } from './showcaseModels'
import type { ShowcaseUiWiring } from './showcaseUiWiring'
import type {
  ExtraContact,
  ExtraContactDraft,
  ShowcaseCloudStatusUi,
  ShowcasePaginationUiState,
  ShowcaseRetryOp,
  ShowcaseScreen,
  ShowcaseScreenName,
  ShowcaseStoreUnavailableUiState,
  StoreProfile,
  SyncOverviewState
} from '@/contracts/showcase-ui/common'
import type {
  ShowcaseDetailActions,
  ShowcaseDetailUiState,
  ShowcaseEditDishActions,
  ShowcaseEditDishUiState,
  ShowcaseFavoritesActions,
  ShowcaseFavoritesUiState,
  ShowcaseHomeActions,
  ShowcaseHomeSortMode,
  ShowcaseHomeUiState
} from '@/contracts/showcase-ui/catalog'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointment,
  ShowcaseAppointmentProductCard,
  ShowcaseAppointmentsActions,
  ShowcaseAppointmentsUiState,
  ShowcaseCustomerBookingsActions,
  ShowcaseCustomerBookingsUiState
} from '@/contracts/showcase-ui/booking'
import type {
  ShowcaseChatActions,
  ShowcaseChatMediaActions,
  ShowcaseChatThreadSummaryUi,
  ShowcaseChatUiState,
  ShowcaseMerchantChatListActions
} from '@/contracts/showcase-ui/chat'
import type {
  ShowcaseAnnouncementCard,
  ShowcaseAnnouncementEditActions,
  ShowcaseAnnouncementEditUiState,
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState
} from '@/contracts/showcase-ui/announcement'
import type {
  AdminEntryMode,
  ShowcaseAdminActions,
  ShowcaseAdminUiState,
  ShowcaseChangePasswordActions,
  ShowcaseChangePasswordUiState,
  ShowcaseLoginActions,
  ShowcaseLoginUiState,
  ShowcaseStoreProfileActions,
  ShowcaseStoreProfileUiState
} from '@/contracts/showcase-ui/admin'
import type {
  ShowcaseOfflineStatusUi
} from '@/contracts/showcase-ui/pwa'

export type ShowcaseUiState = {
  dishes: DemoDish[]
  manualCategories: string[]
  adminCategories: string[]
  selectedCategory: string | null

  loginUsernameDraft: string
  loginPasswordDraft: string
  loginRememberMeDraft: boolean

  changePasswordCurrentDraft: string
  changePasswordNewDraft: string
  changePasswordConfirmDraft: string
  changePasswordError: string | null
  changePasswordSuccess: string | null

  screen: ShowcaseScreen
  isAdminLoggedIn: boolean
  pendingDeleteDishId: string | null
  adminEntryMode: AdminEntryMode

  isLoading: boolean
  isCloudLoading: boolean
  isSavingEditDish: boolean
  isBlockingEditDish: boolean
  statusMessage: string | null
  snackbarMessage: string | null
  cloudStatus: ShowcaseCloudStatusUi | null
  editValidationError: string | null
  editImageUploadError: string | null
  loginError: string | null

  selectedDish: DemoDish | null
  detailImageIndex: number
  favoriteIds: string[]

  searchQuery: string
  sortMode: ShowcaseHomeSortMode
  adminItemsSortMode: ShowcaseHomeSortMode
  adminItemsSearchQuery: string
  adminItemsFilterRecommended: boolean
  adminItemsFilterHiddenOnly: boolean
  adminItemsFilterDiscountOnly: boolean
  adminItemsSortAscending: boolean
  adminItemsPriceMinDraft: string
  adminItemsPriceMaxDraft: string
  adminItemsAppliedMinPrice: number | null
  adminItemsAppliedMaxPrice: number | null
  adminSelectedDishIds: string[]

  favoritesQuery: string
  favoritesSelectedIds: string[]
  favoritesSortMode: ShowcaseHomeSortMode
  favoritesFilterRecommendedOnly: boolean
  favoritesFilterOnSaleOnly: boolean
  favoritesPriceMinDraft: string
  favoritesPriceMaxDraft: string
  favoritesAppliedMinPrice: number | null
  favoritesAppliedMaxPrice: number | null
  favoritesShowSortMenu: boolean
  favoritesShowFilterMenu: boolean
  favoritesShowPriceMenu: boolean
  favoritesSelectedCategory: string | null
  favoriteCategories: string[]

  filterRecommendedOnly: boolean
  filterOnSaleOnly: boolean

  homeShowSortMenu: boolean
  homeShowFilterMenu: boolean
  homePriceMinDraft: string
  homePriceMaxDraft: string
  homeAppliedMinPrice: number | null
  homeAppliedMaxPrice: number | null
  homeShowPriceMenu: boolean

  adminUsernameDraft: string
  adminPasswordDraft: string
  adminPendingDeleteCategory: string | null
  adminCannotDeleteCategory: string | null
  categorySubmittingAction: 'add' | 'rename' | 'delete' | 'reorder' | null

  selectedTags: string[]

  syncOverviewState: SyncOverviewState
  lastSyncAt: number | null
  pendingSyncCount: number
  syncErrorMessage: string | null
  lastRetryOp: ShowcaseRetryOp | null

  storeProfile: StoreProfile | null
  storeProfileDraft: StoreProfile | null
  storeProfileDescription: string
  storeProfileServices: string[]
  storeProfileExtraContacts: ExtraContact[]
  storeProfileLogoUrl: string
  storeProfileCoverUrl: string
  draftStoreProfileDescription: string
  draftStoreProfileServices: string[]
  draftStoreProfileExtraContacts: ExtraContactDraft[]
  draftStoreProfileLogoUrl: string
  draftStoreProfileCoverUrl: string
  draftBusinessStatus: string
  isEditingStoreProfile: boolean
  isSavingStoreProfile: boolean
  isRefreshingStoreProfile: boolean
  storeProfileSaveError: string | null
  storeProfileLogoUploadError: string | null
  storeProfileCoverUploadError: string | null
  storeProfileSaveSuccess: boolean

  chat: ShowcaseChatUiState
  merchantChatThreads: ShowcaseChatThreadSummaryUi[]
  merchantChatListSearchQuery: string
  merchantChatListRefreshing: boolean
  merchantChatListPagination: ShowcasePaginationUiState

  announcements: ShowcaseAnnouncementCard[]
  adminAnnouncementDraftItems: ShowcaseAnnouncementCard[]
  adminAnnouncementComposerExpanded: boolean
  adminAnnouncementCoverDraftUrl: string | null
  adminAnnouncementBodyDraft: string
  adminAnnouncementEditingId: string | null
  adminAnnouncementSelectedIds: string[]
  adminAnnouncementPreviewId: string | null
  adminAnnouncementError: string | null
  adminAnnouncementSuccess: string | null
  adminAnnouncementCoverUploadError: string | null
  adminAnnouncementIsSubmitting: boolean
  adminAnnouncementIsBlocking: boolean
  adminAnnouncementSubmittingAction: 'save' | 'publish' | 'delete' | null
  pushTargetAnnouncementId: string | null

  appointmentsEnabled: boolean
  appointments: ShowcaseAppointment[]
  appointmentSourceDishId: string | null
  appointmentProduct: ShowcaseAppointmentProductCard | null
  appointmentServiceDraft: string
  appointmentNameDraft: string
  appointmentContactDraft: string
  appointmentDateDraft: string
  appointmentTimeDraft: string
  appointmentNoteDraft: string
  appointmentError: string | null
  appointmentSuccess: string | null
  appointmentsRefreshing: boolean

  appointmentBookingWindowDays: number
  appointmentAvailableHoursText: string
  appointmentSlotIntervalMinutes: number
  appointmentClosedDays: string[]
  appointmentMinimumNotice: string

  appointmentAdminDateFilter: string
  appointmentAdminStatusFilter: string
  appointmentAdminServiceFilter: string
  appointmentAdminHistoryDateFilter: string | null

  appointmentCustomerDateFilter: string
  appointmentCustomerStatusFilter: string
  appointmentCustomerServiceFilter: string
}

export type ShowcaseUiModel = {
  screen: ShowcaseScreenName
  showcaseWiring: ShowcaseUiWiring
  offlineStatus: ShowcaseOfflineStatusUi
  storeUnavailableState: ShowcaseStoreUnavailableUiState
  handleShowcaseBack: () => boolean

  homeState: ShowcaseHomeUiState
  homeActions: ShowcaseHomeActions

  loginState: ShowcaseLoginUiState
  loginActions: ShowcaseLoginActions

  adminState: ShowcaseAdminUiState
  adminActions: ShowcaseAdminActions

  editDishState: ShowcaseEditDishUiState
  editDishActions: ShowcaseEditDishActions

  detailState: ShowcaseDetailUiState
  detailActions: ShowcaseDetailActions

  storeProfileState: ShowcaseStoreProfileUiState
  storeProfileActions: ShowcaseStoreProfileActions

  changePasswordState: ShowcaseChangePasswordUiState
  changePasswordActions: ShowcaseChangePasswordActions

  favoritesState: ShowcaseFavoritesUiState
  favoritesActions: ShowcaseFavoritesActions

  appointmentsState: ShowcaseAppointmentsUiState
  appointmentsActions: ShowcaseAppointmentsActions

  customerBookingsState: ShowcaseCustomerBookingsUiState
  customerBookingsActions: ShowcaseCustomerBookingsActions

  adminAppointmentsState: ShowcaseAdminAppointmentsUiState
  adminAppointmentsActions: ShowcaseAdminAppointmentsActions

  announcementsState: ShowcaseAnnouncementsUiState
  announcementsActions: ShowcaseAnnouncementsActions

  announcementEditState: ShowcaseAnnouncementEditUiState
  announcementEditActions: ShowcaseAnnouncementEditActions

  chatState: ShowcaseChatUiState
  chatActions: ShowcaseChatActions

  chatMediaActions: ShowcaseChatMediaActions

  merchantChatListActions: ShowcaseMerchantChatListActions
}