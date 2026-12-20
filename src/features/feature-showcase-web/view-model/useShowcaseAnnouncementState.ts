'use client'

import { type ShowcaseAnnouncementsUiState, type ShowcaseStoreProfile, type ShowcaseAnnouncementEditUiState } from '../showcaseUiContract'
import { pageStateForUi } from './showcaseViewModelUtils'
import {
  useMemo,
  useRef,
  useState
} from 'react'
import {
  type CloudAnnouncement
} from '../showcaseCloudRepository'
import {
  SHOWCASE_PAGE_SIZE
} from '../showcaseCloudConfig'
import type {
  ShowcaseAnnouncementCard
} from '../showcaseUiContract'
import {
  type ShowcasePaginationRuntimeState,
  type DraftAnnouncement,
  loadViewedAnnouncementIdsLocally,
  loadPublishedAnnouncementsLocally,
  cloudAnnouncementToCard
} from './showcaseViewModelUtils'
import { useEffect } from 'react'
import { readAnnouncementNotificationPreference, subscribeAnnouncementNotificationPreference } from '../push/showcasePushRegistrationService'
import type { ShowcaseUiState } from '../ui-wiring/showcaseUiState'

export function useShowcaseAnnouncementState(storeId: string, defaultUiState: ShowcaseUiState) {
  const [announcementNotificationsEnabled, setAnnouncementNotificationsEnabled] = useState<boolean | null>(
    () => readAnnouncementNotificationPreference(storeId)
  )
  const [announcementNotificationsBusy, setAnnouncementNotificationsBusy] = useState(false)
  useEffect(() => {
    const update = () => setAnnouncementNotificationsEnabled(readAnnouncementNotificationPreference(storeId))
    update()
    return subscribeAnnouncementNotificationPreference(storeId, update)
  }, [storeId])

  const [announcements, setAnnouncements] = useState<CloudAnnouncement[]>(() => {
    return loadPublishedAnnouncementsLocally(storeId)
      .filter(item => item.status === 'published')
      .sort((left, right) => {
        return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
      })
  })

  const [announcementsEntryDotVisible, setAnnouncementsEntryDotVisible] = useState(false)

  const [adminAnnouncementDraftItems, setAdminAnnouncementDraftItems] = useState<DraftAnnouncement[]>([])

  const [adminAnnouncementComposerExpanded, setAdminAnnouncementComposerExpanded] = useState(defaultUiState.adminAnnouncementComposerExpanded)

  const [adminAnnouncementCoverDraftUrl, setAdminAnnouncementCoverDraftUrl] = useState<string | null>(defaultUiState.adminAnnouncementCoverDraftUrl)

  const [adminAnnouncementBodyDraft, setAdminAnnouncementBodyDraft] = useState(defaultUiState.adminAnnouncementBodyDraft)

  const [adminAnnouncementEditingId, setAdminAnnouncementEditingId] = useState<string | null>(defaultUiState.adminAnnouncementEditingId)

  const [adminAnnouncementSelectedIds, setAdminAnnouncementSelectedIds] = useState<string[]>(defaultUiState.adminAnnouncementSelectedIds)

  const [adminAnnouncementPreviewId, setAdminAnnouncementPreviewId] = useState<string | null>(defaultUiState.adminAnnouncementPreviewId)

  const [adminAnnouncementError, setAdminAnnouncementError] = useState<string | null>(defaultUiState.adminAnnouncementError)

  const [adminAnnouncementSuccess, setAdminAnnouncementSuccess] = useState(defaultUiState.adminAnnouncementSuccess)

  const [adminAnnouncementCoverUploadError, setAdminAnnouncementCoverUploadError] = useState<string | null>(null)

  const [adminAnnouncementIsSubmitting, setAdminAnnouncementIsSubmitting] = useState(defaultUiState.adminAnnouncementIsSubmitting)

  const [adminAnnouncementIsBlocking, setAdminAnnouncementIsBlocking] = useState(defaultUiState.adminAnnouncementIsBlocking)

  const [adminAnnouncementSubmittingAction, setAdminAnnouncementSubmittingAction] = useState<'save' | 'publish' | 'delete' | null>(null)

  const [pushTargetAnnouncementId, setPushTargetAnnouncementId] = useState<string | null>(defaultUiState.pushTargetAnnouncementId)

  const [seenAnnouncementIds, setSeenAnnouncementIds] = useState<string[]>(() => loadViewedAnnouncementIdsLocally(storeId))

  const [focusedAnnouncementId, setFocusedAnnouncementId] = useState<string | null>(null)
  const [announcementLoadError, setAnnouncementLoadError] = useState<string | null>(null)
  const announcementRetryTargetRef = useRef<string | null>(null)
  const announcementCloudLoadedStoreRef = useRef<string | null>(null)
  const [unavailableAnnouncementId, setUnavailableAnnouncementId] = useState<string | null>(null)

  const [publicAnnouncementsPagination, setPublicAnnouncementsPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.publicAnnouncements,
    hasMore: true,
    isLoadingMore: false
  })

  const [adminAnnouncementsPagination, setAdminAnnouncementsPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.adminAnnouncements,
    hasMore: true,
    isLoadingMore: false
  })

  const announcementEditorRef = useRef({
    generation: 0, body: '', id: null as string | null, cover: null as string | null, revision: null as number | null,
    variants: null as import('../showcaseModels').ShowcaseImageVariants | null
  })
  const announcementListRequestsRef = useRef({ generation: 0, publicMore: false, adminMore: false })

  const announcementClickCountInFlightRef = useRef<Set<string>>(new Set())

  const announcementCards = useMemo<ShowcaseAnnouncementCard[]>(() => {
    return announcements.map(cloudAnnouncementToCard)
  }, [announcements])

  return {
    announcementNotificationsEnabled,
    setAnnouncementNotificationsEnabled,
    announcementNotificationsBusy,
    setAnnouncementNotificationsBusy,
    announcements,
    setAnnouncements,
    announcementsEntryDotVisible,
    setAnnouncementsEntryDotVisible,
    adminAnnouncementDraftItems,
    setAdminAnnouncementDraftItems,
    adminAnnouncementComposerExpanded,
    setAdminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    setAdminAnnouncementCoverDraftUrl,
    adminAnnouncementBodyDraft,
    setAdminAnnouncementBodyDraft,
    adminAnnouncementEditingId,
    setAdminAnnouncementEditingId,
    adminAnnouncementSelectedIds,
    setAdminAnnouncementSelectedIds,
    adminAnnouncementPreviewId,
    setAdminAnnouncementPreviewId,
    adminAnnouncementError,
    setAdminAnnouncementError,
    adminAnnouncementSuccess,
    setAdminAnnouncementSuccess,
    adminAnnouncementCoverUploadError,
    setAdminAnnouncementCoverUploadError,
    adminAnnouncementIsSubmitting,
    setAdminAnnouncementIsSubmitting,
    adminAnnouncementIsBlocking,
    setAdminAnnouncementIsBlocking,
    adminAnnouncementSubmittingAction,
    setAdminAnnouncementSubmittingAction,
    pushTargetAnnouncementId,
    setPushTargetAnnouncementId,
    seenAnnouncementIds,
    setSeenAnnouncementIds,
    focusedAnnouncementId,
    setFocusedAnnouncementId,
    announcementLoadError,
    setAnnouncementLoadError,
    announcementRetryTargetRef,
    announcementCloudLoadedStoreRef,
    unavailableAnnouncementId,
    setUnavailableAnnouncementId,
    publicAnnouncementsPagination,
    setPublicAnnouncementsPagination,
    adminAnnouncementsPagination,
    setAdminAnnouncementsPagination,
    announcementClickCountInFlightRef,
    announcementListRequestsRef,
    announcementEditorRef,
    announcementCards
  }
}
type ShowcaseAnnouncementsUiInput = {
  announcementNotificationsEnabled: boolean | null
  announcementNotificationsBusy: boolean
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  storeProfileForUi: ShowcaseStoreProfile
  announcementCards: ShowcaseAnnouncementCard[]
  isLoading: boolean
  statusMessage: string | null
  snackbarMessage: string | null
  focusedAnnouncementId: string | null
  unavailableAnnouncementId: string | null
  announcementLoadError: string | null
  publicAnnouncementsPagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseAnnouncementsUiState(input: ShowcaseAnnouncementsUiInput): ShowcaseAnnouncementsUiState {
  const {
    announcementNotificationsEnabled,
    announcementNotificationsBusy,
    bottomBarState,
    storeProfileForUi,
    announcementCards,
    isLoading,
    statusMessage,
    snackbarMessage,
    focusedAnnouncementId,
    unavailableAnnouncementId,
    announcementLoadError,
    publicAnnouncementsPagination,
  } = input

  return {
    announcementNotificationsEnabled,
    announcementNotificationsBusy,
    bottomBar: bottomBarState,

    title: storeProfileForUi.displayName || 'Announcements',
    items: announcementCards,
    isLoading,
    statusMessage: statusMessage || snackbarMessage,
    focusedAnnouncementId,
    unavailableAnnouncementId,
    announcementLoadError,

    pagination: pageStateForUi(publicAnnouncementsPagination)
  }
}

type ShowcaseAnnouncementEditUiInput = {
  adminAnnouncementSelectedIds: string[]
  adminAnnouncementComposerExpanded: boolean
  adminAnnouncementCoverDraftUrl: string | null
  adminAnnouncementBodyDraft: string
  adminAnnouncementEditingId: string | null
  adminAnnouncementError: string | null
  adminAnnouncementSuccess: string | null
  statusMessage: string | null
  adminAnnouncementCoverUploadError: string | null
  adminAnnouncementIsSubmitting: boolean
  adminAnnouncementIsBlocking: boolean
  adminAnnouncementSubmittingAction: "delete" | "save" | "publish" | null
  adminAnnouncementCards: ShowcaseAnnouncementCard[]
  adminAnnouncementPreviewId: string | null
  hasUnsavedAdminAnnouncementDraft: () => boolean
  adminAnnouncementPendingExitTarget: "back" | "home" | null
  adminAnnouncementsPagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseAnnouncementEditUiState(input: ShowcaseAnnouncementEditUiInput): ShowcaseAnnouncementEditUiState {
  const {
    adminAnnouncementSelectedIds,
    adminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    adminAnnouncementBodyDraft,
    adminAnnouncementEditingId,
    adminAnnouncementError,
    adminAnnouncementSuccess,
    statusMessage,
    adminAnnouncementCoverUploadError,
    adminAnnouncementIsSubmitting,
    adminAnnouncementIsBlocking,
    adminAnnouncementSubmittingAction,
    adminAnnouncementCards,
    adminAnnouncementPreviewId,
    hasUnsavedAdminAnnouncementDraft,
    adminAnnouncementPendingExitTarget,
    adminAnnouncementsPagination,
  } = input

  const hasAnnouncementSelection = adminAnnouncementSelectedIds.length > 0

  const hasAnnouncementEditorCover = adminAnnouncementComposerExpanded && Boolean(adminAnnouncementCoverDraftUrl?.trim())

  const selectedAnnouncementDraftCount = adminAnnouncementSelectedIds.length

  const canPublishAnnouncementFromEditor = hasAnnouncementEditorCover && selectedAnnouncementDraftCount === 0

  const canPublishSelectedAnnouncementDraft = !hasAnnouncementEditorCover && selectedAnnouncementDraftCount === 1

  return {
    coverDraftUrl: adminAnnouncementCoverDraftUrl,
    bodyDraft: adminAnnouncementBodyDraft,
    editingId: adminAnnouncementEditingId,
    errorMessage: adminAnnouncementError,
    successMessage: adminAnnouncementSuccess,
    statusMessage,
    coverUploadErrorMessage: adminAnnouncementCoverUploadError,
    isSubmitting: adminAnnouncementIsSubmitting,
    isBlockingInput: adminAnnouncementIsBlocking,
    submittingAction: adminAnnouncementSubmittingAction,

    composerExpanded: adminAnnouncementComposerExpanded,

    canStartNew: !adminAnnouncementComposerExpanded && !adminAnnouncementIsSubmitting,
    canDeleteSelected: hasAnnouncementSelection && !adminAnnouncementIsSubmitting,
    canSaveDraft: hasAnnouncementEditorCover && !adminAnnouncementIsSubmitting,
    canPublish: (
      canPublishAnnouncementFromEditor ||
      canPublishSelectedAnnouncementDraft
    ) && !adminAnnouncementIsSubmitting,

    draftItems: adminAnnouncementCards,

    selectedIds: adminAnnouncementSelectedIds,

    previewItem: adminAnnouncementPreviewId
      ? adminAnnouncementCards.find(item => item.id === adminAnnouncementPreviewId) || null
      : null,
    previewVisible: Boolean(adminAnnouncementPreviewId),
    hasUnsavedChanges: hasUnsavedAdminAnnouncementDraft(),
    pendingExitTarget: adminAnnouncementPendingExitTarget,

    pagination: pageStateForUi(adminAnnouncementsPagination)
  }
}
