import type {
  ShowcaseBottomBarUiState,
  ShowcaseBottomNavigationActions,
  ShowcaseImageVariants,
  ShowcasePaginationUiState,
  ShowcaseStoreProfile
} from './common'

export type ShowcaseCatalogSyncState = 'Synced' | 'Pending' | 'Failed'

export type ShowcaseCatalogCardDisplay = {
  title: string
  category: string
  imageUrl: string | null
  imageBlurDataUrl: string | null
  price: number
  originalPrice: number | null
}

export type ShowcaseCatalogItem = {
  cardDisplay?: ShowcaseCatalogCardDisplay
  clickCount: number
  id: string
  name: string
  title?: string | null
  description?: string | null
  category?: string | null
  categoryId?: string | null
  originalPrice: number
  discountPrice?: number | null
  bookingDurationMinutes?: number | null
  bookingDepositRequired?: boolean
  bookingDepositAmountSet?: boolean
  bookingDepositMode?: import('./bookingPayments').ServiceDepositMode
  bookingDepositValue?: number | null
  bookingDepositQuote?: import('./bookingPayments').BookingDepositQuote
  isRecommended: boolean
  isSoldOut: boolean
  isHidden: boolean
  imageUri?: string | null
  imageUrls: string[]
  imageVariants?: ShowcaseImageVariants | null
  tags: string[]
  externalLink?: string | null
  createdAt?: number | null
  updatedAt: number
  syncState: ShowcaseCatalogSyncState
  dirty?: boolean
  isFavorite?: boolean
}

export type ShowcaseHomeSortMode =
  | 'Default'
  | 'PriceAsc'
  | 'PriceDesc'
  | 'NameAsc'
  | 'NameDesc'

export type SortMode =
  | 'Price'
  | 'Name'

export type ShowcaseHomeDish = {
  cardDisplay?: ShowcaseCatalogCardDisplay
  clickCount: number
  id: string
  title: string
  subtitle: string | null
  category: string | null
  price: number
  originalPrice: number
  discountPrice: number | null
  isRecommended: boolean
  isSoldOut: boolean
  isFavorite: boolean
  isHidden: boolean
  imagePreviewUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
}

export type ShowcaseHomeUiState = {
  isInitialLoading?: boolean
  dishes: ShowcaseHomeDish[]
  selectedCategory: string | null
  manualCategories: string[]
  isLoading: boolean
  statusMessage: string | null
  snackbarMessage: string | null

  storeProfile: ShowcaseStoreProfile | null

  searchQuery: string
  sortMode: ShowcaseHomeSortMode
  filterRecommendedOnly: boolean
  filterOnSaleOnly: boolean

  priceMinDraft: string
  priceMaxDraft: string
  appliedMinPrice: number | null
  appliedMaxPrice: number | null

  allTags: string[]
  selectedTags: string[]

  showSortMenu: boolean
  showFilterMenu: boolean
  showPriceMenu: boolean

  showAppointments: boolean
  showChatDot: boolean
  showBookingsDot: boolean
  showAnnouncementsDot: boolean

  pagination: ShowcasePaginationUiState
}

export type ShowcaseHomeActions = ShowcaseBottomNavigationActions & {
  onRefresh: () => Promise<void> | void
  onLoadMore: () => Promise<void> | void
  onCategorySelected: (value: string | null) => void
  onDishSelected: (id: string) => void

  onProfileClick: () => void
  onBackToHome: () => void

  onSearchQueryChange: (value: string) => void
  onToggleTag: (tag: string) => void
  onClearTags: () => void
  onSelectedTagsChange: (tags: string[]) => void
  onSortModeChange: (value: ShowcaseHomeSortMode) => void
  onFilterRecommendedOnlyChange: (value: boolean) => void
  onFilterOnSaleOnlyChange: (value: boolean) => void
  onApplyHomeFilters: (value: {
    recommendedOnly: boolean
    onSaleOnly: boolean
    minPriceDraft: string
    maxPriceDraft: string
  }) => void
  onClearSortAndFilters: () => void
  onClearAll: () => void

  onShowSortMenuChange: (value: boolean) => void
  onShowFilterMenuChange: (value: boolean) => void

  onPriceMinDraftChange: (value: string) => void
  onPriceMaxDraftChange: (value: string) => void
  onApplyPriceRange: () => void
  onClearPriceRange: () => void
  onShowPriceMenuChange: (value: boolean) => void

  onToggleFavorite: (id: string) => void
}

