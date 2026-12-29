import type {
  ExtraContact,
  ExtraContactDraft,
  ShowcaseBottomBarUiState,
  ShowcaseBottomNavigationActions,
  ShowcaseCloudStatusUi,
  ShowcaseImageVariants,
  ShowcasePaginationUiState,
  ShowcaseStoreProfile,
  ShowcaseStoreProfileDraft,
  ShowcaseSyncOverviewState
} from './common'
import type {
  ShowcaseCatalogItem,
  ShowcaseHomeSortMode
} from './catalog'

export type AdminEntryMode =
  | 'None'
  | 'RenameCategory'
  | 'EditCategories'
  | 'EditStoreProfile'

export type ShowcaseLoginUiState = {
  isLoading: boolean
  loginError: string | null
  usernameDraft: string
  passwordDraft: string
  rememberMe: boolean
  canLogin: boolean
  recoveryMode: 'signIn' | 'request' | 'update'
  recoveryConfirm: string
  recoveryNotice: string | null
}

export type ShowcaseLoginActions = {
  onUsernameDraftChange: (value: string) => void
  onPasswordDraftChange: (value: string) => void
  onRememberMeChange: (value: boolean) => void
  onLogin: (username: string, password: string) => void
  onBackToHome: () => void
  onRecoveryModeChange: (mode: 'signIn' | 'request') => void
  onRecoveryConfirmChange: (value: string) => void
  onRecoverySubmit: () => void
}

export type ShowcaseAdminUiState = {
  initialListLoading?: boolean
  snackbarMessage?: string | null
  isLoading: boolean
  statusMessage: string | null
  cloudStatus: ShowcaseCloudStatusUi
  cloudStatusRefreshFailed: boolean

  itemsSortMode: ShowcaseHomeSortMode
  itemsSortAscending: boolean
  itemsSearchQuery: string
  filterRecommended: boolean
  filterHiddenOnly: boolean
  filterDiscountOnly: boolean
  filterDepositOnly: boolean

  priceMinDraft: string
  priceMaxDraft: string
  appliedMinPrice: number | null
  appliedMaxPrice: number | null

  selectedCategory: string | null
  manualCategories: string[]
  adminCategories: string[]
  dishes: ShowcaseCatalogItem[]
  pendingDeleteDishId: string | null
  selectedDishIds: string[]

  storeProfile: ShowcaseStoreProfile | null
  storeProfileDraft: ShowcaseStoreProfileDraft | null
  isSavingStoreProfile: boolean
  storeProfileSaveError: string | null
  storeProfileSaveSuccess: boolean

  pendingSyncCount: number
  syncErrorMessage: string | null
  syncOverviewState: ShowcaseSyncOverviewState
  syncNoticeLabel: string

  adminUsernameDraft: string
  adminPasswordDraft: string

  pendingDeleteCategory: string | null
  cannotDeleteCategory: string | null
  categorySubmittingAction: 'add' | 'rename' | 'delete' | 'reorder' | null

  appointmentsEnabled: boolean
  appointmentCount: number
  pendingAppointmentCount: number
  unreadMessageCount: number

  itemsPagination: ShowcasePaginationUiState
}

export type ShowcaseAdminActions = {
  onRetryCloudStatus: () => void
  onBackToHome: () => void
  onBack: () => void
  onLogout: () => void
  onRefresh: () => void
  onLoadMoreItems: () => Promise<void> | void

  onItemsSortModeChange: (value: ShowcaseHomeSortMode) => void
  onItemsSearchQueryChange: (value: string) => void
  onClearItemsSearchQuery: () => void
  onItemsFilterRecommendedChange: (value: boolean) => void
  onItemsFilterHiddenOnlyChange: (value: boolean) => void
  onItemsFilterDiscountOnlyChange: (value: boolean) => void
  onApplyItemsFilters: (value: {
    recommendedOnly: boolean
    hiddenOnly: boolean
    discountOnly: boolean
    depositOnly: boolean
    minPriceDraft: string
    maxPriceDraft: string
  }) => void

  onPriceMinDraftChange: (value: string) => void
  onPriceMaxDraftChange: (value: string) => void
  onApplyPriceRange: () => void
  onClearPriceRange: () => void

  onSelectCategory: (value: string | null) => void
  onAddCategory: (value: string) => Promise<boolean>
  onDeleteCategory: (value: string) => void
  onRenameCategory: (oldName: string, newName: string) => Promise<boolean>
  onReorderCategories: (order: string[]) => Promise<boolean>

  onOpenItemsManager: () => void
  onOpenCategoriesManager: () => void
  onOpenStoreProfile: () => void
  onOpenChangePassword: () => void
  onOpenMerchantChatList: () => void
  onAddNewDish: () => void
  onEditDish: (dishId: string) => void
  onDeleteDish: (dishId: string) => void

  onToggleSelectDish: (dishId: string) => void
  onClearSelectedDishes: () => void
  onDeleteSelectedDishes: () => void

  onDismissPendingDelete: () => void
  onConfirmPendingDelete: () => void
  onRetryPendingSync: () => void

  onAdminUsernameDraftChange: (value: string) => void
  onAdminPasswordDraftChange: (value: string) => void
  onSaveAdminCredentials: () => void
  onSetAdminCredentials: (username: string, password: string) => void

  onRequestDeleteCategory: (value: string) => void
  onDismissCategoryDeleteDialogs: () => void
  onConfirmPendingDeleteCategory: () => void

  onOpenAnnouncementPublisher: () => void
  onOpenEmployeeManager: () => void
  onOpenAppointmentManager: () => void
  onOpenBookingSettings: () => void
  onOpenPaymentSettings: () => void
  onOpenCloudRenewal: () => void
}

