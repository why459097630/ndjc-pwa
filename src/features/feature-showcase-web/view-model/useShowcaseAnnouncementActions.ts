'use client'

import { ShowcaseReadCache, showcaseReadKey } from './showcaseReadCache'
import { pagedReadAppend, pagedReadPagination, refreshPagedRead, refreshScopedPagedRead, type ShowcasePagedRead } from './showcasePagedRead'
import { prepareShowcaseImageVariants, rememberImageDraftSource, imageDraftSource } from './showcaseImageProcessing'

import { type ShowcaseBottomNavigationActions, type ShowcaseAnnouncementsActions, type ShowcaseAnnouncementEditActions } from '../showcaseUiContract'
import {
  blobToDataImageUrl,
  createRemoteOnlyImageVariants,
  isBrowser,
  loadAdminAnnouncementEditorDraftLocally,
  validateShowcaseImageUploadFile
} from './showcaseViewModelUtils'

import { announcementImageUrls, queueAnnouncementImageCleanup, flushAnnouncementImageCleanup } from './showcaseAnnouncementImageCleanup'
import { selectAnnouncementCoverUrl } from '../showcaseImageVariants'
import type { ShowcaseImageVariants } from '../showcaseModels'
import type {
  CloudAnnouncement,
  MerchantAuthSession,
  ShowcaseCloudRepository
} from '../showcaseCloudRepository'
import type { ShowcaseAnnouncementCard, ShowcaseScreenName } from '../showcaseUiContract'
import type { DraftAnnouncement, LocalTempImageRecord, UploadedShowcaseImage } from './showcaseViewModelUtils'

type ShowcasePaginationRuntimeStateLike = {
  nextOffset: number
  hasMore: boolean
  isLoadingMore: boolean
}

type StateSetter<T> = (value: T | ((current: T) => T)) => void

type ShowcaseAnnouncementActionsContext = {
  announcementReadCacheRef: { current: ShowcaseReadCache<ShowcasePagedRead<CloudAnnouncement>> }
  announcementPushFocusRef: { current: { storeId: string; id: string; item: CloudAnnouncement | null } | null }
  merchantSession: MerchantAuthSession | null
  isAdminLoggedIn: boolean
  notificationBadgeEpochRef: { current: { announcement: number; booking: number } }
  setPublicAnnouncementsLoading: (loading: boolean) => void
  clientId: string
  announcementsEntryPollingTimerRef: { current: number | null }
  setPendingShowcasePushRoute: (route: { type: 'announcement'; announcementId: string } | null) => void
  pickAndUploadImageWithVariants: (input: { bucket: 'announcement'; pathPrefix: string; file: Blob }) => Promise<UploadedShowcaseImage | null>
  adminAnnouncementIsBlocking: boolean
  adminAnnouncementPendingExitTarget: 'back' | 'home' | null
  setAdminAnnouncementPendingExitTarget: (target: 'back' | 'home' | null) => void
  closeToHome: () => void
  SHOWCASE_PAGE_SIZE: {
    publicAnnouncements: number
    adminAnnouncements: number
  }
  SHOWCASE_PUBLISHED_ANNOUNCEMENTS_KEY: string
  ShowcaseScreens: Record<string, ShowcaseScreenName>
  adminAnnouncementBodyDraft: string
  adminAnnouncementComposerExpanded: boolean
  adminAnnouncementCoverDraftUrl: string | null
  adminAnnouncementDraftItems: DraftAnnouncement[]
  adminAnnouncementEditingId: string | null
  adminAnnouncementIsSubmitting: boolean
  adminAnnouncementPreviewId: string | null
  adminAnnouncementSelectedIds: string[]
  adminAnnouncementsPagination: ShowcasePaginationRuntimeStateLike
  setAnnouncementLoadError: StateSetter<string | null>
  announcementRetryTargetRef: { current: string | null }
  announcementCloudLoadedStoreRef: { current: string | null }
  announcementClickCountInFlightRef: { current: Set<string> }
  announcementEditorRef: { current: { generation: number; body: string; id: string | null; cover: string | null; variants: ShowcaseImageVariants | null; revision: number | null } }
  announcementListRequestsRef: { current: { generation: number; publicMore: boolean; adminMore: boolean } }
  currentScreenRef: { current: ShowcaseScreenName }
  announcements: CloudAnnouncement[]
  announcementsBackTargetRef: { current: ShowcaseScreenName }
  announcementsEntryDotVisible: boolean
  bindMerchantSessionToRepository: (repository: ShowcaseCloudRepository) => void
  bookingsEntryDotVisible: boolean
  clearAdminAnnouncementDraftLocalImages: (storeId: string) => void
  clearAdminAnnouncementEditorDraftLocally: (storeId: string) => void
  createUuidLikeId: () => string
  deleteAppOwnedLocalFileUri: (...args: any[]) => void
  ensureValidMerchantSessionLoadedForCloud: () => Promise<MerchantAuthSession | null>
  formatDateTimeText: (value: number | null | undefined) => string
  guardOfflineWriteOperation: () => boolean
  handleMerchantAuthExpiredIfNeeded: (error: unknown) => Promise<boolean>
  isAppOwnedLocalFileUri: (...args: any[]) => boolean
  isLocalImageUri: (url: string) => boolean
  loadCountedAnnouncementClickIdsLocally: (storeId: string) => string[]
  loadPublishedAnnouncementsLocally: (storeId: string) => CloudAnnouncement[]
  loadViewedAnnouncementIdsLocally: (storeId: string) => string[]
  merchantSessionEnsureFailureMessage: () => string
  merchantSessionEnsureSnackbarMessage: () => string
  mergeUniqueById: <T extends { id: string }>(current: T[], next: T[]) => T[]
  nowMillis: () => number
  persistAdminAnnouncementEditorDraftLocally: (storeId: string, draft: DraftAnnouncement) => void
  persistPublishedAnnouncementsLocally: (storeId: string, items: CloudAnnouncement[]) => void
  pruneAnnouncementMarksWhenCompletePageLoaded: (...args: any[]) => void
  publicAnnouncementsPagination: ShowcasePaginationRuntimeStateLike
  readJson: <T>(key: string, fallback: T) => T
  refreshAdminHomeCloudState: (...args: any[]) => Promise<void> | void
  rememberLocalTempImage: (storeId: string, scope: LocalTempImageRecord['scope'], url: string) => void
  removePendingSync: (id: string) => void
  repository: ShowcaseCloudRepository
  retryMerchantCloudOperationAfterAuthRefresh: (input: any) => Promise<any>
  saveCountedAnnouncementClickIdsLocally: (storeId: string, ids: string[]) => void
  saveViewedAnnouncementIdsLocally: (storeId: string, ids: string[]) => void
  screen: ShowcaseScreenName
  seenAnnouncementIds: string[]
  setAdminAnnouncementBodyDraft: StateSetter<string>
  setAdminAnnouncementComposerExpanded: StateSetter<boolean>
  setAdminAnnouncementCoverDraftUrl: StateSetter<string | null>
  setAdminAnnouncementDraftItems: StateSetter<DraftAnnouncement[]>
  setAdminAnnouncementEditingId: StateSetter<string | null>
  setAdminAnnouncementError: StateSetter<string | null>
  setAdminAnnouncementCoverUploadError: StateSetter<string | null>
  setAdminAnnouncementIsBlocking: StateSetter<boolean>
  setAdminAnnouncementIsSubmitting: StateSetter<boolean>
  setAdminAnnouncementPreviewId: StateSetter<string | null>
  setAdminAnnouncementSelectedIds: StateSetter<string[]>
  setAdminAnnouncementSubmittingAction: StateSetter<'save' | 'publish' | 'delete' | null>
  setAdminAnnouncementSuccess: StateSetter<string | null>
  setAdminAnnouncementsPagination: StateSetter<ShowcasePaginationRuntimeStateLike>
  setAnnouncements: StateSetter<CloudAnnouncement[]>
  setAnnouncementsEntryDotVisible: StateSetter<boolean>
  setFocusedAnnouncementId: StateSetter<string | null>
  setUnavailableAnnouncementId: StateSetter<string | null>
  setPreviousScreen: StateSetter<ShowcaseScreenName>
  setPublicAnnouncementsPagination: StateSetter<ShowcasePaginationRuntimeStateLike>
  setPushTargetAnnouncementId: StateSetter<string | null>
  setScreen: StateSetter<ShowcaseScreenName>
  setScreenBack: (screen: ShowcaseScreenName) => void
  setSeenAnnouncementIds: StateSetter<string[]>
  setStatusMessage: StateSetter<string | null>
  setStoreMerchantSessionFromAuthSession: (session: MerchantAuthSession) => void
  showSnackbar: (message: string) => void
  storeId: string
}

type ShowcaseAnnouncementUiActionsInput = {
  bottomNavigationActions: ShowcaseBottomNavigationActions
  handleShowcaseBack: () => boolean
}

