'use client'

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
import type { ShowcaseUiState } from '../showcaseUiState'

export function useShowcaseAnnouncementState(storeId: string, defaultUiState: ShowcaseUiState) {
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

  const announcementClickCountInFlightRef = useRef<Set<string>>(new Set())

  const announcementCards = useMemo<ShowcaseAnnouncementCard[]>(() => {
    return announcements.map(cloudAnnouncementToCard)
  }, [announcements])

  return {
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
    publicAnnouncementsPagination,
    setPublicAnnouncementsPagination,
    adminAnnouncementsPagination,
    setAdminAnnouncementsPagination,
    announcementClickCountInFlightRef,
    announcementCards
  }
}