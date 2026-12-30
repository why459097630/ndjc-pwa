import type {
  ShowcaseBottomNavigationActions,
  ShowcaseImageVariants,
  ShowcasePaginationUiState
} from './common'

export type ShowcaseChatWindowMode =
  | 'latest'
  | 'aroundMessage'

export type ShowcaseMerchantChatListActions = {
  onBackToHome: () => void
  onBack: () => void
  onRefresh: () => void
  onLoadMore: () => Promise<void> | void
  onSearchQueryChange: (value: string) => void
  onOpenThread: (threadId: string, title: string) => void
  onDeleteThread: (threadId: string) => void | Promise<void>
  onTogglePin: (threadId: string, pinned: boolean) => void
  onRenameThread: (threadId: string, newName: string) => void | Promise<void>
}

export type ShowcaseChatProductShare = {
  dishId: string
  title: string
  price: string
  originalPriceText: string | null
  discountPriceText: string | null
  imageUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
  isRecommended: boolean
}

export type ShowcaseChatAppointmentShare = {
  appointmentId: string
  title: string
  preferredDate: string
  preferredTime: string
  statusLabel: string
  cancelledBy: string | null
  cancelledAt: number | null
  imageUrl: string | null
  imageVariants?: ShowcaseImageVariants | null
  customerName: string
  customerContact: string
  note: string
  sourceDishId: string | null
  priceText: string | null
  originalPriceText: string | null
  discountPriceText: string | null
  categoryText: string | null
  itemAvailable: boolean
  createdAtText: string
}

export type ShowcaseChatQuoteDisplay = {
  text: string
  product: ShowcaseChatProductShare | null
}

export type ShowcaseChatMessageMediaDisplay = {
  thumbnailUrls: string[]
  previewUrls: string[]
  blurDataUrls: Array<string | null>
}

export type ShowcaseChatMessage = {
  id: string
  body: string
  createdAtText: string
  outgoing: boolean
  statusText: string | null
  imageUrls: string[]
  imageVariants?: ShowcaseImageVariants[] | null
  product: ShowcaseChatProductShare | null
  appointment: ShowcaseChatAppointmentShare | null
  quotedMessageId?: string | null
  quotePreviewText?: string | null
  quoteDisplay?: ShowcaseChatQuoteDisplay
  mediaDisplay?: ShowcaseChatMessageMediaDisplay
  failed?: boolean
  selected?: boolean
}

export type ShowcaseChatSearchResultUi = {
  conversationId: string
  messageId: string
  senderLabel: string
  createdAtText: string
  snippet: string
}

export type ShowcaseChatMediaItemUi = {
  conversationId: string
  messageId: string
  url: string
  dayKey: string
  createdAtText: string
}

export type ShowcaseChatThreadSummaryUi = {
  conversationId: string
  title: string
  subtitle: string
  lastMessage: string
  lastMessageAtText: string
  unreadCount: number
  pinned: boolean
  avatarUrl: string | null
}

export type ShowcaseChatScrollPosition = {
  messageId: string | null
  offset: number
  scrollTop: number
}

export type ShowcaseChatUiState = {
  scrollRestorePosition?: ShowcaseChatScrollPosition | null
  initialListLoading?: boolean
  title: string
  subtitle: string
  messages: ShowcaseChatMessage[]
  draft: string
  draftImageUrls: string[]
  pendingProduct: ShowcaseChatProductShare | null
  pendingAppointment: ShowcaseChatAppointmentShare | null
  quotedMessageId: string | null
  composerQuoteDisplay?: ShowcaseChatQuoteDisplay | null
  isSending: boolean
  statusMessage: string | null
  inputPlaceholder: string

  selectionMode: boolean
  selectedMessageIds: string[]
  findQuery: string
  findResultIds: string[]
  focusedMessageId: string | null
  scrollToMessageId: string | null
  scrollToMessageSignal: number
  scrollToBottomSignal: number
  flashMessageId: string | null
  flashSignal: number
  searchResults: ShowcaseChatSearchResultUi[]
  mediaItems: ShowcaseChatMediaItemUi[]
  mediaPreviewUrls: string[]
  mediaPreviewIndex: number
  pinned: boolean
  canTogglePinned: boolean

  windowMode: ShowcaseChatWindowMode
  anchorMessageId: string | null
  hasNewerMessages: boolean
  isLoadingNewerMessages: boolean
  oldestMessageTimeMs: number | null
  newestMessageTimeMs: number | null

  pagination: ShowcasePaginationUiState
  searchPagination: ShowcasePaginationUiState
  mediaPagination: ShowcasePaginationUiState
}

export type ShowcaseChatActions = ShowcaseBottomNavigationActions & {
  onSaveScrollPosition: (position: ShowcaseChatScrollPosition | null) => void
  onCopy: (label: string, text: string) => void
  onUseProductCardAsPending: (product: ShowcaseChatProductShare) => void
  onUseAppointmentCardAsPending: (appointment: ShowcaseChatAppointmentShare) => void
  onJumpToMessage: (messageId: string) => void
  onBackToHome: () => void
  onBack: () => void
  onDraftChange: (value: string) => void
  onSend: () => void
  onRetry: (messageId: string) => void
  onRefresh: () => void
  onLoadOlderMessages: () => Promise<void> | void
  onLoadNewerMessages: () => Promise<void> | void
  onQuoteMessage: (messageId: string) => void
  onCancelQuote: () => void
  onEnterSelection: (messageId: string) => void
  onToggleSelection: (messageId: string) => void
  onExitSelection: () => void
  onDeleteMessage: (messageId: string) => void
  onDeleteSelected: () => void
  onOpenSearchResults: () => void
  onCloseSearchResults: () => void
  onOpenMediaGallery: () => void
  onOpenImagePreview: (url: string, pool: string[]) => void
  onJumpToFoundMessage: (messageId: string) => void
  onOpenThreadFromSearch: (conversationId: string, messageId: string | null) => void
  onLoadMoreSearchResults: () => Promise<void> | void
  onLoadMoreMediaItems: () => Promise<void> | void
  onTogglePinned: () => void
  onOpenFind: () => void
  onCloseFind: () => void
  onFindQueryChange: (value: string) => void
  onFindNext: () => void
  onFindPrev: () => void
  onPickImages: (values: Array<File | Blob | string>) => void
  onOpenCamera: () => void
  onCameraCaptured: (value: File | Blob | string | null) => void
  onRemoveDraftImage: (url: string) => void
  onSavePreviewImage: (url: string) => void
  onSendPendingProduct: () => void
  onClearPendingProduct: () => void
  onSendPendingAppointment: () => void
  onClearPendingAppointment: () => void
  onOpenProductDetail: (dishId: string) => void
  onOpenAppointmentDetail: (appointment: ShowcaseChatAppointmentShare) => void
  isProductAvailable: (dishId: string) => boolean
  buildProductClipboardPayload: (product: ShowcaseChatProductShare) => string
}

export type ShowcaseChatMediaActions = {
  onBackToHome: () => void
  onBack: () => void
  onLoadMoreMediaItems: () => Promise<void> | void
  onSavePreviewImage: (url: string) => void
}