export type ShowcaseEditDishUiState = {
  id: string
  name: string
  description: string
  category: string | null
  availableCategories: string[]
  originalPrice: string
  discountPrice: string
  bookingDepositRequired: boolean
  canEnableBookingDeposit: boolean
  depositMode: import('./bookingPayments').ServiceDepositMode
  depositInput: string
  depositCurrency: string
  depositDefaultText: string
  depositPreviewText: string | null
  depositInvalid: boolean
  bookingDuration: string
  bookingDurationError: boolean
  isRecommended: boolean
  isHidden: boolean
  imageUrls: string[]
  imageDisplayUrls?: string[]
  imageVariants?: ShowcaseImageVariants | null
  isSaving: boolean
  isBlocking: boolean
  statusMessage: string | null
  isNew: boolean
  errorMessage: string | null
  isDiscountInvalidNumber: boolean
  isDiscountGEPrice: boolean
  priceErrorText: string | null
  discountErrorText: string | null
  discountValidationError: boolean
  nameRequiredError: boolean
  priceRequiredError: boolean
  descriptionRequiredError: boolean
  categoryRequiredError: boolean
  imagesRequiredError: boolean
  imageUploadErrorMessage: string | null
  showErrorDialog: boolean
  canSave: boolean
  canAddImageSlot: boolean
  maxImages: number
  hasUnsavedChanges: boolean
  pendingExitTarget: 'back' | 'home' | null
}

export type ShowcaseEditDishActions = {
  onBackToHome: () => void
  onBack: () => void
  onConfirmExit: () => void
  onDismissExitConfirm: () => void
  onNameChange: (value: string) => void
  onPriceChange: (value: string) => void
  onDiscountPriceChange: (value: string) => void
  onToggleBookingDeposit: (value: boolean) => void
  onDepositModeChange: (value: import('./bookingPayments').ServiceDepositMode) => void
  onDepositInputChange: (value: string) => void
  onBookingDurationChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  onCategorySelected: (value: string | null) => void
  onToggleRecommended: (value: boolean) => void
  onToggleHidden: (value: boolean) => void
  onPickImage: () => void
  onImagePicked: (value: File | Blob | string) => void
  onRemoveImage: (url: string) => void
  onMoveImage: (fromIndex: number, toIndex: number) => void
  onSave: () => void
  onDelete: (() => void) | null
  onDismissError: () => void
}

export type ShowcaseDetailUiState = {
  depositQuote?: import('./bookingPayments').BookingDepositQuote | null
  depositQuoteFailed?: boolean
  statusMessage?: string | null
  bottomBar: ShowcaseBottomBarUiState

  dishId: string
  isFavorite: boolean
  title: string
  subtitle: string | null
  price: string
  discountPrice: string | null
  description: string
  category: string | null
  isRecommended: boolean
  isUnavailable: boolean
  imagePreviewUrl: string | null
  imageUrls: string[]
  imageDisplayUrls?: string[]
  imageVariants?: ShowcaseImageVariants | null
  currentImageIndex: number
  safeImageIndex: number
  tags: string[]
  externalLink: string | null
  canBookAppointment: boolean
}

export type ShowcaseDetailActions = ShowcaseBottomNavigationActions & {
  onBackToHome: () => void
  onBack: () => void
  onEdit: () => void
  onToggleFavorite: () => void
  onOpenChat: () => void
  onOpenImage: (url: string) => void
  onImageIndexChanged: (index: number) => void
  onBookAppointment: () => void
  onSavePreviewImage: (url: string) => void
}

export type ShowcaseFavoritesSort = ShowcaseHomeSortMode

export type ShowcaseFavoriteCard = {
  dishId: string
  title: string
  category: string | null
  originalPriceText: string
  discountPriceText: string | null
  priceText: string
  imageUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
  isRecommended: boolean
  isHidden: boolean
  itemAvailable: boolean
}

export type ShowcaseFavoritesUiState = {
  bottomBar: ShowcaseBottomBarUiState

  query: string
  items: ShowcaseFavoriteCard[]

  selectedIds: string[]

  sortMode: ShowcaseHomeSortMode
  filterRecommendedOnly: boolean
  filterOnSaleOnly: boolean

  priceMinDraft: string
  priceMaxDraft: string
  appliedMinPrice: number | null
  appliedMaxPrice: number | null

  showSortMenu: boolean
  showFilterMenu: boolean
  showPriceMenu: boolean

  selectedCategory: string | null
  categories: string[]
  manualCategories: string[]

  statusMessage: string | null
}

export type ShowcaseFavoritesActions = ShowcaseBottomNavigationActions & {
  onBackToHome: () => void
  onBack: () => void
  onQueryChange: (value: string) => void
  onOpenDetail: (dishId: string) => void
  onToggleSelect: (dishId: string) => void
  onClearSelection: () => void
  onDeleteSelected: () => void
  onSortModeChange: (value: ShowcaseHomeSortMode) => void
  onFilterRecommendedOnlyChange: (value: boolean) => void
  onFilterOnSaleOnlyChange: (value: boolean) => void
  onClearSortAndFilters: () => void
  onShowSortMenuChange: (value: boolean) => void
  onShowFilterMenuChange: (value: boolean) => void
  onPriceMinDraftChange: (value: string) => void
  onPriceMaxDraftChange: (value: string) => void
  onApplyPriceRange: (drafts?: { min: string; max: string }) => void
  onClearPriceRange: () => void
  onShowPriceMenuChange: (value: boolean) => void
  onCategorySelected: (value: string | null) => void
}