export function createShowcaseAnnouncementActions(context: ShowcaseAnnouncementActionsContext) {
  const {
    clientId,
    announcementReadCacheRef, announcementPushFocusRef, merchantSession, isAdminLoggedIn,
    notificationBadgeEpochRef,
    announcementsEntryPollingTimerRef,
    setPendingShowcasePushRoute,
    pickAndUploadImageWithVariants,
    adminAnnouncementIsBlocking,
    adminAnnouncementPendingExitTarget,
    setAdminAnnouncementPendingExitTarget,
    SHOWCASE_PAGE_SIZE,
    SHOWCASE_PUBLISHED_ANNOUNCEMENTS_KEY,
    ShowcaseScreens,
    adminAnnouncementBodyDraft,
    adminAnnouncementComposerExpanded,
    adminAnnouncementCoverDraftUrl,
    adminAnnouncementDraftItems,
    adminAnnouncementEditingId,
    adminAnnouncementIsSubmitting,
    adminAnnouncementPreviewId,
    adminAnnouncementSelectedIds,
    adminAnnouncementsPagination,
    setAnnouncementLoadError,
    announcementRetryTargetRef,
    announcementCloudLoadedStoreRef,
    announcementClickCountInFlightRef,
    announcementListRequestsRef,
    announcementEditorRef,
    currentScreenRef,
    announcements,
    announcementsBackTargetRef,
    announcementsEntryDotVisible,
    bindMerchantSessionToRepository,
    bookingsEntryDotVisible,
    clearAdminAnnouncementDraftLocalImages,
    clearAdminAnnouncementEditorDraftLocally,
    createUuidLikeId,
    deleteAppOwnedLocalFileUri,
    ensureValidMerchantSessionLoadedForCloud,
    formatDateTimeText,
    guardOfflineWriteOperation,
    handleMerchantAuthExpiredIfNeeded,
    isAppOwnedLocalFileUri,
    isLocalImageUri,
    loadCountedAnnouncementClickIdsLocally,
    loadPublishedAnnouncementsLocally,
    loadViewedAnnouncementIdsLocally,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    mergeUniqueById,
    nowMillis,
    persistAdminAnnouncementEditorDraftLocally,
    persistPublishedAnnouncementsLocally,
    pruneAnnouncementMarksWhenCompletePageLoaded,
    publicAnnouncementsPagination,
    readJson,
    refreshAdminHomeCloudState,
    rememberLocalTempImage,
    removePendingSync,
    repository,
    retryMerchantCloudOperationAfterAuthRefresh,
    saveCountedAnnouncementClickIdsLocally,
    saveViewedAnnouncementIdsLocally,
    screen,
    seenAnnouncementIds,
    setAdminAnnouncementBodyDraft,
    setAdminAnnouncementComposerExpanded,
    setAdminAnnouncementCoverDraftUrl,
    setAdminAnnouncementDraftItems,
    setAdminAnnouncementEditingId,
    setAdminAnnouncementError,
    setAdminAnnouncementCoverUploadError,
    setAdminAnnouncementIsBlocking,
    setAdminAnnouncementIsSubmitting,
    setAdminAnnouncementPreviewId,
    setAdminAnnouncementSelectedIds,
    setAdminAnnouncementSubmittingAction,
    setAdminAnnouncementSuccess,
    setAdminAnnouncementsPagination,
    setAnnouncements,
    setAnnouncementsEntryDotVisible,
    setFocusedAnnouncementId,
    setUnavailableAnnouncementId,
    setPreviousScreen,
    setPublicAnnouncementsPagination,
    setPushTargetAnnouncementId,
    setScreen,
    setScreenBack,
    setSeenAnnouncementIds,
    setStatusMessage,
    setStoreMerchantSessionFromAuthSession,
    showSnackbar,
    storeId,
  } = context



  function sortedAnnouncementsForStorage(items: CloudAnnouncement[]): CloudAnnouncement[] {
    return items.slice().sort((left, right) => {
      return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
    })
  }

  function backFromAnnouncements(): void {
    announcementPushFocusRef.current = null
    setFocusedAnnouncementId(null)
    setScreenBack(announcementsBackTargetRef.current || ShowcaseScreens.Home)
  }

  function startAnnouncementsEntryPolling(): void {
    if (!isBrowser()) return
    if (announcementsEntryPollingTimerRef.current != null) return

    void refreshAnnouncementsEntryDotOnce()

    announcementsEntryPollingTimerRef.current = window.setInterval(() => {
      void refreshAnnouncementsEntryDotOnce()
    }, 10000)
  }

  function stopAnnouncementsEntryPolling(): void {
    if (announcementsEntryPollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(announcementsEntryPollingTimerRef.current)
      announcementsEntryPollingTimerRef.current = null
    }
  }

  async function uploadAnnouncementCoverIfNeeded(valueInput: string | null): Promise<UploadedShowcaseImage | null> {
    const value = valueInput?.trim() || null

    if (!value) return null

    if (!isLocalImageUri(value)) {
      return {
        url: value,
        variants: createRemoteOnlyImageVariants(value)
      }
    }

    try {
      const response = await fetch(value)

      if (!response.ok) {
        return null
      }

      const blob = imageDraftSource(value) || await response.blob()
      const uploadedImage = await pickAndUploadImageWithVariants({
        bucket: 'announcement',
        pathPrefix: 'covers',
        file: blob
      })

      if (!uploadedImage) {
        return null
      }

      rememberLocalTempImage(storeId, 'admin-announcement', value)
      return uploadedImage
    } catch {
      return null
    }
  }

  async function resolveAnnouncementCoverDraftUrl(fileOrUrl: File | Blob | string): Promise<string | null> {
    if (typeof fileOrUrl === 'string') {
      const url = fileOrUrl.trim()
      return url || null
    }
  
    const uploadGuardMessage = validateShowcaseImageUploadFile(fileOrUrl, 'announcement')
  
    if (uploadGuardMessage) {
      throw new Error(uploadGuardMessage)
    }
  
    const preview = await prepareShowcaseImageVariants(fileOrUrl, [{ name: 'large', maxLongEdge: 1280, jpegQuality: 0.86 }])
    const url = await blobToDataImageUrl(preview.get('large')!)
    if (url) rememberImageDraftSource(url, fileOrUrl)
    return url
  }

  async function onAnnouncementPushArrived(
    announcementIdInput: string, isCurrent: () => boolean = () => true
  ): Promise<void> {
    const id = announcementIdInput.trim()
    if (!id || !isCurrent()) return
    const target = { storeId, id, item: null as CloudAnnouncement | null }
    announcementPushFocusRef.current = target
    const active = () => isCurrent() && announcementPushFocusRef.current === target
    let unavailable = false
    announcementRetryTargetRef.current = null
    setAnnouncementLoadError(null)
    setUnavailableAnnouncementId(null)
    setFocusedAnnouncementId(null)
    announcementsBackTargetRef.current = ShowcaseScreens.Home
    setPendingShowcasePushRoute({ type: 'announcement', announcementId: id })
    setPreviousScreen(ShowcaseScreens.Home)
    setScreen(ShowcaseScreens.Announcements)
    const cached = announcements.find(item => item.id === id && item.storeId === storeId && item.status === 'published')
      || loadPublishedAnnouncementsLocally(storeId).find(item => item.id === id && item.storeId === storeId && item.status === 'published')
    if (cached) {
      target.item = cached
      setAnnouncements(current => sortedAnnouncementsForStorage(mergeUniqueById(current, [cached])))
      setFocusedAnnouncementId(id)
      void trackAnnouncementClickOnce(id)
    }
    try {
      const item = await repository.fetchPublishedAnnouncementById(storeId, id)
      if (!active()) return
      if (!item) {
        unavailable = true
        setAnnouncements(current => current.filter(item => item.id !== id))
        persistPublishedAnnouncementsLocally(storeId, loadPublishedAnnouncementsLocally(storeId).filter(item => item.id !== id))
        setFocusedAnnouncementId(null)
        setUnavailableAnnouncementId(id)
        return
      }
      target.item = item
      setAnnouncements(current => sortedAnnouncementsForStorage(mergeUniqueById(current, [item])))
      const stored = loadPublishedAnnouncementsLocally(storeId)
      persistPublishedAnnouncementsLocally(storeId, sortedAnnouncementsForStorage(mergeUniqueById(stored, [item])))
      if (!cached) {
        setFocusedAnnouncementId(id)
        void trackAnnouncementClickOnce(id)
      }
    } catch {
      if (!active()) return
      announcementRetryTargetRef.current = id
      setAnnouncementLoadError('Could not load this announcement. Please try again.')
    } finally {
      if (active()) {
        setPendingShowcasePushRoute(null)
        if (unavailable) announcementPushFocusRef.current = null
      }
    }
  }

  function requestAdminAnnouncementExit(target: 'back' | 'home'): void {
    if (adminAnnouncementIsSubmitting || adminAnnouncementIsBlocking) return

    if (hasUnsavedAdminAnnouncementDraft()) {
      setAdminAnnouncementPendingExitTarget(target)
      return
    }

    if (target === 'home') {
      discardAdminAnnouncementDraftAndGoHome()
      return
    }

    discardAdminAnnouncementDraftAndBack()
  }

  function confirmAdminAnnouncementExit(): void {
    const target = adminAnnouncementPendingExitTarget
    setAdminAnnouncementPendingExitTarget(null)

    if (target === 'home') {
      discardAdminAnnouncementDraftAndGoHome()
      return
    }

    discardAdminAnnouncementDraftAndBack()
  }

  async function openAdminAnnouncementPublisher(): Promise<void> {
    void syncMerchantAnnouncementsFromCloud()

    const cached = loadAdminAnnouncementEditorDraftLocally(storeId)

    setPreviousScreen(screen)

    if (cached) {
      setScreen('AdminAnnouncementEdit')
      setAdminAnnouncementComposerExpanded(true)
      Object.assign(announcementEditorRef.current, {
        generation: announcementEditorRef.current.generation + 1, body: cached.body,
        id: cached.id || null, cover: cached.coverUrl, variants: cached.coverImageVariants, revision: cached.revision ?? null
      })
      setAdminAnnouncementCoverDraftUrl(cached.coverUrl)
      setAdminAnnouncementBodyDraft(cached.body)
      setAdminAnnouncementEditingId(cached.id || null)
      setAdminAnnouncementSelectedIds([])
      setAdminAnnouncementPreviewId(null)
      setAdminAnnouncementError(null)
      setAdminAnnouncementSuccess(null)
      setAdminAnnouncementIsSubmitting(false)
      setAdminAnnouncementIsBlocking(false)
      return
    }

    resetAnnouncementEditorRef()
    setScreen('AdminAnnouncementEdit')
    setAdminAnnouncementComposerExpanded(true)
    setAdminAnnouncementCoverDraftUrl(null)
    setAdminAnnouncementBodyDraft('')
    setAdminAnnouncementEditingId(null)
    setAdminAnnouncementSelectedIds([])
    setAdminAnnouncementPreviewId(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementIsSubmitting(false)
    setAdminAnnouncementIsBlocking(false)
    setAdminAnnouncementSubmittingAction(null)
  }

  function openAnnouncementsFromBottomBar(): void {
    announcementPushFocusRef.current = null
    announcementRetryTargetRef.current = null
    setUnavailableAnnouncementId(null)
    if (screen === ShowcaseScreens.Announcements) {
      setFocusedAnnouncementId(null)
      void syncPublicAnnouncementsFromCloud(true)
      return
    }

    const backTarget = screen || ShowcaseScreens.Home

    announcementsBackTargetRef.current = backTarget
    setPreviousScreen(backTarget)
    setFocusedAnnouncementId(null)
    setScreen(ShowcaseScreens.Announcements)

    void syncPublicAnnouncementsFromCloud(true)
  }

  function persistAnnouncementEditorDraft(storeId: string, draft: DraftAnnouncement): void {
    persistAdminAnnouncementEditorDraftLocally(storeId, { ...draft, revision: announcementEditorRef.current.revision })
  }

  function resetAnnouncementEditorRef(): void {
    const editor = announcementEditorRef.current
    Object.assign(editor, { generation: editor.generation + 1, body: '', id: null, cover: null, variants: null, revision: null })
  }

  function startNewAnnouncement(): void {
    resetAnnouncementEditorRef()
    clearAdminAnnouncementEditorDraftLocally(storeId)
    clearAdminAnnouncementDraftLocalImages(storeId)

    setAdminAnnouncementEditingId(null)
    setAdminAnnouncementCoverDraftUrl(null)
    setAdminAnnouncementBodyDraft('')
    setAdminAnnouncementSelectedIds([])
    setAdminAnnouncementPreviewId(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementCoverUploadError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementIsSubmitting(false)
    setAdminAnnouncementIsBlocking(false)
    setAdminAnnouncementComposerExpanded(true)
  }

  function editAnnouncement(idInput: string): void {
    const id = idInput.trim()
    if (!id) return

    const draft = adminAnnouncementDraftItems.find(item => {
      return item.id === id && item.status === 'draft'
    }) || null

    if (!draft) return

    Object.assign(announcementEditorRef.current, {
      generation: announcementEditorRef.current.generation + 1, id: draft.id, revision: draft.revision ?? null,
      body: draft.body, cover: draft.coverUrl, variants: draft.coverImageVariants ?? null
    })
    setAdminAnnouncementEditingId(draft.id)
    setAdminAnnouncementCoverDraftUrl(draft.coverUrl)
    setAdminAnnouncementBodyDraft(draft.body)
    setAdminAnnouncementSelectedIds([])
    setAdminAnnouncementPreviewId(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementCoverUploadError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementComposerExpanded(true)

    persistAnnouncementEditorDraft(storeId, {
      id: draft.id,
      coverUrl: draft.coverUrl,
      coverImageVariants: draft.coverImageVariants ?? null,
      body: draft.body,
      status: 'draft',
      createdAt: draft.createdAt || nowMillis(),
      updatedAt: draft.updatedAt || nowMillis(),
      viewCount: draft.viewCount || 0
    })
  }

  async function saveAnnouncement(status: 'draft' | 'published'): Promise<void> {
    const draftBody = adminAnnouncementBodyDraft.trim()
    const draftCoverUrl = adminAnnouncementComposerExpanded
      ? adminAnnouncementCoverDraftUrl?.trim() || ''
      : ''
    const hasEditorCover = Boolean(draftCoverUrl)
    const selectedIds = adminAnnouncementSelectedIds
      .map(id => id.trim())
      .filter(Boolean)

    const selectedDraft = status === 'published' && selectedIds.length === 1
      ? adminAnnouncementDraftItems.find(item => item.id === selectedIds[0] && item.status === 'draft') || null
      : null

    if (status === 'published' && selectedDraft && selectedDraft.id === adminAnnouncementEditingId && hasUnsavedAdminAnnouncementDraft()) {
      setAdminAnnouncementError('Save changes to this draft before publishing.')
      setAdminAnnouncementSuccess(null)
      return
    }

    if (status === 'published' && !selectedDraft) {
      setAdminAnnouncementError('Select one saved draft to publish.')
      setAdminAnnouncementSuccess(null)
      return
    }

    if (status === 'draft' && !hasEditorCover) {
      setAdminAnnouncementError('Cover image is required.')
      setAdminAnnouncementSuccess(null)
      return
    }

    if (selectedDraft && !selectedDraft.coverUrl?.trim()) {
      setAdminAnnouncementError('Cover image is required.')
      setAdminAnnouncementSuccess(null)
      return
    }

    if (guardOfflineWriteOperation()) {
      setAdminAnnouncementError('You are offline. Please reconnect and try again.')
      setAdminAnnouncementSuccess(null)
      return
    }

    const now = nowMillis()
    const editingPublished = adminAnnouncementEditingId
      ? announcements.some(item => item.id === adminAnnouncementEditingId && item.status !== 'draft')
      : false

    const editingDraft = adminAnnouncementEditingId && !editingPublished
      ? adminAnnouncementDraftItems.find(item => {
        return item.id === adminAnnouncementEditingId && item.status === 'draft'
      }) || null
      : null

    // A failed first publication retains its editor ID for a safe retry.
    // Published items remain protected by the explicit check and database rule.
    const retryingEditor = Boolean(adminAnnouncementEditingId && announcementEditorRef.current.id === adminAnnouncementEditingId)
    if (editingPublished || (adminAnnouncementEditingId && !editingDraft && !retryingEditor)) {
      setAdminAnnouncementError('Published announcements cannot be edited. Create a new announcement.')
      return
    }

    const safeEditingId = adminAnnouncementEditingId || null

    const targetId = selectedDraft?.id || editingDraft?.id || safeEditingId || createUuidLikeId()
    const preserveEditor = Boolean(selectedDraft && adminAnnouncementEditingId !== targetId &&
      (adminAnnouncementEditingId || hasUnsavedAdminAnnouncementDraft()))
    const existingEntity = selectedDraft || editingDraft || null
    const body = selectedDraft ? selectedDraft.body.trim() : draftBody
    const sourceCoverUrl = selectedDraft?.coverUrl || draftCoverUrl || null
    const nextStatus = status
    const viewCount = selectedDraft?.viewCount || existingEntity?.viewCount || 0

    setAdminAnnouncementError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementSubmittingAction(nextStatus === 'published' ? 'publish' : 'save')
    setAdminAnnouncementIsSubmitting(true)
    setAdminAnnouncementIsBlocking(true)
    setStatusMessage(null)

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setAdminAnnouncementError(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      let uploadedCoverUrl: string | null = sourceCoverUrl
      let coverImageVariants: ShowcaseImageVariants | null = selectedDraft?.coverImageVariants ??
        (announcementEditorRef.current.cover === uploadedCoverUrl ? announcementEditorRef.current.variants : null) ??
        (existingEntity?.coverUrl === uploadedCoverUrl ? existingEntity.coverImageVariants : null) ?? null

      if (uploadedCoverUrl) {
        const uploadedCover = await uploadAnnouncementCoverIfNeeded(uploadedCoverUrl)

        if (!uploadedCover) {
          const handled = await handleMerchantAuthExpiredIfNeeded(
            new Error(nextStatus === 'published' ? 'Cloud publish failed.' : 'Cloud save failed.')
          )

          if (handled) {
            setAdminAnnouncementIsSubmitting(false)
            setAdminAnnouncementIsBlocking(false)
            setAdminAnnouncementSubmittingAction(null)
            return
          }

          throw new Error(nextStatus === 'published' ? 'Cloud publish failed.' : 'Cloud save failed.')
        }

        uploadedCoverUrl = uploadedCover.url
        if (isLocalImageUri(sourceCoverUrl || '') || !coverImageVariants) {
          coverImageVariants = uploadedCover.variants
        }
      }

      let pushRecipientCount = 0
      // Keep the uploaded cover and stable ID available for retries after an uncertain write.
      if (!selectedDraft) {
        Object.assign(announcementEditorRef.current, {
          id: targetId, cover: uploadedCoverUrl, variants: coverImageVariants
        })
        setAdminAnnouncementEditingId(targetId)
        setAdminAnnouncementCoverDraftUrl(uploadedCoverUrl)
        persistAnnouncementEditorDraft(storeId, {
          id: targetId, coverUrl: uploadedCoverUrl, coverImageVariants, body,
          status: 'draft', createdAt: now, updatedAt: now, viewCount: 0
        })
      }

      const saveToCloud = async (): Promise<CloudAnnouncement | null> => {
        if (nextStatus === 'published') {
          if (!uploadedCoverUrl) return null
          const result = await repository.publishAnnouncement({
            id: targetId, storeId, coverUrl: uploadedCoverUrl, coverImageVariants, body,
            expectedRevision: selectedDraft?.revision ?? announcementEditorRef.current.revision
          })
          if (result) pushRecipientCount = result.total
          return result?.announcement || null
        }
        return repository.saveAnnouncementDraft({
          id: targetId, storeId, coverUrl: uploadedCoverUrl, coverImageVariants, body,
          expectedRevision: announcementEditorRef.current.revision
        })
      }

      let saved = await saveToCloud()
      if (!saved && /"code"\s*:\s*"40001"/.test(repository.lastAnnouncementUpsertBody || '')) {
        throw new Error('This announcement changed on another device. Your edits are kept. Reopen the latest draft or create a new announcement.')
      }
      if (!saved) {
        const detail = [
          repository.lastAnnouncementUpsertCode != null ? `code=${repository.lastAnnouncementUpsertCode}` : '',
          repository.lastAnnouncementUpsertBody ? `body=${repository.lastAnnouncementUpsertBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')
        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(detail || 'Cloud save failed.'),
          operation: saveToCloud,
          isSuccess: (value: unknown) => Boolean(value)
        })
        if (retry.status === 'handled_without_retry') {
          setAdminAnnouncementIsSubmitting(false)
          setAdminAnnouncementIsBlocking(false)
          setAdminAnnouncementSubmittingAction(null)
          return
        }
        if (retry.status === 'retried_success' && retry.value) {
          saved = retry.value
        } else {
          throw new Error(nextStatus === 'published' ? 'Cloud publish failed.' : 'Cloud save failed.')
        }
      }

      announcementReadCacheRef.current.clear()
      if (existingEntity) {
        const retained = new Set(announcementImageUrls(uploadedCoverUrl, coverImageVariants))
        queueAnnouncementImageCleanup(storeId, announcementImageUrls(existingEntity.coverUrl, existingEntity.coverImageVariants).filter(url => !retained.has(url)))
        void flushAnnouncementImageCleanup(storeId, repository)
      }

      if (nextStatus === 'published') {
        setAdminAnnouncementDraftItems(current => current.filter(item => item.id !== targetId))
        setAdminAnnouncementSelectedIds(current => current.filter(id => id !== targetId))
        setAdminAnnouncementPreviewId(current => current === targetId ? null : current)
        setPushTargetAnnouncementId(targetId)
        showSnackbar(pushRecipientCount
          ? 'Announcement published. Notifications queued.'
          : 'Announcement published. No subscribed devices.')
      }

      if (!preserveEditor) {
        clearAdminAnnouncementDraftLocalImages(storeId)
        clearAdminAnnouncementEditorDraftLocally(storeId)
      }

      await syncMerchantAnnouncementsFromCloud()
      if (!preserveEditor) {
        resetAnnouncementEditorRef()
        setAdminAnnouncementComposerExpanded(true)
        setAdminAnnouncementCoverDraftUrl(null)
        setAdminAnnouncementBodyDraft('')
        setAdminAnnouncementEditingId(null)
        setAdminAnnouncementCoverUploadError(null)
      }

      setAdminAnnouncementSelectedIds([])
      setAdminAnnouncementPreviewId(null)
      setAdminAnnouncementError(null)
      setAdminAnnouncementSuccess(nextStatus === 'published' ? 'Announcement published.' : 'Draft saved.')
      setAdminAnnouncementIsSubmitting(false)
      setAdminAnnouncementIsBlocking(false)
      setAdminAnnouncementSubmittingAction(null)
      setStatusMessage(nextStatus === 'published' ? 'Announcement published.' : 'Draft saved.')
      removePendingSync(`announcement-upsert:${targetId}`)

      if (nextStatus === 'published' && !preserveEditor) {
        await new Promise<void>(resolve => {
          window.setTimeout(resolve, 800)
        })

        setScreen('Admin')
        setStatusMessage(null)
        void refreshAdminHomeCloudState(false)
      }
    } catch (error) {
      const message = error instanceof Error && error.message.trim()
        ? error.message.trim()
        : nextStatus === 'published'
          ? 'Cloud publish failed.'
          : 'Cloud save failed.'

      setAdminAnnouncementError(message)
      setAdminAnnouncementSuccess(null)
      setAdminAnnouncementIsSubmitting(false)
      setAdminAnnouncementIsBlocking(false)
      setAdminAnnouncementSubmittingAction(null)
      setStatusMessage(nextStatus === 'published'
        ? `Couldn't publish announcement. ${message}`
        : `Couldn't save draft. ${message}`)
    }
  }

  async function deleteSelectedAnnouncements(ids = adminAnnouncementSelectedIds): Promise<void> {
    if (adminAnnouncementIsSubmitting) return

    const draftIdSet = new Set(
      adminAnnouncementDraftItems
        .filter(item => item.status === 'draft')
        .map(item => item.id)
    )

    const selected = Array.from(new Set(ids))
      .map(id => id.trim())
      .filter(id => id && draftIdSet.has(id))

    if (!selected.length) return

    if (guardOfflineWriteOperation()) {
      setAdminAnnouncementError('You are offline. Please reconnect and try again.')
      setAdminAnnouncementSuccess(null)
      return
    }

    setAdminAnnouncementSubmittingAction('delete')
    setAdminAnnouncementIsSubmitting(true)
    setAdminAnnouncementIsBlocking(true)
    setAdminAnnouncementError(null)
    setAdminAnnouncementSuccess(null)
    setStatusMessage(null)

    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setAdminAnnouncementError(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const versions = selected.map(id => ({ id, revision: adminAnnouncementDraftItems.find(item => item.id === id)?.revision ?? null }))
      const deleteDrafts = () => repository.deleteAnnouncementDrafts(storeId, versions)
      let deleteOk = await deleteDrafts()

      if (!deleteOk && /"code"\s*:\s*"40001"/.test(repository.lastDeleteBody || '')) {
        throw new Error('A draft changed on another device. Refresh and review it before deleting.')
      }
      if (!deleteOk) {
        const detail = [
          repository.lastDeleteCode != null ? `code=${repository.lastDeleteCode}` : '',
          repository.lastDeleteBody ? `body=${repository.lastDeleteBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')

        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(detail || 'Delete announcements failed.'),
          operation: deleteDrafts,
          isSuccess: (value: boolean) => value
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success') {
          deleteOk = true
        } else {
          throw new Error('Delete announcements failed.')
        }
      }

      announcementReadCacheRef.current.clear()
      queueAnnouncementImageCleanup(storeId, adminAnnouncementDraftItems
        .filter(item => selected.includes(item.id))
        .flatMap(item => announcementImageUrls(item.coverUrl, item.coverImageVariants)))
      void flushAnnouncementImageCleanup(storeId, repository)
      setAdminAnnouncementDraftItems(current => {
        return current.filter(item => {
          return item.status !== 'draft' || !selected.includes(item.id)
        })
      })

      const deletingEditorDraft = Boolean(adminAnnouncementEditingId && selected.includes(adminAnnouncementEditingId))
      const clearedEditingId = deletingEditorDraft ? null : adminAnnouncementEditingId
      const clearedCover = deletingEditorDraft ? null : adminAnnouncementCoverDraftUrl
      const clearedBody = deletingEditorDraft ? '' : adminAnnouncementBodyDraft

      const clearedPreviewId = adminAnnouncementPreviewId && selected.includes(adminAnnouncementPreviewId)
        ? null
        : adminAnnouncementPreviewId

      setAdminAnnouncementEditingId(clearedEditingId)
      setAdminAnnouncementCoverDraftUrl(clearedCover)
      setAdminAnnouncementBodyDraft(clearedBody)
      setAdminAnnouncementSelectedIds([])
      setAdminAnnouncementPreviewId(clearedPreviewId)
      setAdminAnnouncementError(null)
      setAdminAnnouncementSuccess(`Deleted ${selected.length} draft(s).`)

      if (deletingEditorDraft) {
        resetAnnouncementEditorRef()
        clearAdminAnnouncementEditorDraftLocally(storeId)
      } else if (clearedEditingId) {
        const draft = toAnnouncementEntity({
          id: clearedEditingId,
          coverUrl: clearedCover,
          body: clearedBody,
          status: 'draft',
          viewCount: 0
        })

        persistAnnouncementEditorDraft(storeId, draft)
      }
    } catch (error) {
      void syncMerchantAnnouncementsFromCloud()
      const message = error instanceof Error && error.message.trim()
        ? error.message.trim()
        : 'Delete announcements failed.'

      setAdminAnnouncementError(message)
      setAdminAnnouncementSuccess(null)
      setStatusMessage(message)
    } finally {
      setAdminAnnouncementIsSubmitting(false)
      setAdminAnnouncementIsBlocking(false)
      setAdminAnnouncementSubmittingAction(null)
    }
  }

  function hasAnnouncementBeenViewedLocally(idInput: string): boolean {
    const id = idInput.trim()
    if (!id) return false
    return seenAnnouncementIds.includes(id) || loadViewedAnnouncementIdsLocally(storeId).includes(id)
  }

  function markAnnouncementViewedLocally(idInput: string): void {
    const id = idInput.trim()
    if (!id) return

    const viewed = loadViewedAnnouncementIdsLocally(storeId)
    const nextViewed = Array.from(new Set([...viewed, id]))

    if (nextViewed.length !== viewed.length) {
      saveViewedAnnouncementIdsLocally(storeId, nextViewed)
    }

    setSeenAnnouncementIds(current => {
      if (current.includes(id)) return current
      return [...current, id]
    })
  }

  function markAnnouncementsViewedLocally(idsInput: string[]): void {
    const ids = Array.from(
      new Set(
        idsInput
          .map(id => id.trim())
          .filter(Boolean)
      )
    )

    if (!ids.length) return

    const viewed = loadViewedAnnouncementIdsLocally(storeId)
    const nextViewed = Array.from(new Set([...viewed, ...ids]))

    if (nextViewed.length !== viewed.length) {
      saveViewedAnnouncementIdsLocally(storeId, nextViewed)
    }

    setSeenAnnouncementIds(current => {
      const nextSeen = Array.from(new Set([...current, ...ids]))
      return nextSeen.length === current.length ? current : nextSeen
    })
  }

  function hasAnnouncementClickBeenCountedLocally(idInput: string): boolean {
    const id = idInput.trim()
    if (!id) return false
    return loadCountedAnnouncementClickIdsLocally(storeId).includes(id)
  }

  function markAnnouncementClickCountedLocally(idInput: string): void {
    const id = idInput.trim()
    if (!id) return

    const counted = loadCountedAnnouncementClickIdsLocally(storeId)
    if (counted.includes(id)) return

    saveCountedAnnouncementClickIdsLocally(storeId, [...counted, id])
  }

  function isAnnouncementSeen(idInput: string): boolean {
    return hasAnnouncementBeenViewedLocally(idInput)
  }

  function computeAnnouncementsEntryDot(itemsInput: CloudAnnouncement[]): boolean {
    return itemsInput
      .filter(item => item.status === 'published')
      .some(item => !isAnnouncementSeen(item.id))
  }

  function shouldShowAnnouncementsEntryDot(): boolean {
    if (screen === ShowcaseScreens.Announcements) return false

    return announcementsEntryDotVisible
  }

  function shouldShowBookingsEntryDot(): boolean {
    if (screen === ShowcaseScreens.CustomerBookings) return false

    return bookingsEntryDotVisible
  }

  async function trackAnnouncementClickOnce(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    if (hasAnnouncementClickBeenCountedLocally(id)) return
    if (announcementClickCountInFlightRef.current.has(id)) return

    announcementClickCountInFlightRef.current.add(id)

    try {
      const ok = await repository.incrementAnnouncementViewCount({
        storeId,
        announcementId: id
      })

      if (!ok) return

      markAnnouncementClickCountedLocally(id)

      setAnnouncements(current => current.map(item => {
        if (item.id !== id) return item

        return {
          ...item,
          viewCount: item.viewCount + 1
        }
      }))
    } finally {
      announcementClickCountInFlightRef.current.delete(id)
    }
  }

  async function openAnnouncement(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    let exists = announcements.some(item => {
      return item.id === id && item.status !== 'draft'
    })

    if (!exists) {
      await syncPublicAnnouncementsFromCloud(false)

      const cachedItems = loadPublishedAnnouncementsLocally(storeId)
      exists = cachedItems.some(item => {
        return item.id === id && item.status !== 'draft'
      })
    }

    if (!exists) return

    setFocusedAnnouncementId(current => current === id ? null : id)
    await trackAnnouncementClickOnce(id)
  }

  function toggleAnnouncementSelection(idInput: string): void {
    const id = idInput.trim()
    if (!id) return

    const exists = adminAnnouncementDraftItems.some(item => {
      return item.id === id && item.status === 'draft'
    })

    if (!exists) return

    setAdminAnnouncementSelectedIds(current => {
      if (current.includes(id)) {
        return current.filter(item => item !== id)
      }

      return [id]
    })
  }

  function announcementDraftTimeText(valueInput: number | null | undefined): string {
    return formatDateTimeText(valueInput) || 'Draft'
  }

  function announcementPublishedTimeText(valueInput: number | null | undefined): string {
    return formatDateTimeText(valueInput) || 'Just now'
  }

  function toAnnouncementEntity(input: {
    id?: string | null
    coverUrl?: string | null
    coverImageVariants?: ShowcaseImageVariants | null
    body: string
    status: 'draft' | 'published'
    viewCount?: number | null
  }): DraftAnnouncement {
    const now = nowMillis()

    return {
      id: input.id || createUuidLikeId(),
      coverUrl: input.coverUrl || null,
      coverImageVariants: input.coverImageVariants ?? null,
      body: input.body,
      status: input.status,
      createdAt: now,
      updatedAt: now,
      viewCount: Number(input.viewCount || 0)
    }
  }

  function toPublishedAnnouncementEntity(item: CloudAnnouncement): CloudAnnouncement {
    return {
      ...item,
      status: 'published'
    }
  }

  function toAnnouncementCard(item: DraftAnnouncement | CloudAnnouncement, showYear: boolean): ShowcaseAnnouncementCard {
    const normalizedBody = item.body.trim()
    const bodyPreview = normalizedBody
      .replace(/\n/g, ' ')
      .trim()

    return {
      id: item.id,
      coverUrl: item.coverUrl,
      coverImageVariants: item.coverImageVariants ?? null,
      cardCoverUrl: selectAnnouncementCoverUrl(item, 'announcementCard'),
      feedCoverUrl: selectAnnouncementCoverUrl(item, 'announcementFeed'),
      bodyPreview: bodyPreview.length <= 120 ? bodyPreview : `${bodyPreview.slice(0, 120)}…`,
      bodyText: normalizedBody,
      timeText: showYear
        ? announcementPublishedTimeText(item.updatedAt || item.createdAt)
        : announcementDraftTimeText(item.updatedAt),
      viewCount: item.viewCount
    }
  }

  function getAdminDraftCardsForUi(): ShowcaseAnnouncementCard[] {
    return adminAnnouncementDraftItems.map(item => toAnnouncementCard(item, false))
  }

  function getAdminPublishedCardsForUi(): ShowcaseAnnouncementCard[] {
    return announcements.map(item => toAnnouncementCard(item, true))
  }

  function rebuildAnnouncementsList(items: CloudAnnouncement[], persist = true): void {
    const published = items
      .filter(item => item.status === 'published')
      .sort((left, right) => {
        return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
      })
      .map(toPublishedAnnouncementEntity)

    const drafts = items
      .filter(item => item.status === 'draft')
      .sort((left, right) => {
        return (right.updatedAt || right.createdAt || 0) - (left.updatedAt || left.createdAt || 0)
      })
      .map(item => ({
        id: item.id,
        revision: item.revision ?? null,
        coverUrl: item.coverUrl,
        coverImageVariants: item.coverImageVariants ?? null,
        body: item.body,
        status: 'draft' as const,
        createdAt: item.createdAt || nowMillis(),
        updatedAt: item.updatedAt || nowMillis(),
        viewCount: item.viewCount
      }))

    setAnnouncements(published)
    setAdminAnnouncementDraftItems(drafts)
    if (persist) persistPublishedAnnouncementsLocally(storeId, published)
  }

  function beginAnnouncementListRefresh(): number {
    const requests = announcementListRequestsRef.current
    context.setPublicAnnouncementsLoading(false)
    requests.publicMore = false
    requests.adminMore = false
    return ++requests.generation
  }

  function announcementListIsCurrent(generation: number): boolean {
    return announcementListRequestsRef.current.generation === generation
  }

  function publicAnnouncementCacheKey(): string {
    return showcaseReadKey(storeId, 'public', 'announcements')
  }

  function merchantAnnouncementCacheKey(): string {
    return showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'merchant-announcements')
  }

  function includePushedAnnouncement(items: CloudAnnouncement[]): CloudAnnouncement[] {
    const target = announcementPushFocusRef.current
    if (!target?.item || target.storeId !== storeId || items.some(item => item.id === target.id)) return items
    return sortedAnnouncementsForStorage([...items, target.item])
  }

  async function syncPublicAnnouncementsFromCloud(_markViewedAfterSync = false, background = false): Promise<void> {
    const generation = beginAnnouncementListRefresh()
    const cache = announcementReadCacheRef.current
    const version = cache.version()
    const key = publicAnnouncementCacheKey()
    const cached = cache.get(key)
    const current = () => announcementListIsCurrent(generation) && cache.version() === version
    const local = loadPublishedAnnouncementsLocally(storeId).map(toPublishedAnnouncementEntity)
    if (cached) setAnnouncements(includePushedAnnouncement(cached.rows.map(toPublishedAnnouncementEntity)))
    else if (local.length) setAnnouncements(previous => previous.length ? previous : local)
    if (!background) context.setPublicAnnouncementsLoading(!cached && !announcements.length && !local.length)
    setPublicAnnouncementsPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
      { nextOffset: 0, hasMore: false, isLoadingMore: true })
    setAnnouncementLoadError(null)
    try {
      const snapshot = await refreshScopedPagedRead(offset => repository.fetchAnnouncements({
        storeId, includeDrafts: false, limit: SHOWCASE_PAGE_SIZE.publicAnnouncements, offset, throwOnError: true
      }), SHOWCASE_PAGE_SIZE.publicAnnouncements, cached, item => item.id, current, cache, key, background)
      if (!snapshot || !current()) return
      const target = announcementPushFocusRef.current
      if (target?.storeId === storeId && target.item && !snapshot.rows.some(item => item.id === target.id)) {
        try {
          const latestTarget = await repository.fetchPublishedAnnouncementById(storeId, target.id)
          if (!current()) return
          if (announcementPushFocusRef.current === target) {
            if (latestTarget) target.item = latestTarget
            else {
              announcementPushFocusRef.current = null
              setFocusedAnnouncementId(null)
              setUnavailableAnnouncementId(target.id)
            }
          }
        } catch {
          // Keep the last validated target while its refresh is unavailable.
        }
      }
      cache.set(key, snapshot, version)
      announcementCloudLoadedStoreRef.current = storeId
      const published = includePushedAnnouncement(snapshot.rows.filter(item => item.status === 'published').map(toPublishedAnnouncementEntity))
      setAnnouncements(published)
      persistPublishedAnnouncementsLocally(storeId, published)
      if (!snapshot.hasMore) pruneAnnouncementMarksWhenCompletePageLoaded(storeId, published, 0, SHOWCASE_PAGE_SIZE.publicAnnouncements)
      setPublicAnnouncementsPagination(pagedReadPagination(snapshot))
    } catch {
      if (!current()) return
      setAnnouncementLoadError('Could not load announcements. Please try again.')
      setPublicAnnouncementsPagination(cached ? pagedReadPagination(cached) :
        { nextOffset: 0, hasMore: false, isLoadingMore: false })
    } finally {
      if (!background && current()) context.setPublicAnnouncementsLoading(false)
    }
  }

  async function syncMerchantAnnouncementsFromCloud(): Promise<void> {
    const generation = beginAnnouncementListRefresh()
    const cache = announcementReadCacheRef.current
    const version = cache.version()
    const key = merchantAnnouncementCacheKey()
    const cached = isAdminLoggedIn && merchantSession?.authUserId ? cache.get(key) : undefined
    const current = () => announcementListIsCurrent(generation) && cache.version() === version
    if (cached) rebuildAnnouncementsList(cached.rows, false)
    setAdminAnnouncementsPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
      { nextOffset: 0, hasMore: false, isLoadingMore: true })
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!current()) return
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      void flushAnnouncementImageCleanup(storeId, repository)
      const snapshot = await refreshPagedRead(offset => repository.fetchAnnouncements({
        storeId, includeDrafts: true, limit: SHOWCASE_PAGE_SIZE.adminAnnouncements, offset, throwOnError: true
      }), SHOWCASE_PAGE_SIZE.adminAnnouncements, cached, item => item.id, current)
      if (!snapshot || !current()) return
      cache.set(key, snapshot, version)
      rebuildAnnouncementsList(snapshot.rows)
      setAdminAnnouncementsPagination(pagedReadPagination(snapshot))
    } catch {
      if (!current()) return
      setAdminAnnouncementsPagination(cached ? pagedReadPagination(cached) :
        { nextOffset: 0, hasMore: false, isLoadingMore: false })
      showSnackbar('Failed to load announcements.')
    }
  }

  async function loadMorePublicAnnouncements(): Promise<void> {
    const requests = announcementListRequestsRef.current
    if (requests.publicMore || !publicAnnouncementsPagination.hasMore || publicAnnouncementsPagination.isLoadingMore) return
    const generation = requests.generation
    const cache = announcementReadCacheRef.current
    const version = cache.version()
    const key = publicAnnouncementCacheKey()
    const previous = cache.get(key)
    if (!previous) return
    const current = () => announcementListIsCurrent(generation) && cache.version() === version && cache.get(key) === previous
    requests.publicMore = true
    setPublicAnnouncementsPagination({ ...pagedReadPagination(previous), isLoadingMore: true })
    try {
      const latest = await repository.fetchAnnouncements({
        storeId, includeDrafts: false, limit: SHOWCASE_PAGE_SIZE.publicAnnouncements,
        offset: previous.nextOffset, throwOnError: true
      })
      if (!current()) return
      const snapshot = pagedReadAppend(previous, latest, SHOWCASE_PAGE_SIZE.publicAnnouncements, item => item.id)
      cache.set(key, snapshot, version)
      const published = includePushedAnnouncement(snapshot.rows.filter(item => item.status === 'published').map(toPublishedAnnouncementEntity))
      setAnnouncements(published)
      persistPublishedAnnouncementsLocally(storeId, published)
      setPublicAnnouncementsPagination(pagedReadPagination(snapshot))
    } catch {
      if (current()) {
        setPublicAnnouncementsPagination(pagedReadPagination(previous))
        showSnackbar('Failed to load more announcements.')
      }
    } finally {
      if (announcementListIsCurrent(generation)) requests.publicMore = false
    }
  }

  async function loadMoreAdminAnnouncements(): Promise<void> {
    const requests = announcementListRequestsRef.current
    if (requests.adminMore || !adminAnnouncementsPagination.hasMore || adminAnnouncementsPagination.isLoadingMore) return
    const generation = requests.generation
    const cache = announcementReadCacheRef.current
    const version = cache.version()
    const key = merchantAnnouncementCacheKey()
    const previous = cache.get(key)
    if (!previous) return
    const current = () => announcementListIsCurrent(generation) && cache.version() === version && cache.get(key) === previous
    requests.adminMore = true
    setAdminAnnouncementsPagination({ ...pagedReadPagination(previous), isLoadingMore: true })
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!current()) return
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const latest = await repository.fetchAnnouncements({
        storeId, includeDrafts: true, limit: SHOWCASE_PAGE_SIZE.adminAnnouncements,
        offset: previous.nextOffset, throwOnError: true
      })
      if (!current()) return
      const snapshot = pagedReadAppend(previous, latest, SHOWCASE_PAGE_SIZE.adminAnnouncements, item => item.id)
      cache.set(key, snapshot, version)
      rebuildAnnouncementsList(snapshot.rows)
      setAdminAnnouncementsPagination(pagedReadPagination(snapshot))
    } catch {
      if (current()) {
        setAdminAnnouncementsPagination(pagedReadPagination(previous))
        showSnackbar('Failed to load more announcements.')
      }
    } finally {
      if (announcementListIsCurrent(generation)) requests.adminMore = false
    }
  }

  async function refreshAnnouncements(background = false): Promise<void> {
    if (announcementRetryTargetRef.current) {
      await onAnnouncementPushArrived(announcementRetryTargetRef.current)
      return
    }
    await syncPublicAnnouncementsFromCloud(false, background)
  }

  async function markAnnouncementPageViewed(): Promise<boolean> {
    if (!clientId.trim()) return false
    notificationBadgeEpochRef.current.announcement++
    try {
      const badge = await repository.notificationReceipts({
        storeId, clientId, kind: 'announcement', mark: true
      })
      notificationBadgeEpochRef.current.announcement++
      markAnnouncementsViewedLocally(badge.keys)
      setAnnouncementsEntryDotVisible(badge.count > 0)
      return true
    } catch {
      return false
    }
  }

  async function refreshAnnouncementsEntryDotOnce(): Promise<void> {
    if (!clientId.trim()) return
    const epoch = notificationBadgeEpochRef.current.announcement
    try {
      const badge = await repository.notificationReceipts({
        storeId, clientId, kind: 'announcement'
      })
      if (epoch !== notificationBadgeEpochRef.current.announcement) return
      markAnnouncementsViewedLocally(badge.keys)
      setAnnouncementsEntryDotVisible(badge.count > 0)
    } catch {
      // Retain the previous badge while offline.
    }
  }

  function clearAdminAnnouncementComposerState(): void {
    resetAnnouncementEditorRef()
    clearAdminAnnouncementDraftLocalImages(storeId)
    clearAdminAnnouncementEditorDraftLocally(storeId)

    setAdminAnnouncementComposerExpanded(false)
    setAdminAnnouncementEditingId(null)
    setAdminAnnouncementCoverDraftUrl(null)
    setAdminAnnouncementBodyDraft('')
    setAdminAnnouncementSelectedIds([])
    setAdminAnnouncementPreviewId(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementCoverUploadError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementIsSubmitting(false)
    setAdminAnnouncementIsBlocking(false)
  }

  function hasUnsavedAdminAnnouncementDraft(): boolean {
    const currentBody = adminAnnouncementBodyDraft.trim()
    const currentCover = adminAnnouncementCoverDraftUrl
      ?.trim()
      || null

    const editingId = adminAnnouncementEditingId?.trim() || null

    if (!editingId) {
      return Boolean(currentBody || currentCover)
    }

    const original = adminAnnouncementDraftItems.find(item => {
      return item.id === editingId && item.status === 'draft'
    }) || null

    if (!original) {
      return Boolean(currentBody || currentCover)
    }

    const originalBody = original.body.trim()
    const originalCover = original.coverUrl
      ?.trim()
      || null

    return currentBody !== originalBody || currentCover !== originalCover
  }

  function discardAdminAnnouncementDraftAndBack(): void {
    clearAdminAnnouncementComposerState()
    setScreenBack('Admin')
    void refreshAdminHomeCloudState(false)
  }

  function discardAdminAnnouncementDraftAndGoHome(): void {
    clearAdminAnnouncementComposerState()
    setPreviousScreen(screen)
    setScreen('Home')
  }

  function onAdminAnnouncementBodyDraftChange(value: string): void {
    announcementEditorRef.current.body = value
    setAdminAnnouncementBodyDraft(value)
    setAdminAnnouncementError(null)

    const draft = toAnnouncementEntity({
      id: adminAnnouncementEditingId,
      coverUrl: adminAnnouncementCoverDraftUrl,
      coverImageVariants: announcementEditorRef.current.variants,
      body: value,
      status: 'draft',
      viewCount: 0
    })

    persistAnnouncementEditorDraft(storeId, draft)
  }

  function onAdminAnnouncementClearCover(): void {
    Object.assign(announcementEditorRef.current, {
      generation: announcementEditorRef.current.generation + 1, cover: null, variants: null
    })
    const url = adminAnnouncementCoverDraftUrl

    setAdminAnnouncementCoverDraftUrl(null)
    setAdminAnnouncementCoverUploadError(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementSuccess(null)

    if (url && isAppOwnedLocalFileUri(storeId, url)) {
      deleteAppOwnedLocalFileUri(storeId, url)
    }

    const draft = toAnnouncementEntity({
      id: adminAnnouncementEditingId,
      coverUrl: null,
      body: adminAnnouncementBodyDraft,
      status: 'draft',
      viewCount: 0
    })

    persistAnnouncementEditorDraft(storeId, draft)
  }

  function onAdminAnnouncementClearSelection(): void {
    setAdminAnnouncementSelectedIds([])
  }

  async function onAdminAnnouncementCoverPicked(value: File | Blob | string): Promise<void> {
    const editor = announcementEditorRef.current
    const generation = ++editor.generation
    let nextCoverUrl: string | null = null

    try {
      nextCoverUrl = await resolveAnnouncementCoverDraftUrl(value)
    } catch (error) {
      if (generation !== editor.generation) return
      const message = error instanceof Error && error.message
        ? error.message
        : 'Cover image compression failed.'

      setAdminAnnouncementCoverUploadError(message)
      setAdminAnnouncementError(null)
      setAdminAnnouncementSuccess(null)
      showSnackbar(message)
      return
    }

    if (generation !== editor.generation) {
      if (nextCoverUrl && isAppOwnedLocalFileUri(storeId, nextCoverUrl)) deleteAppOwnedLocalFileUri(storeId, nextCoverUrl)
      return
    }

    if (!nextCoverUrl) {
      setAdminAnnouncementCoverUploadError('Cover image compression failed.')
      setAdminAnnouncementError(null)
      setAdminAnnouncementSuccess(null)
      showSnackbar('Cover image compression failed.')
      return
    }

    const previousCoverUrl = editor.cover
    if (previousCoverUrl && previousCoverUrl !== nextCoverUrl && isAppOwnedLocalFileUri(storeId, previousCoverUrl)) {
      deleteAppOwnedLocalFileUri(storeId, previousCoverUrl)
    }

    if (isLocalImageUri(nextCoverUrl)) {
      rememberLocalTempImage(storeId, 'admin-announcement', nextCoverUrl)
    }

    editor.cover = nextCoverUrl
    editor.variants = null
    setAdminAnnouncementCoverDraftUrl(nextCoverUrl)
    setAdminAnnouncementCoverUploadError(null)
    setAdminAnnouncementError(null)
    setAdminAnnouncementSuccess(null)
    setAdminAnnouncementComposerExpanded(true)

    const draft = toAnnouncementEntity({
      id: editor.id,
      coverUrl: nextCoverUrl,
      body: editor.body,
      status: 'draft',
      viewCount: 0
    })

    persistAnnouncementEditorDraft(storeId, draft)
  }

  function onAdminAnnouncementDeleteSelected(): Promise<void> {
    return deleteSelectedAnnouncements()
  }

  function onAdminAnnouncementDismissPreview(): void {
    setAdminAnnouncementPreviewId(null)
  }

  function onAdminAnnouncementOpenItem(id: string): void {
    editAnnouncement(id)
  }

  function onAdminAnnouncementPreviewItem(id: string): void {
    const clean = id.trim()
    if (!clean) return

    const exists = adminAnnouncementDraftItems.some(item => {
      return item.id === clean && item.status === 'draft'
    })

    if (!exists) return

    setAdminAnnouncementPreviewId(clean)
  }

  function onAdminAnnouncementPushNow(): Promise<void> {
    return saveAnnouncement('published')
  }

  function onAdminAnnouncementSaveDraft(): Promise<void> {
    return saveAnnouncement('draft')
  }

  function onAdminAnnouncementStartNew(): void {
    startNewAnnouncement()
  }

  function onAdminAnnouncementToggleSelect(id: string): void {
    toggleAnnouncementSelection(id)
  }

  function onAnnouncementExpanded(id: string): void {
    void openAnnouncement(id)
  }

  function onAnnouncementImageOpened(id: string): void {
    const clean = id.trim()
    if (!clean) return

    const exists = announcements.some(item => {
      return item.id === clean && item.status !== 'draft'
    })

    if (!exists) return

    void trackAnnouncementClickOnce(clean)
  }

  async function syncAnnouncementsAfterPush(): Promise<void> {
    await syncPublicAnnouncementsFromCloud(false)
  }

  async function ensureAnnouncementVisible(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    const exists = announcements.some(item => item.id === id)
    if (!exists) {
      await refreshAnnouncements()
    }

    setFocusedAnnouncementId(id)
  }

  async function ensureAnnouncementViewed(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    await trackAnnouncementClickOnce(id)
  }

  async function ensureAnnouncementOpened(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    announcementsBackTargetRef.current = ShowcaseScreens.Home

    await syncPublicAnnouncementsFromCloud(false)

    setFocusedAnnouncementId(id)
    setPreviousScreen(ShowcaseScreens.Home)
    setScreen(ShowcaseScreens.Announcements)
    await trackAnnouncementClickOnce(id)
  }

  async function ensureAnnouncementPushRoute(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    await onAnnouncementPushArrived(id)
  }

  async function ensureAnnouncementPublished(idInput: string): Promise<void> {
    const id = idInput.trim()
    if (!id) return

    const item = announcements.find(announcement => announcement.id === id)
    if (!item) return

    await repository.dispatchAnnouncementPush({
      storeId,
      announcementId: item.id,
      bodyPreview: item.body.slice(0, 120)
    })

    setPushTargetAnnouncementId(item.id)
  }

  async function ensureAnnouncementDraftSaved(): Promise<void> {
    await saveAnnouncement('draft')
  }

  async function ensureAnnouncementPublishedNow(): Promise<void> {
    await saveAnnouncement('published')
  }

  async function ensureAnnouncementSelectionDeleted(): Promise<void> {
    await deleteSelectedAnnouncements()
  }

  async function ensureAnnouncementListFresh(): Promise<void> {
    await refreshAnnouncements()
  }

  async function ensureAnnouncementEntryDotFresh(): Promise<void> {
    await refreshAnnouncementsEntryDotOnce()
  }

  async function ensureAnnouncementClickTracked(id: string): Promise<void> {
    await trackAnnouncementClickOnce(id)
  }

  function clearFocusedAnnouncement(): void {
    setFocusedAnnouncementId(null)
  }

  async function ensureAnnouncementImageOpened(id: string): Promise<void> {
    onAnnouncementImageOpened(id)
    await ensureAnnouncementClickTracked(id)
  }

  async function ensureAnnouncementExpanded(id: string): Promise<void> {
    onAnnouncementExpanded(id)
  }

  async function ensureAnnouncementRouteConsumed(): Promise<void> {
    clearFocusedAnnouncement()
  }

  async function ensureAnnouncementDraftDiscardedToAdmin(): Promise<void> {
    discardAdminAnnouncementDraftAndBack()
  }

  async function ensureAnnouncementDraftDiscardedToHome(): Promise<void> {
    discardAdminAnnouncementDraftAndGoHome()
  }

  async function ensureAnnouncementComposerCleared(): Promise<void> {
    clearAdminAnnouncementComposerState()
  }

  async function ensureAnnouncementCoverCleared(): Promise<void> {
    onAdminAnnouncementClearCover()
  }

  async function ensureAnnouncementCoverPicked(value: File | Blob | string): Promise<void> {
    await onAdminAnnouncementCoverPicked(value)
  }

  async function ensureAnnouncementBodyChanged(value: string): Promise<void> {
    onAdminAnnouncementBodyDraftChange(value)
  }

  async function ensureAnnouncementSelectionCleared(): Promise<void> {
    onAdminAnnouncementClearSelection()
  }

  async function ensureAnnouncementPreviewDismissed(): Promise<void> {
    onAdminAnnouncementDismissPreview()
  }

  async function ensureAnnouncementItemOpened(id: string): Promise<void> {
    onAdminAnnouncementOpenItem(id)
  }

  async function ensureAnnouncementItemPreviewed(id: string): Promise<void> {
    onAdminAnnouncementPreviewItem(id)
  }

  async function ensureAnnouncementItemToggled(id: string): Promise<void> {
    onAdminAnnouncementToggleSelect(id)
  }

  function getAnnouncementUnreadCount(): number {
    return announcements.filter(item => !hasAnnouncementBeenViewedLocally(item.id)).length
  }

  async function ensureAnnouncementUnreadStateFresh(): Promise<void> {
    await refreshAnnouncementsEntryDotOnce()
  }

  async function ensureAnnouncementAllViewed(): Promise<void> {
    markAnnouncementsViewedLocally(announcements.map(item => item.id))
  }

  async function ensureAnnouncementCacheRebuilt(): Promise<void> {
    rebuildAnnouncementsList(announcements)
  }

  async function ensureAnnouncementCloudSynced(): Promise<void> {
    await refreshAnnouncements()
  }

  async function ensureAnnouncementDraftRestored(): Promise<void> {
    startNewAnnouncement()
  }

  async function ensureAnnouncementDraftPersisted(): Promise<void> {
    const draft = toAnnouncementEntity({
      id: adminAnnouncementEditingId,
      coverUrl: adminAnnouncementCoverDraftUrl,
      body: adminAnnouncementBodyDraft,
      status: 'draft',
      viewCount: 0
    })

    persistAnnouncementEditorDraft(storeId, draft)
  }

  async function ensureAnnouncementDraftCleared(): Promise<void> {
    clearAdminAnnouncementEditorDraftLocally(storeId)
    clearAdminAnnouncementDraftLocalImages(storeId)
  }

  async function ensureAnnouncementLocalCacheWritten(): Promise<void> {
    persistPublishedAnnouncementsLocally(storeId, announcements)
  }

  async function ensureAnnouncementLocalCacheRead(): Promise<CloudAnnouncement[]> {
    const all = readJson<Array<{ storeId: string; items: CloudAnnouncement[] }>>(SHOWCASE_PUBLISHED_ANNOUNCEMENTS_KEY, [])
    return all.find(item => item.storeId === storeId)?.items || []
  }

  async function ensureAnnouncementLocalCacheLoaded(): Promise<void> {
    const local = await ensureAnnouncementLocalCacheRead()
    if (local.length) {
      setAnnouncements(local)
    }
  }

  async function ensureAnnouncementLocalViewedLoaded(): Promise<string[]> {
    return loadViewedAnnouncementIdsLocally(storeId)
  }

  async function ensureAnnouncementLocalCountedLoaded(): Promise<string[]> {
    return loadCountedAnnouncementClickIdsLocally(storeId)
  }

  async function ensureAnnouncementLocalViewedSaved(ids: string[]): Promise<void> {
    saveViewedAnnouncementIdsLocally(storeId, ids)
  }

  async function ensureAnnouncementLocalCountedSaved(ids: string[]): Promise<void> {
    saveCountedAnnouncementClickIdsLocally(storeId, ids)
  }

  async function ensureAnnouncementLocalViewedCleared(): Promise<void> {
    saveViewedAnnouncementIdsLocally(storeId, [])
  }

  async function ensureAnnouncementLocalCountedCleared(): Promise<void> {
    saveCountedAnnouncementClickIdsLocally(storeId, [])
  }

  async function ensureAnnouncementDraftImagesCleared(): Promise<void> {
    clearAdminAnnouncementDraftLocalImages(storeId)
  }

  async function ensureAnnouncementDraftComposerExpanded(): Promise<void> {
    setAdminAnnouncementComposerExpanded(true)
  }

  async function ensureAnnouncementDraftComposerCollapsed(): Promise<void> {
    setAdminAnnouncementComposerExpanded(false)
  }

  async function ensureAnnouncementPreviewVisible(id: string): Promise<void> {
    setAdminAnnouncementPreviewId(id)
  }

  async function ensureAnnouncementPreviewHidden(): Promise<void> {
    setAdminAnnouncementPreviewId(null)
  }

  async function ensureAnnouncementPushTargetCleared(): Promise<void> {
    setPushTargetAnnouncementId(null)
  }

  async function ensureAnnouncementPushTargetSet(id: string): Promise<void> {
    setPushTargetAnnouncementId(id)
  }

  async function ensureAnnouncementComposerErrorDismissed(): Promise<void> {
    setAdminAnnouncementError(null)
  }

  async function ensureAnnouncementComposerSuccessDismissed(): Promise<void> {
    setAdminAnnouncementSuccess(null)
  }

  async function ensureAnnouncementComposerBlocking(value: boolean): Promise<void> {
    setAdminAnnouncementIsBlocking(value)
  }

  async function ensureAnnouncementComposerSubmitting(value: boolean): Promise<void> {
    setAdminAnnouncementIsSubmitting(value)
  }

  async function ensureAnnouncementComposerExpanded(value: boolean): Promise<void> {
    setAdminAnnouncementComposerExpanded(value)
  }

  async function ensureAnnouncementFocused(id: string | null): Promise<void> {
    setFocusedAnnouncementId(id)
  }

  async function ensureAnnouncementSelection(ids: string[]): Promise<void> {
    setAdminAnnouncementSelectedIds(ids.map(id => id.trim()).filter(Boolean))
  }

  async function ensureAnnouncementDraftBody(value: string): Promise<void> {
    setAdminAnnouncementBodyDraft(value)
  }

  async function ensureAnnouncementDraftCover(value: string | null): Promise<void> {
    setAdminAnnouncementCoverDraftUrl(value)
  }

  async function ensureAnnouncementDraftEditingId(value: string | null): Promise<void> {
    setAdminAnnouncementEditingId(value)
  }

  async function ensureAnnouncementDraftItems(items: DraftAnnouncement[]): Promise<void> {
    setAdminAnnouncementDraftItems(items)
  }

  async function ensureAnnouncementPublishedItems(items: CloudAnnouncement[]): Promise<void> {
    setAnnouncements(items)
  }

  async function ensureAnnouncementResetAllLocalState(): Promise<void> {
    clearAdminAnnouncementComposerState()
    setAdminAnnouncementDraftItems([])
    setAdminAnnouncementSelectedIds([])
    setAdminAnnouncementPreviewId(null)
    setFocusedAnnouncementId(null)
  }

  async function ensureAnnouncementPostPublishRefresh(): Promise<void> {
    await refreshAnnouncements()
    await refreshAnnouncementsEntryDotOnce()
  }

  async function ensureAnnouncementPostDeleteRefresh(): Promise<void> {
    await refreshAnnouncements()
  }

  async function ensureAnnouncementPostDraftRefresh(): Promise<void> {
    await syncMerchantAnnouncementsFromCloud()
  }

  async function ensureAnnouncementPostViewedRefresh(): Promise<void> {
    await refreshAnnouncementsEntryDotOnce()
  }

  async function ensureAnnouncementPostPushRefresh(): Promise<void> {
    await refreshAnnouncementsEntryDotOnce()
  }

  async function ensureAnnouncementPostRouteRefresh(id: string): Promise<void> {
    await ensureAnnouncementPushRoute(id)
  }

  async function ensureAnnouncementPostImageOpenRefresh(id: string): Promise<void> {
    await ensureAnnouncementImageOpened(id)
  }

  async function ensureAnnouncementPostExpandedRefresh(id: string): Promise<void> {
    await ensureAnnouncementExpanded(id)
  }

  async function ensureAnnouncementPostComposerDismiss(): Promise<void> {
    clearAdminAnnouncementComposerState()
  }

  async function ensureAnnouncementPostSelectionClear(): Promise<void> {
    onAdminAnnouncementClearSelection()
  }

  async function ensureAnnouncementPostPreviewDismiss(): Promise<void> {
    onAdminAnnouncementDismissPreview()
  }

  async function ensureAnnouncementPostDraftDiscardBack(): Promise<void> {
    discardAdminAnnouncementDraftAndBack()
  }

  async function ensureAnnouncementPostDraftDiscardHome(): Promise<void> {
    discardAdminAnnouncementDraftAndGoHome()
  }

  async function ensureAnnouncementPostComposerClear(): Promise<void> {
    clearAdminAnnouncementComposerState()
  }

  async function ensureAnnouncementPostLocalCacheWrite(): Promise<void> {
    await ensureAnnouncementLocalCacheWritten()
  }

  async function ensureAnnouncementPostLocalCacheLoad(): Promise<void> {
    await ensureAnnouncementLocalCacheLoaded()
  }

  async function ensureAnnouncementPostAllViewed(): Promise<void> {
    await ensureAnnouncementAllViewed()
  }

  async function ensureAnnouncementPostUnreadFresh(): Promise<void> {
    await ensureAnnouncementUnreadStateFresh()
  }

  async function ensureAnnouncementPostDraftRestore(): Promise<void> {
    await ensureAnnouncementDraftRestored()
  }

  async function ensureAnnouncementPostDraftPersist(): Promise<void> {
    await ensureAnnouncementDraftPersisted()
  }

  async function ensureAnnouncementPostDraftClear(): Promise<void> {
    await ensureAnnouncementDraftCleared()
  }

  async function ensureAnnouncementPostPushTargetClear(): Promise<void> {
    await ensureAnnouncementPushTargetCleared()
  }

  async function ensureAnnouncementPostPushTargetSet(id: string): Promise<void> {
    await ensureAnnouncementPushTargetSet(id)
  }

  async function ensureAnnouncementPostErrorDismiss(): Promise<void> {
    await ensureAnnouncementComposerErrorDismissed()
  }

  async function ensureAnnouncementPostSuccessDismiss(): Promise<void> {
    await ensureAnnouncementComposerSuccessDismissed()
  }

  async function ensureAnnouncementPostBlocking(value: boolean): Promise<void> {
    await ensureAnnouncementComposerBlocking(value)
  }

  async function ensureAnnouncementPostSubmitting(value: boolean): Promise<void> {
    await ensureAnnouncementComposerSubmitting(value)
  }

  async function ensureAnnouncementPostComposerExpanded(value: boolean): Promise<void> {
    await ensureAnnouncementComposerExpanded(value)
  }

  async function ensureAnnouncementPostFocused(id: string | null): Promise<void> {
    await ensureAnnouncementFocused(id)
  }

  async function ensureAnnouncementPostSelection(ids: string[]): Promise<void> {
    await ensureAnnouncementSelection(ids)
  }

  async function ensureAnnouncementPostDraftBody(value: string): Promise<void> {
    await ensureAnnouncementDraftBody(value)
  }

  async function ensureAnnouncementPostDraftCover(value: string | null): Promise<void> {
    await ensureAnnouncementDraftCover(value)
  }

  async function ensureAnnouncementPostDraftEditingId(value: string | null): Promise<void> {
    await ensureAnnouncementDraftEditingId(value)
  }

  async function ensureAnnouncementPostDraftItems(items: DraftAnnouncement[]): Promise<void> {
    await ensureAnnouncementDraftItems(items)
  }

  async function ensureAnnouncementPostPublishedItems(items: CloudAnnouncement[]): Promise<void> {
    await ensureAnnouncementPublishedItems(items)
  }

  async function ensureAnnouncementPostResetAllLocalState(): Promise<void> {
    await ensureAnnouncementResetAllLocalState()
  }

  async function ensureAnnouncementNoop(): Promise<void> {
    return
  }

  function buildShowcaseAnnouncementUiActions(input: ShowcaseAnnouncementUiActionsInput) {
    const {
      bottomNavigationActions,
      handleShowcaseBack,
    } = input

    const { closeToHome, setAdminAnnouncementPendingExitTarget } = context

    const announcementsActions: ShowcaseAnnouncementsActions = {
      ...bottomNavigationActions,

      onBackToHome: closeToHome,

      onBack: handleShowcaseBack,

      onRefresh: () => refreshAnnouncements(),

      onLoadMore: () => {
        void loadMorePublicAnnouncements()
      },

      onOpenAnnouncement: id => {
        onAnnouncementExpanded(id)
      },

      onTrackAnnouncementView: id => {
        void ensureAnnouncementViewed(id)
      },

      onOpenAnnouncementImage: id => {
        onAnnouncementImageOpened(id)
      },

      onConsumeFocusedAnnouncement: clearFocusedAnnouncement
    }

    const announcementEditActions: ShowcaseAnnouncementEditActions = {
      onBackToHome: () => requestAdminAnnouncementExit('home'),

      onBack: handleShowcaseBack,

      onConfirmExit: confirmAdminAnnouncementExit,

      onDismissExitConfirm: () => setAdminAnnouncementPendingExitTarget(null),

      onStartNew: onAdminAnnouncementStartNew,

      onPickCover: value => {
        void onAdminAnnouncementCoverPicked(value)
      },

      onRemoveCover: onAdminAnnouncementClearCover,

      onOpenCoverPreview: () => undefined,

      onBodyChange: onAdminAnnouncementBodyDraftChange,

      onSaveDraft: onAdminAnnouncementSaveDraft,

      onPushNow: onAdminAnnouncementPushNow,

      onOpenItem: onAdminAnnouncementOpenItem,

      onPreviewItem: onAdminAnnouncementPreviewItem,

      onDismissPreview: onAdminAnnouncementDismissPreview,

      onToggleSelect: onAdminAnnouncementToggleSelect,

      onClearSelection: onAdminAnnouncementClearSelection,

      onDeleteSelected: onAdminAnnouncementDeleteSelected,

      onDeleteDraft: id => deleteSelectedAnnouncements([id]),

      onLoadMore: () => {
        void loadMoreAdminAnnouncements()
      }
    }

    return { announcementsActions, announcementEditActions }
  }

  return {
    markAnnouncementPageViewed,
    buildShowcaseAnnouncementUiActions,
    backFromAnnouncements,
    startAnnouncementsEntryPolling,
    stopAnnouncementsEntryPolling,
    onAnnouncementPushArrived,
    requestAdminAnnouncementExit,
    confirmAdminAnnouncementExit,
    openAdminAnnouncementPublisher,
    openAnnouncementsFromBottomBar,
    computeAnnouncementsEntryDot,
    shouldShowAnnouncementsEntryDot,
    shouldShowBookingsEntryDot,
    trackAnnouncementClickOnce,
    openAnnouncement,
    announcementDraftTimeText,
    announcementPublishedTimeText,
    toAnnouncementEntity,
    toPublishedAnnouncementEntity,
    getAdminDraftCardsForUi,
    getAdminPublishedCardsForUi,
    rebuildAnnouncementsList,
    syncPublicAnnouncementsFromCloud,
    syncMerchantAnnouncementsFromCloud,
    loadMorePublicAnnouncements,
    loadMoreAdminAnnouncements,
    refreshAnnouncements,
    refreshAnnouncementsEntryDotOnce,
    clearAdminAnnouncementComposerState,
    hasUnsavedAdminAnnouncementDraft,
    discardAdminAnnouncementDraftAndBack,
    discardAdminAnnouncementDraftAndGoHome,
    onAdminAnnouncementBodyDraftChange,
    onAdminAnnouncementClearCover,
    onAdminAnnouncementClearSelection,
    onAdminAnnouncementCoverPicked,
    onAdminAnnouncementDeleteSelected,
    onAdminAnnouncementDismissPreview,
    onAdminAnnouncementOpenItem,
    onAdminAnnouncementPreviewItem,
    onAdminAnnouncementPushNow,
    onAdminAnnouncementSaveDraft,
    onAdminAnnouncementStartNew,
    onAdminAnnouncementToggleSelect,
    onAnnouncementExpanded,
    onAnnouncementImageOpened,
    syncAnnouncementsAfterPush,
    ensureAnnouncementVisible,
    ensureAnnouncementViewed,
    ensureAnnouncementOpened,
    ensureAnnouncementPushRoute,
    ensureAnnouncementPublished,
    ensureAnnouncementDraftSaved,
    ensureAnnouncementPublishedNow,
    ensureAnnouncementSelectionDeleted,
    ensureAnnouncementListFresh,
    ensureAnnouncementEntryDotFresh,
    ensureAnnouncementClickTracked,
    clearFocusedAnnouncement,
    ensureAnnouncementImageOpened,
    ensureAnnouncementExpanded,
    ensureAnnouncementRouteConsumed,
    ensureAnnouncementDraftDiscardedToAdmin,
    ensureAnnouncementDraftDiscardedToHome,
    ensureAnnouncementComposerCleared,
    ensureAnnouncementCoverCleared,
    ensureAnnouncementCoverPicked,
    ensureAnnouncementBodyChanged,
    ensureAnnouncementSelectionCleared,
    ensureAnnouncementPreviewDismissed,
    ensureAnnouncementItemOpened,
    ensureAnnouncementItemPreviewed,
    ensureAnnouncementItemToggled,
    getAnnouncementUnreadCount,
    ensureAnnouncementUnreadStateFresh,
    ensureAnnouncementAllViewed,
    ensureAnnouncementCacheRebuilt,
    ensureAnnouncementCloudSynced,
    ensureAnnouncementDraftRestored,
    ensureAnnouncementDraftPersisted,
    ensureAnnouncementDraftCleared,
    ensureAnnouncementLocalCacheWritten,
    ensureAnnouncementLocalCacheRead,
    ensureAnnouncementLocalCacheLoaded,
    ensureAnnouncementLocalViewedLoaded,
    ensureAnnouncementLocalCountedLoaded,
    ensureAnnouncementLocalViewedSaved,
    ensureAnnouncementLocalCountedSaved,
    ensureAnnouncementLocalViewedCleared,
    ensureAnnouncementLocalCountedCleared,
    ensureAnnouncementDraftImagesCleared,
    ensureAnnouncementDraftComposerExpanded,
    ensureAnnouncementDraftComposerCollapsed,
    ensureAnnouncementPreviewVisible,
    ensureAnnouncementPreviewHidden,
    ensureAnnouncementPushTargetCleared,
    ensureAnnouncementPushTargetSet,
    ensureAnnouncementComposerErrorDismissed,
    ensureAnnouncementComposerSuccessDismissed,
    ensureAnnouncementComposerBlocking,
    ensureAnnouncementComposerSubmitting,
    ensureAnnouncementComposerExpanded,
    ensureAnnouncementFocused,
    ensureAnnouncementSelection,
    ensureAnnouncementDraftBody,
    ensureAnnouncementDraftCover,
    ensureAnnouncementDraftEditingId,
    ensureAnnouncementDraftItems,
    ensureAnnouncementPublishedItems,
    ensureAnnouncementResetAllLocalState,
    ensureAnnouncementPostPublishRefresh,
    ensureAnnouncementPostDeleteRefresh,
    ensureAnnouncementPostDraftRefresh,
    ensureAnnouncementPostViewedRefresh,
    ensureAnnouncementPostPushRefresh,
    ensureAnnouncementPostRouteRefresh,
    ensureAnnouncementPostImageOpenRefresh,
    ensureAnnouncementPostExpandedRefresh,
    ensureAnnouncementPostComposerDismiss,
    ensureAnnouncementPostSelectionClear,
    ensureAnnouncementPostPreviewDismiss,
    ensureAnnouncementPostDraftDiscardBack,
    ensureAnnouncementPostDraftDiscardHome,
    ensureAnnouncementPostComposerClear,
    ensureAnnouncementPostLocalCacheWrite,
    ensureAnnouncementPostLocalCacheLoad,
    ensureAnnouncementPostAllViewed,
    ensureAnnouncementPostUnreadFresh,
    ensureAnnouncementPostDraftRestore,
    ensureAnnouncementPostDraftPersist,
    ensureAnnouncementPostDraftClear,
    ensureAnnouncementPostPushTargetClear,
    ensureAnnouncementPostPushTargetSet,
    ensureAnnouncementPostErrorDismiss,
    ensureAnnouncementPostSuccessDismiss,
    ensureAnnouncementPostBlocking,
    ensureAnnouncementPostSubmitting,
    ensureAnnouncementPostComposerExpanded,
    ensureAnnouncementPostFocused,
    ensureAnnouncementPostSelection,
    ensureAnnouncementPostDraftBody,
    ensureAnnouncementPostDraftCover,
    ensureAnnouncementPostDraftEditingId,
    ensureAnnouncementPostDraftItems,
    ensureAnnouncementPostPublishedItems,
    ensureAnnouncementPostResetAllLocalState,
    ensureAnnouncementNoop
  }
}
