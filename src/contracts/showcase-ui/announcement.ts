import type {
  ShowcaseBottomBarUiState,
  ShowcaseBottomNavigationActions,
  ShowcaseImageVariants,
  ShowcasePaginationUiState
} from './common'

export type ShowcaseAnnouncementCard = {
  id: string
  coverUrl: string | null
  coverImageVariants?: ShowcaseImageVariants | null
  cardCoverUrl?: string | null
  feedCoverUrl?: string | null
  bodyPreview: string
  bodyText: string
  timeText: string
  viewCount: number
}

export type ShowcaseAnnouncementsUiState = {
  initialListLoading?: boolean
  announcementNotificationsEnabled: boolean | null
  announcementNotificationsBusy: boolean
  bottomBar: ShowcaseBottomBarUiState

  title: string
  items: ShowcaseAnnouncementCard[]
  isLoading: boolean
  statusMessage: string | null
  focusedAnnouncementId: string | null
  unavailableAnnouncementId?: string | null
  announcementLoadError?: string | null

  pagination: ShowcasePaginationUiState
}

export type ShowcaseAnnouncementsActions = ShowcaseBottomNavigationActions & {
  onSetAnnouncementNotifications: (enabled: boolean) => void
  onBackToHome: () => void
  onBack: () => void
  onRefresh: () => void
  onOpenAnnouncement: (id: string) => void
  onTrackAnnouncementView: (id: string) => void
  onOpenAnnouncementImage: (id: string) => void
  onConsumeFocusedAnnouncement: () => void
  onLoadMore: () => Promise<void> | void
}

export type ShowcaseAnnouncementEditUiState = {
  coverDraftUrl: string | null
  bodyDraft: string
  editingId: string | null
  errorMessage: string | null
  successMessage: string | null
  statusMessage: string | null
  coverUploadErrorMessage: string | null
  isSubmitting: boolean
  isBlockingInput: boolean
  submittingAction: 'save' | 'publish' | 'delete' | null

  composerExpanded: boolean

  canStartNew: boolean
  canDeleteSelected: boolean
  canSaveDraft: boolean
  canPublish: boolean

  draftItems: ShowcaseAnnouncementCard[]

  selectedIds: string[]

  previewItem: ShowcaseAnnouncementCard | null
  previewVisible: boolean
  hasUnsavedChanges: boolean
  pendingExitTarget: 'back' | 'home' | null

  pagination: ShowcasePaginationUiState
}

export type ShowcaseAnnouncementEditActions = {
  onBackToHome: () => void
  onBack: () => void
  onConfirmExit: () => void
  onDismissExitConfirm: () => void

  onStartNew: () => void

  onPickCover: (value: File | Blob | string) => void
  onRemoveCover: () => void
  onOpenCoverPreview: () => void
  onBodyChange: (value: string) => void

  onSaveDraft: () => void | Promise<void>
  onPushNow: () => void | Promise<void>

  onOpenItem: (id: string) => void
  onPreviewItem: (id: string) => void
  onDismissPreview: () => void
  onToggleSelect: (id: string) => void
  onClearSelection: () => void
  onDeleteSelected: () => void | Promise<void>
  onLoadMore: () => Promise<void> | void
}