export type ShowcaseActions = {
  onBack: () => void
  onEdit: () => void
  onChangePassword: () => void
}

export type ShowcaseChangePasswordUiState = {
  current: string
  next: string
  confirm: string
  isSaving: boolean
  error: string | null
  success: string | null
}

export type ShowcaseChangePasswordActions = {
  onBackToHome: () => void
  onBack: () => void
  onCurrentChange: (value: string) => void
  onNextChange: (value: string) => void
  onConfirmChange: (value: string) => void
  onSubmit: () => void
}

export type ShowcaseStoreProfileUiState = {
  startupDiagnosticsEnabled?: boolean
  startupDiagnosticsError?: string | null
  bottomBar: ShowcaseBottomBarUiState

  canEdit: boolean

  title: string
  subtitle: string
  description: string
  services: string[]
  extraContacts: ExtraContact[]

  address: string
  hours: string
  mapUrl: string
  businessStatus: string

  appName: string
  versionName: string
  merchantEmail: string
  privacyUrl: string
  poweredByUrl: string

  draftBusinessStatus: string

  logoUrl: string
  coverUrl: string
  logoImageVariants?: ShowcaseImageVariants | null
  coverImageVariants?: ShowcaseImageVariants | null
  imageDisplay?: {
    coverUrl: string
    logoUrl: string
    logoPreviewUrl: string
    covers: string[]
    coverDisplayUrls?: string[]
  }

  openStatusText: string
  isOpenNow: boolean | null

  isEditing: boolean
  draftTitle: string
  draftSubtitle: string
  draftDescription: string
  draftAddress: string
  draftHours: string
  draftMapUrl: string
  draftLogoUrl: string
  draftCoverUrl: string
  draftServices: string[]
  draftExtraContacts: ExtraContactDraft[]

  validationError: string | null
  logoUploadErrorMessage: string | null
  coverUploadErrorMessage: string | null

  isSaving: boolean
  isRefreshing: boolean
  statusMessage: string | null
  errorMessage: string | null
  successMessage: string | null
  hasUnsavedChanges: boolean
  pendingExitTarget: 'back' | 'home' | null
}

export type ShowcaseStoreProfileActions = ShowcaseBottomNavigationActions & {
  onStartupDiagnosticsChange?: (enabled: boolean) => void
  onBackToHome: () => void
  onBack: () => void
  onConfirmExit: () => void
  onDismissExitConfirm: () => void
  onRefresh: () => void
  onEdit: () => void
  onCancelEdit: () => void
  onDiscardDraftAndGoHome: () => void
  onSave: () => void

  onTitleChange: (value: string) => void
  onSubtitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onAddressChange: (value: string) => void
  onHoursChange: (value: string) => void
  onMapUrlChange: (value: string) => void
  onBusinessStatusChange: (value: string) => void

  onLogoUrlChange: (value: string) => void
  onCoverUrlChange: (value: string) => void
  onLogoImagePicked: (value: File | Blob | string) => void
  onCoverImagesPicked: (values: Array<File | Blob | string>) => void
  onPickLogo: () => void
  onPickCover: () => void
  onRemoveLogo: () => void
  onRemoveCover: (url: string) => void
  onMoveCover: (fromIndex: number, toIndex: number) => void
  onCoverDraggingChange: (isDragging: boolean) => void

  onServiceChange: (index: number, value: string) => void
  onAddService: (value: string) => boolean
  onRemoveService: (index: number) => void

  onAddExtraContact: (name: string, value: string) => boolean
  onRemoveExtraContact: (id: string) => void
  onExtraContactNameChange: (id: string, value: string) => void
  onExtraContactValueChange: (id: string, value: string) => void

  onOpenMap: (url: string) => void
  onOpenWebsite: (url: string) => void
  onCopy: (label: string, text: string) => void
  onSavePreviewImage: (url: string) => void
}
