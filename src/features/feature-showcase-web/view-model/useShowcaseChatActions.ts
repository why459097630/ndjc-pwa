'use client'

import { ShowcaseReadCache, showcaseReadKey } from './showcaseReadCache'
import { pagedReadAppend, pagedReadPagination, refreshPagedHead, refreshPagedRead, type ShowcasePagedRead } from './showcasePagedRead'
import { prepareShowcaseImageVariants, rememberImageDraftSource, imageDraftSource } from './showcaseImageProcessing'

import { setMerchantSessionFromAuthSession as setStoreMerchantSessionFromAuthSession, bindMerchantSessionToRepository } from '../auth/showcaseStoreSession'
import { SHOWCASE_PAGE_SIZE } from '../showcaseCloudConfig'
import { buildMerchantThreadsWithLocalMeta as buildMerchantThreadsWithLocalMetaInDomain, cloudThreadSummaryToLegacyChatThread, mergeMerchantThreadSummariesByConversationId, removeMerchantThread, buildMerchantThreadDeleteResetPlan, buildMerchantThreadPinOperationResult, buildMerchantThreadAliasOperationResult, buildMerchantThreadsFromCloudSummaries } from '../chat/showcaseChatListDomain'
import { ShowcaseScreens } from '../ui-wiring/showcaseUiState'
import { isBrowser, postChatVisibilityToServiceWorker, ndjcTrace, createId, type UploadedShowcaseImage, deleteAppOwnedLocalFileUri } from './showcaseViewModelUtils'
import { mergeChatMessagesForConversation as mergeChatMessagesForConversationInDomain } from '../chat/showcaseChatMessageDomain'
import { mergeChatHistoryPage, CHAT_LATEST_WINDOW_MAX_MESSAGES, getChatMessageWindowBounds, buildLocalChatMessageWindow, buildChatMessageMediaItems, mergeChatMediaItems, buildAroundChatMessageWindow, buildChatMediaItemsForUi, buildChatMediaItemsFromEntity } from '../chat/showcaseChatMessageDomain'
import { extractPlainTextFromChatText, normalizeChatSendErrorMessage, buildChatDraftImageUploadPlan, buildChatMessageSendPlan, buildChatSendOperationResult, buildChatDraftClearPlan, openFind as openFindInDomain, buildPendingProductShareSendPlan, buildPendingAppointmentShareSendPlan, onFindQueryChange as onFindQueryChangeInDomain, jumpToMessage as jumpToMessageInDomain } from '../chat/showcaseChatDomain'
import { type DemoDish, type ShowcaseImageVariants } from '../showcaseModels'
import { markConversationVisible as markRuntimeConversationVisible, setActiveConversationId as setRuntimeActiveConversationId, setChatVisible as setRuntimeChatVisible } from '../chat/showcaseRuntimeState'
import { DEFAULT_CUSTOMER_NAME, extractClientIdFromConversationId, type ChatMessageWindowRuntimeState, type ChatMediaItem, type ChatMode } from '../chat/showcaseChatModels'
import { type CloudAppointmentRequest, type MerchantAuthSession, type ShowcaseCloudRepository, type ChatThreadSummary, type ChatConversation } from '../showcaseCloudRepository'
import { appointmentToCard, buildPendingAppointmentFromCard } from '../booking/showcaseBookingDomain'
import type { useShowcaseChatState } from './useShowcaseChatState'
import { mergeChatSearchResults } from '../chat/showcaseChatSearchDomain'
import { type ChatMessageEntity } from '../chat/showcaseChatRepository'
import { type ShowcaseBottomNavigationActions } from '../showcaseUiContract'

import { cancelQuote as cancelQuoteInDomain, closeFind as closeFindInDomain, deleteSelectedMessagesFromState, enterSelection as enterSelectionInDomain, exitSelection as exitSelectionInDomain, findNext as findNextInDomain, findPrev as findPrevInDomain, quoteMessage as quoteMessageInDomain, toggleSelection as toggleSelectionInDomain } from '../chat/showcaseChatDomain'
import type { Dispatch, SetStateAction } from 'react'
import type { ChatMessage } from '../showcaseCloudRepository'
import type { ShowcaseChatUiStateDomain, ChatSearchResult } from '../chat/showcaseChatModels'
import type { ShowcaseChatRepository } from '../chat/showcaseChatRepository'
import type { ShowcaseAppointmentCard, ShowcaseChatProductShare, ShowcaseChatAppointmentShare, ShowcaseScreenName } from '../showcaseUiContract'
import { readChatDraft, writeChatDraft, type ShowcasePaginationRuntimeState, type ShowcaseImageVariantName, validateShowcaseImageUploadFile, blobToDataImageUrl, rememberLocalTempImage, deletePendingChatCameraFile, createRemoteOnlyImageVariants, buildImageVariantSpecs, normalizeImageContentType } from './showcaseViewModelUtils'
import { applyChatDraftImagePicked, applyChatDraftImagesPicked, parseNdjcProductSharePayload } from '../chat/showcaseChatDomain'

import type {
  ShowcaseChatActions,
  ShowcaseChatMediaActions,
  ShowcaseMerchantChatListActions
} from '../showcaseUiContract'

export type ShowcaseThreadPagedRead = ShowcasePagedRead<ChatThreadSummary> & { displayRows: ChatThreadSummary[] }

type ShowcaseChatActionObjectsContext = Pick<ReturnType<typeof useShowcaseChatState>,
  'chatPollingTimerRef' | 'chatEntryPollingTimerRef' | 'merchantChatListPollingTimerRef' | 'merchantChatListPollingIntervalMsRef' | 'merchantChatListDbObserveAbortRef' | 'chatDbObserveAbortRef' | 'setChatPollingEnabled' | 'setChatEntryPollingEnabled' | 'chatContextSnapshotRef' | 'chatSyncScopeRef' | 'chatReadScopeRef' | 'chatFocusedMessageId' | 'setChatFindQuery' | 'setChatScrollToMessageId' | 'setChatScrollToMessageSignal' | 'setChatFlashMessageId' | 'setChatFlashSignal' | 'beginChatRestoreTask' | 'isCurrentChatRestoreTask' | 'isStillActiveChatTarget'
> & {
  chatListReadCacheRef: { current: ShowcaseReadCache<ShowcaseThreadPagedRead> }
  chatMediaReadCacheRef: { current: ShowcaseReadCache<ShowcasePagedRead<ChatMediaItem>> }
  chatListPagingRef: { current: { identity: string; listMore: boolean; searchMore: number | null; lastFullAt: number } }
  chatSearchReadCacheRef: { current: ShowcaseReadCache<import('../chat/showcaseChatModels').ChatSearchResult[]> }
  chatSearchDebounceRef: { current: number | null }
  currentScreenRef: { current: ShowcaseScreenName }
  appointmentRequests: CloudAppointmentRequest[]
  appointmentCards: ShowcaseAppointmentCard[]
  getDishEntityById: (id: string | null | undefined) => DemoDish | null
  merchantSession: MerchantAuthSession | null
  isAdminLoggedIn: boolean
  previousScreen: ShowcaseScreenName
  chatMediaLoadSeqRef: { current: number }
  chatMediaPagination: ShowcasePaginationRuntimeState
  chatMediaBackTargetRef: { current: ShowcaseScreenName }
  chatMediaItems: ChatMediaItem[]
  setChatMediaPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  activeConversation: ChatConversation | null
  activeConversationId: string
  activeConversationIdRef: { current: string }
  applyChatDomainInteractionState: (domainState: ShowcaseChatUiStateDomain) => void
  bottomNavigationActions: ShowcaseBottomNavigationActions
  buildChatProductClipboardPayload: (product: ShowcaseChatProductShare) => string
  buildChatQuotePreviewForSend: (messageIdInput: string | null) => string | null
  buildChatSearchResultFromEntity: (message: ChatMessageEntity) => ChatSearchResult
  buildCurrentChatDomainState: () => ShowcaseChatUiStateDomain
  chatBackTargetBeforeSearchRef: { current: ShowcaseScreenName }
  chatBackTargetRef: { current: ShowcaseScreenName }
  chatDraft: string
  chatDraftImageUrls: string[]
  chatEntityToCloudMessage: (entity: ChatMessageEntity) => ChatMessage
  chatFindQuery: string
  chatIsOpeningRef: { current: boolean }
  chatIsSending: boolean
  chatMessageLoadSeqRef: { current: number }
  chatMessages: ChatMessage[]
  chatMessagesPaginationRef: { current: ShowcasePaginationRuntimeState }
  chatMessageWindowRef: { current: ChatMessageWindowRuntimeState }
  chatModeRef: { current: ChatMode }
  chatOpenSearchResults: () => void
  chatPendingAppointment: ShowcaseChatAppointmentShare | null
  chatPendingProduct: ShowcaseChatProductShare | null
  chatQuotedMessageId: string | null
  chatRepository: ShowcaseChatRepository
  chatSearchBackTargetRef: { current: ShowcaseScreenName }
  chatSearchQueryBeforeOpenRef: { current: string }
  chatSearchLoadSeqRef: { current: number }
  chatSearchPagination: ShowcasePaginationRuntimeState
  chatSearchScopeRef: { current: "InConversation" | "InExistingThreads" }
  chatSelectedMessageIds: string[]
  chatStatusMessage: string | null
  chatUseProductCardAsPending: (product: ShowcaseChatProductShare | null) => void
  clientId: string
  closeMerchantChatListToHome: () => void
  closeToHome: () => void
  copyText: (label: string, value: string) => void
  currentChatPerspectiveRole: () => "merchant" | "client"
  currentChatRole: () => "merchant" | "user"
  ensureValidMerchantSessionLoadedForCloud: () => Promise<MerchantAuthSession | null>
  guardOfflineWriteOperation: (message?: string) => boolean
  handleShowcaseBack: () => boolean
  isOffline: boolean
  isProductAvailable: (dishIdInput: string) => boolean
  merchantChatListPagination: ShowcasePaginationRuntimeState
  merchantChatListRefreshInFlightRef: { current: boolean }
  merchantChatListSearchPagination: ShowcasePaginationRuntimeState
  merchantChatListSearchQuery: string
  merchantChatListSearchRequestSeqRef: { current: number }
  merchantChatThreads: ChatThreadSummary[]
  merchantSessionEnsureFailureMessage: () => string
  merchantSessionEnsureSnackbarMessage: () => string
  openProductFromChat: (dishIdInput: string) => void
  prepareChatCameraCapture: (storeId: string) => string
  registerChatClientPushDevice: (conversationIdInput: string | null | undefined, reason: string, force?: boolean) => Promise<void>
  repository: ShowcaseCloudRepository
  resolveChatPushSenderName: (senderRoleInput: string, conversationIdInput: string) => Promise<string>
  resolveMerchantClientIdForConversation: (conversationIdInput: string) => string | null
  saveChatPreviewImage: (url: string) => void
  savePreviewImage: (urlInput: string) => void
  screen: ShowcaseScreenName
  setActiveConversation: Dispatch<SetStateAction<ChatConversation | null>>
  setActiveConversationId: Dispatch<SetStateAction<string>>
  setChatDraft: Dispatch<SetStateAction<string>>
  setChatDraftImageUrls: Dispatch<SetStateAction<string[]>>
  setChatEntryDotVisible: Dispatch<SetStateAction<boolean>>
  setChatFindResultIds: Dispatch<SetStateAction<string[]>>
  setChatFocusedMessageId: Dispatch<SetStateAction<string | null>>
  setChatIsSending: Dispatch<SetStateAction<boolean>>
  setChatMediaItems: Dispatch<SetStateAction<ChatMediaItem[]>>
  setChatMediaPreviewIndex: Dispatch<SetStateAction<number>>
  setChatMediaPreviewUrls: Dispatch<SetStateAction<string[]>>
  setChatMessages: Dispatch<SetStateAction<ChatMessage[]>>
  setChatMessagesPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  setChatMessageWindow: Dispatch<SetStateAction<ChatMessageWindowRuntimeState>>
  setChatMode: (nextMode: ChatMode) => void
  setChatPendingAppointment: Dispatch<SetStateAction<ShowcaseChatAppointmentShare | null>>
  setChatPendingProduct: Dispatch<SetStateAction<ShowcaseChatProductShare | null>>
  setChatPinned: Dispatch<SetStateAction<boolean>>
  setChatQuotedMessageId: Dispatch<SetStateAction<string | null>>
  setChatSearchPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  setChatSearchResults: Dispatch<SetStateAction<ChatSearchResult[]>>
  setChatSelectedMessageIds: Dispatch<SetStateAction<string[]>>
  setChatStatusMessage: Dispatch<SetStateAction<string | null>>
  setMerchantChatListPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  setMerchantChatListRefreshing: Dispatch<SetStateAction<boolean>>
  setMerchantChatListSearchPagination: Dispatch<SetStateAction<ShowcasePaginationRuntimeState>>
  setMerchantChatListSearchQuery: Dispatch<SetStateAction<string>>
  setMerchantChatListSearchThreads: Dispatch<SetStateAction<ChatThreadSummary[]>>
  setMerchantChatThreads: Dispatch<SetStateAction<ChatThreadSummary[]>>
  setPendingAppointmentForChat: (appointment: ShowcaseChatAppointmentShare | null) => void
  setPreviousScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  setScreen: Dispatch<SetStateAction<ShowcaseScreenName>>
  setStatusMessage: Dispatch<SetStateAction<string | null>>
  showSnackbar: (message: string) => void
  storeId: string
  triggerChatScrollToBottomForOwnSend: () => void
  updateChatDraftPersistence: (nextDraft: string, nextImageUrls?: string[], nextProduct?: ShowcaseChatProductShare | null, nextQuotedMessageId?: string | null, nextAppointment?: ShowcaseChatAppointmentShare | null) => void
}





export function createShowcaseChatActionObjects(ctx: ShowcaseChatActionObjectsContext) {
  const {
    currentScreenRef,
    appointmentRequests,
    appointmentCards,
    getDishEntityById,
    merchantSession,
    isAdminLoggedIn,
    previousScreen,
    chatPollingTimerRef,
    chatEntryPollingTimerRef,
    merchantChatListPollingTimerRef,
    merchantChatListPollingIntervalMsRef,
    merchantChatListDbObserveAbortRef,
    chatDbObserveAbortRef,
    setChatPollingEnabled,
    setChatEntryPollingEnabled,
    chatContextSnapshotRef,
    chatSyncScopeRef,
    chatReadScopeRef,
    chatFocusedMessageId,
    setChatFindQuery,
    setChatScrollToMessageId,
    setChatScrollToMessageSignal,
    setChatFlashMessageId,
    setChatFlashSignal,
    beginChatRestoreTask,
    isCurrentChatRestoreTask,
    isStillActiveChatTarget,
    activeConversation,
    activeConversationId,
    activeConversationIdRef,
    buildChatSearchResultFromEntity,
    chatEntityToCloudMessage,
    chatFindQuery,
    chatIsOpeningRef,
    chatIsSending,
    chatMessageLoadSeqRef,
    chatMessages,
    chatMessagesPaginationRef,
    chatMessageWindowRef,
    chatModeRef,
    chatPendingAppointment,
    chatPendingProduct,
    chatQuotedMessageId,
    chatSearchPagination,
    chatSearchScopeRef,
    chatStatusMessage,
    clientId,
    currentChatPerspectiveRole,
    currentChatRole,
    ensureValidMerchantSessionLoadedForCloud,
    guardOfflineWriteOperation,
    isOffline,
    merchantChatListPagination,
    merchantChatListRefreshInFlightRef,
    merchantChatListSearchPagination,
    merchantChatListSearchQuery,
    merchantChatListSearchRequestSeqRef,
    merchantChatThreads,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    registerChatClientPushDevice,
    repository,
    resolveChatPushSenderName,
    resolveMerchantClientIdForConversation,
    screen,
    setActiveConversation,
    setActiveConversationId,
    setChatDraft,
    setChatDraftImageUrls,
    setChatEntryDotVisible,
    setChatFindResultIds,
    setChatFocusedMessageId,
    setChatIsSending,
    setChatMediaItems,
    setChatMediaPreviewIndex,
    setChatMediaPreviewUrls,
    setChatMessagesPagination,
    setChatMessageWindow,
    setChatMode,
    setChatPinned,
    setMerchantChatListPagination,
    setMerchantChatListRefreshing,
    setMerchantChatListSearchPagination,
    setMerchantChatListSearchThreads,
    setMerchantChatThreads,
    setStatusMessage,
    triggerChatScrollToBottomForOwnSend,
    buildCurrentChatDomainState,
    applyChatDomainInteractionState,
    buildChatQuotePreviewForSend,
    updateChatDraftPersistence,
    chatDraft,
    chatDraftImageUrls,
    chatSelectedMessageIds,
    storeId,
    chatRepository,
    showSnackbar,
    chatMediaLoadSeqRef,
    chatMediaPagination,
    chatMediaBackTargetRef,
    chatBackTargetRef,
    chatMediaItems,
    setChatMediaPagination,
    chatBackTargetBeforeSearchRef,
    chatSearchBackTargetRef,
    chatSearchQueryBeforeOpenRef,
    chatListReadCacheRef,
    chatMediaReadCacheRef,
    chatListPagingRef,
    chatSearchReadCacheRef,
    chatSearchDebounceRef,
    chatSearchLoadSeqRef,
    setChatMessages,
    setChatSelectedMessageIds,
    setChatQuotedMessageId,
    setChatPendingProduct,
    setChatPendingAppointment,
    setChatStatusMessage,
    setChatSearchResults,
    setChatSearchPagination,
    setPreviousScreen,
    setScreen,
  } = ctx

  async function applyLocalChatMessagesFirst(conversationIdInput: string): Promise<boolean> {
    const conversationId = String(conversationIdInput || '').trim()

    if (!conversationId) return false

    const localMessages = await chatRepository.listLocal(
      storeId,
      conversationId,
      SHOWCASE_PAGE_SIZE.chatMessages,
      0
    )

    if (!localMessages.length) return false

    const { messages, nextWindow, nextPaginationState } = buildLocalChatMessageWindow(
      localMessages,
      SHOWCASE_PAGE_SIZE.chatMessages,
      () => Date.now()
    )

    chatMessageWindowRef.current = nextWindow
    chatMessagesPaginationRef.current = nextPaginationState

    setChatMessages(messages)
    setChatMessageWindow(nextWindow)
    setChatMessagesPagination(nextPaginationState)

    const mediaItems = buildChatMessageMediaItems(messages, conversationId)

    setChatMediaItems(mediaItems)

    return true
  }

  async function ensureActiveConversation(): Promise<ChatConversation | null> {
    if (guardOfflineWriteOperation()) {
      setChatStatusMessage('You are offline. Please reconnect and try again.')
      return null
    }

    const role = currentChatRole()
    const activeIdFromRoute = String(activeConversationIdRef.current || activeConversationId || '').trim()
    const activeThread = activeIdFromRoute
      ? merchantChatThreads.find(thread => thread.conversationId === activeIdFromRoute) || null
      : null

    const effectiveConversationId = role === 'merchant'
      ? activeIdFromRoute
      : activeConversation?.id || repository.buildConversationId(storeId, clientId)

    const effectiveClientId = role === 'merchant'
      ? resolveMerchantClientIdForConversation(effectiveConversationId)
      : activeConversation?.clientId || clientId

    if (!effectiveConversationId || !effectiveClientId) {
      setChatStatusMessage(role === 'merchant'
        ? 'Conversation unavailable. Please reopen this customer chat.'
        : 'Chat is currently unavailable.'
      )
      return null
    }

    if (role === 'merchant' && !isStillActiveChatTarget('merchant', effectiveConversationId)) {
      setChatStatusMessage('Conversation changed. Please reopen this customer chat.')
      return null
    }

    const ok = await repository.upsertChatConversation(effectiveConversationId, storeId, effectiveClientId)

    if (!ok) {
      return null
    }

    if (role === 'merchant' && !isStillActiveChatTarget('merchant', effectiveConversationId)) {
      return null
    }

    const conversation = await repository.findOrCreateChatConversation({
      storeId,
      clientId: effectiveClientId,
      customerName: activeThread?.title || activeConversation?.customerName || DEFAULT_CUSTOMER_NAME,
      customerContact: activeConversation?.customerContact || effectiveClientId
    })

    if (!conversation) return null

    if (role === 'merchant' && !isStillActiveChatTarget('merchant', effectiveConversationId)) {
      return null
    }

    const resolvedConversation: ChatConversation = role === 'merchant'
      ? {
          ...conversation,
          id: effectiveConversationId,
          clientId: effectiveClientId,
          customerName: activeThread?.title || conversation.customerName || activeConversation?.customerName || DEFAULT_CUSTOMER_NAME,
          customerContact: conversation.customerContact || activeConversation?.customerContact || effectiveClientId,
          customerSeq: activeThread?.customerSeq || conversation.customerSeq || activeConversation?.customerSeq || null,
          updatedAt: activeThread?.lastMessageAt || conversation.updatedAt || activeConversation?.updatedAt || null
        }
      : conversation

    setActiveConversation(resolvedConversation)
    setActiveConversationId(resolvedConversation.id)
    setRuntimeActiveConversationId(resolvedConversation.id)
    activeConversationIdRef.current = resolvedConversation.id
    return resolvedConversation
  }
  async function acknowledgeVisibleClientConversation(conversationIdInput: string): Promise<void> {
    if (isStillActiveChatTarget('user', conversationIdInput.trim())) setChatEntryDotVisible(false)
  }

  async function refreshChatEntryDotOnce(): Promise<void> {
    try {
      const fallbackConversationId = repository.buildConversationId(storeId, clientId)
      const latestConversationId = await chatRepository.findLatestConversationIdByStoreAndClient(
        storeId,
        clientId
      )
      const actualConversationId = (latestConversationId || fallbackConversationId).trim()

      if (!actualConversationId) {
        setChatEntryDotVisible(false)
        return
      }

      if (!activeConversationIdRef.current.trim() && currentChatRole() !== 'merchant') {
        activeConversationIdRef.current = actualConversationId
        setActiveConversationId(actualConversationId)
        setRuntimeActiveConversationId(actualConversationId)
      }

      if (
        screen === ShowcaseScreens.Chat &&
        currentChatRole() !== 'merchant' &&
        activeConversationIdRef.current.trim() === actualConversationId
      ) {
        await acknowledgeVisibleClientConversation(actualConversationId)
        return
      }

      const unreadCount = await chatRepository.countUnreadForUserEntryByStoreAndClient(
        storeId,
        clientId,
        `VM${Date.now()}_${storeId.slice(-4)}`
      )

      setChatEntryDotVisible(
        screen === ShowcaseScreens.Chat
          ? false
          : unreadCount > 0
      )
    } catch {
      // Preserve the last successful badge while the network is unavailable.
    }
  }

  function resetChatTransientStateForConversation(
    conversationId: string,
    pendingProduct: ShowcaseChatProductShare | null = null,
    pendingAppointment: ShowcaseChatAppointmentShare | null = null
  ): void {
    const normalizedConversationId = String(conversationId || '').trim()
    const currentConversationId = String(activeConversationIdRef.current || activeConversationId || '').trim()
    const isSameConversation = Boolean(
      normalizedConversationId &&
      currentConversationId &&
      normalizedConversationId === currentConversationId
    )

    const draft = readChatDraft(storeId, normalizedConversationId || conversationId)
    const nextDraft = draft?.draft || ''
    const nextImageUrls = draft?.draftImageUrls || []
    const nextQuotedMessageId = draft?.quotedMessageId || null
    const nextPendingProduct = pendingProduct || draft?.pendingProduct || null
    const nextPendingAppointment = pendingAppointment || draft?.pendingAppointment || null

    chatMessageLoadSeqRef.current += 1

    if (!isSameConversation) {
      setChatMessages([])
      setChatMediaItems([])
      setChatMessagesPagination({
        nextOffset: SHOWCASE_PAGE_SIZE.chatMessages,
        hasMore: true,
        isLoadingMore: false
      })
      setChatMessageWindow({
        mode: 'latest',
        anchorMessageId: null,
        hasOlder: true,
        hasNewer: false,
        isLoadingOlder: false,
        isLoadingNewer: false,
        oldestTimeMs: null,
        newestTimeMs: null
      })
    }

    setChatSelectedMessageIds([])
    setChatFindQuery('')
    setChatFindResultIds([])
    setChatSearchResults([])
    setChatFocusedMessageId(null)
    setChatScrollToMessageId(null)
    setChatScrollToMessageSignal(0)
    setChatFlashMessageId(null)
    setChatFlashSignal(0)
    setChatDraft(nextDraft)
    setChatDraftImageUrls(nextImageUrls)
    setChatPendingProduct(nextPendingProduct)
    setChatPendingAppointment(nextPendingAppointment)
    setChatQuotedMessageId(nextQuotedMessageId)
    setChatStatusMessage(null)

    if (pendingProduct || pendingAppointment) {
      writeChatDraft({
        storeId,
        conversationId: normalizedConversationId || conversationId,
        draft: nextDraft,
        draftImageUrls: nextImageUrls,
        pendingProduct: pendingProduct || nextPendingProduct,
        pendingAppointment: pendingAppointment || nextPendingAppointment,
        quotedMessageId: nextQuotedMessageId
      })
    }
  }

  function snapshotCurrentChatContext(): void {
    chatContextSnapshotRef.current = {
      conversationId: activeConversationId,
      previousScreen,
      isAdmin: chatModeRef.current === 'Merchant',
      focusedMessageId: chatFocusedMessageId
    }
  }

  async function restoreClientChatContext(
    pendingProduct: ShowcaseChatProductShare | null = null,
    pendingAppointment: ShowcaseChatAppointmentShare | null = null
  ): Promise<void> {
    if (!clientId) return
    const restoreSeq = beginChatRestoreTask()

    setChatMode('Client')

    const existingConversation = await repository.findChatConversation({
      storeId,
      clientId
    })

    if (!isCurrentChatRestoreTask(restoreSeq) || currentChatRole() !== 'user') {
      return
    }

    const conversationId = existingConversation?.id || repository.buildConversationId(storeId, clientId)

    if (!conversationId) return

    const conversation: ChatConversation = existingConversation || {
      id: conversationId,
      storeId,
      clientId,
      merchantAuthUserId: null,
      customerName: DEFAULT_CUSTOMER_NAME,
      customerContact: '',
      customerSeq: null,
      createdAt: null,
      updatedAt: null
    }

    if (!isCurrentChatRestoreTask(restoreSeq) || currentChatRole() !== 'user') {
      return
    }

    resetChatTransientStateForConversation(conversation.id, pendingProduct, pendingAppointment)

    activeConversationIdRef.current = conversation.id
    setActiveConversation(conversation)
    setActiveConversationId(conversation.id)
    setRuntimeActiveConversationId(conversation.id)

    if (existingConversation) {
      void registerChatClientPushDevice(conversation.id, 'client-chat-context-restored', true)
    }

    const showedLocalMessages = await applyLocalChatMessagesFirst(conversation.id)

    if (!isCurrentChatRestoreTask(restoreSeq) || !isStillActiveChatTarget('user', conversation.id)) {
      return
    }

    if (showedLocalMessages) {
      if (existingConversation) {
        void refreshChatMessages(conversation.id, true, true)
        await acknowledgeVisibleClientConversation(conversation.id)
      }
      return
    }

    if (existingConversation) {
      await refreshChatMessages(conversation.id, true, true)

      if (!isCurrentChatRestoreTask(restoreSeq) || !isStillActiveChatTarget('user', conversation.id)) {
        return
      }

      await acknowledgeVisibleClientConversation(conversation.id)
    }
  }

  async function restoreMerchantChatContext(conversationIdInput?: string | null): Promise<void> {
    const restoreSeq = beginChatRestoreTask()

    setChatMode('Merchant')

    const conversationId = String(conversationIdInput || activeConversationId || '').trim()
    if (!conversationId) return

    const thread = merchantChatThreads.find(item => item.conversationId === conversationId) || null
    const restoredClientId = thread?.clientId || extractClientIdFromConversationId(conversationId)

    resetChatTransientStateForConversation(conversationId)

    activeConversationIdRef.current = conversationId
    setActiveConversationId(conversationId)
    setRuntimeActiveConversationId(conversationId)

    setActiveConversation(restoredClientId
      ? {
          id: conversationId,
          storeId,
          clientId: restoredClientId,
          merchantAuthUserId: merchantSession?.authUserId || null,
          customerName: thread?.title || DEFAULT_CUSTOMER_NAME,
          customerContact: thread?.clientId || restoredClientId,
          customerSeq: Number(thread?.customerSeq || 0) > 0 ? Math.trunc(Number(thread?.customerSeq)) : null,
          createdAt: null,
          updatedAt: thread?.lastMessageAt || null
        }
      : null
    )

    if (!restoredClientId) {
      setChatStatusMessage('Conversation unavailable. Please reopen this customer chat.')
      return
    }

    const showedLocalMessages = await applyLocalChatMessagesFirst(conversationId)

    if (!isCurrentChatRestoreTask(restoreSeq) || !isStillActiveChatTarget('merchant', conversationId)) {
      return
    }

    if (showedLocalMessages) {
      void refreshChatMessages(conversationId, true, true)
      return
    }

    await refreshChatMessages(conversationId, true, true)
  }

  async function reopenCurrentChatWithoutRoleFlip(): Promise<void> {
    const snapshot = chatContextSnapshotRef.current

    if (snapshot) {
      setActiveConversationId(snapshot.conversationId)
      setPreviousScreen(snapshot.previousScreen)
      setChatFocusedMessageId(snapshot.focusedMessageId)

      if (snapshot.isAdmin) {
        await restoreMerchantChatContext(snapshot.conversationId)
      } else {
        await restoreClientChatContext()
      }

      setScreen('Chat')
      return
    }

    if (isAdminLoggedIn) {
      await restoreMerchantChatContext(activeConversationId)
    } else {
      await restoreClientChatContext()
    }

    setScreen('Chat')
  }

  async function syncChat(): Promise<void> {
    const role = currentChatRole()
    const conversationId = role === 'merchant'
      ? String(activeConversationIdRef.current || activeConversationId || '').trim()
      : String(activeConversationIdRef.current || activeConversationId || '').trim()
    const syncScope = `${role}:${conversationId}`

    if (chatSyncScopeRef.current === syncScope) return

    chatSyncScopeRef.current = syncScope
    setChatStatusMessage(null)

    try {
      const canLoadFullMessages =
        screen === ShowcaseScreens.Chat ||
        screen === ShowcaseScreens.ChatMedia ||
        screen === ShowcaseScreens.ChatSearchResults

      if (role === 'merchant') {
        const traceId = `VM${Date.now()}_${storeId.slice(-4)}`

        await chatRepository.syncMerchantThreadMetaFromCloud(
          storeId,
          traceId
        )

        if (conversationId && canLoadFullMessages) {
          await refreshChatMessages(conversationId, true, true)
        }

        if (
          currentChatRole() !== 'merchant' ||
          String(activeConversationIdRef.current || activeConversationId || '').trim() !== conversationId
        ) {
          return
        }

        await mergeLatestMerchantThreadsIntoState(traceId)

        return
      }

      if (!conversationId) return

      if (canLoadFullMessages) {
        await refreshChatMessages(conversationId, true, true)
      }
    } catch {
      setChatStatusMessage('Chat sync failed.')
    } finally {
      if (chatSyncScopeRef.current === syncScope) {
        chatSyncScopeRef.current = null
      }
    }
  }

  async function openChatFromAppointment(appointmentIdInput: string): Promise<void> {
    const appointmentId = appointmentIdInput.trim()
    if (!appointmentId) return

    const item = appointmentRequests.find(appointment => appointment.id === appointmentId) || null
    if (!item) return

    const appointmentClientId = item.clientId.trim()

    if (!appointmentClientId) {
      setStatusMessage('Customer chat is unavailable for this booking.')
      return
    }

    const threadId = repository.buildConversationId(storeId, appointmentClientId)
    const threadTitle = item.customerName.trim()
      || item.customerContact.trim()
      || 'Appointment customer'

    let validSession: MerchantAuthSession | null = null

    if (!isOffline) {
      validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
    }

    chatBackTargetRef.current = ShowcaseScreens.AdminAppointmentManager
    snapshotCurrentChatContext()

    stopChatPolling()
    stopChatDbObserve()
    stopMerchantChatListPolling()
    stopMerchantChatListDbObserve()

    setChatMode('Merchant')

    const appointmentCard = appointmentCards.find(card => card.id === appointmentId) ||
      appointmentToCard(
        item,
        getDishEntityById(item.sourceDishId)
      )

    const pendingAppointment = buildPendingAppointmentFromCard(appointmentCard)

    resetChatTransientStateForConversation(threadId, null, pendingAppointment)

    if (!isOffline) {
      await repository.upsertChatConversation(threadId, storeId, appointmentClientId)
    }

    activeConversationIdRef.current = threadId
    setActiveConversationId(threadId)
    setRuntimeActiveConversationId(threadId)
    setRuntimeChatVisible(true)
    setActiveConversation({
      id: threadId,
      storeId,
      clientId: appointmentClientId,
      merchantAuthUserId: validSession?.authUserId || null,
      customerName: threadTitle,
      customerContact: item.customerContact || appointmentClientId,
      customerSeq: null,
      createdAt: null,
      updatedAt: item.createdAt
    })

    setPreviousScreen(ShowcaseScreens.AdminAppointmentManager)
    setChatStatusMessage(
      isOffline
        ? 'You are offline. Viewing cached messages.'
        : null
    )
    setScreen(ShowcaseScreens.Chat)

    const showedLocalMessages = await applyLocalChatMessagesFirst(threadId)

    if (!isOffline) {
      if (showedLocalMessages) {
        void refreshChatMessages(threadId, true, true)
      } else {
        await refreshChatMessages(threadId, true, true)
      }

      await syncChat()

      startChatDbObserve()
      startChatPolling()
    }
  }
  async function merchantChatListDeleteThread(conversationId: string): Promise<void> {
    await deleteMerchantThread(conversationId)
  }

  async function merchantChatListRenameThread(conversationId: string, title: string): Promise<void> {
    await renameMerchantThread(conversationId, title)
  }

  async function merchantChatListTogglePin(conversationId: string, pinned: boolean): Promise<void> {
    await toggleMerchantThreadPin(conversationId, pinned)
  }

  function mergeChatMessagesForConversation(
    currentMessages: ChatMessage[],
    conversationIdInput: string,
    nextMessages: ChatMessage[]
  ): ChatMessage[] {
    return mergeChatMessagesForConversationInDomain(
      currentMessages,
      conversationIdInput,
      nextMessages,
      chatMessageWindowRef.current
    )
  }

  async function mergeLatestLocalChatMessages(conversationIdInput: string): Promise<void> {
    const conversationId = String(conversationIdInput || '').trim()

    if (!conversationId) return

    const latestLocalMessages = await chatRepository.listLocal(storeId, conversationId)
    const latestMessages = latestLocalMessages.map(chatEntityToCloudMessage)

    setChatMessages(current => mergeChatMessagesForConversation(
      current,
      conversationId,
      latestMessages
    ))
  }

  function startMerchantChatListDbObserve(): void {
    if (!isBrowser()) return

    if (merchantChatListDbObserveAbortRef.current) return

    const controller = new AbortController()
    merchantChatListDbObserveAbortRef.current = controller

    const refreshFromLocalChange = () => {
      const currentScreen = screen

      if (currentScreen !== 'MerchantChatList' && currentScreen !== 'Admin') {
        return
      }

      void refreshMerchantChatListSilently()
    }

    window.addEventListener('storage', refreshFromLocalChange, {
      signal: controller.signal
    })

    window.addEventListener('focus', refreshFromLocalChange, {
      signal: controller.signal
    })

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshFromLocalChange()
      }
    }, {
      signal: controller.signal
    })
  }

  function stopMerchantChatListDbObserve(): void {
    if (merchantChatListDbObserveAbortRef.current) {
      merchantChatListDbObserveAbortRef.current.abort()
      merchantChatListDbObserveAbortRef.current = null
    }
  }

  function startMerchantChatListPolling(intervalMillis = 2000): void {
    if (!isBrowser()) return

    ndjcTrace('START merchantChatListPolling', {
      screen,
      isAdminLoggedIn,
      intervalMillis,
      existingTimer: merchantChatListPollingTimerRef.current != null,
      existingIntervalMillis: merchantChatListPollingIntervalMsRef.current
    })

    const safeIntervalMillis = Math.max(2000, Math.round(intervalMillis))

    if (
      merchantChatListPollingTimerRef.current != null &&
      merchantChatListPollingIntervalMsRef.current === safeIntervalMillis
    ) {
      return
    }

    stopMerchantChatListPolling()
    merchantChatListPollingIntervalMsRef.current = safeIntervalMillis

    void refreshMerchantChatListInternal(false)

    merchantChatListPollingTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void refreshMerchantChatListInternal(false)
    }, safeIntervalMillis)
  }

  function stopMerchantChatListPolling(): void {
    if (merchantChatListPollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(merchantChatListPollingTimerRef.current)
      merchantChatListPollingTimerRef.current = null
    }

    merchantChatListPollingIntervalMsRef.current = 0
  }

  function stopChatPolling(): void {
    setChatPollingEnabled(false)

    if (chatPollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(chatPollingTimerRef.current)
      chatPollingTimerRef.current = null
    }
  }

  function startChatPolling(): void {
    if (!isBrowser()) return
    if (chatPollingTimerRef.current != null) return

    setChatPollingEnabled(true)

    void syncChat()

    chatPollingTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void syncChat()
    }, 2000)
  }

  function stopChatEntryPolling(): void {
    setChatEntryPollingEnabled(false)

    if (chatEntryPollingTimerRef.current != null && isBrowser()) {
      window.clearInterval(chatEntryPollingTimerRef.current)
      chatEntryPollingTimerRef.current = null
    }
  }

  function startChatEntryPolling(): void {
    if (!isBrowser()) return

    ndjcTrace('START chatEntryPolling', {
      screen,
      isAdminLoggedIn,
      existingTimer: chatEntryPollingTimerRef.current != null
    })

    if (chatEntryPollingTimerRef.current != null) return

    setChatEntryPollingEnabled(true)

    void refreshChatEntryDotOnce()

    chatEntryPollingTimerRef.current = window.setInterval(() => {
      void refreshChatEntryDotOnce()
    }, 10000)
  }

  function stopChatDbObserve(): void {
    if (chatDbObserveAbortRef.current) {
      chatDbObserveAbortRef.current.abort()
      chatDbObserveAbortRef.current = null
    }
  }

  function startChatDbObserve(): void {
    if (chatDbObserveAbortRef.current) {
      startChatPolling()
      return
    }

    chatDbObserveAbortRef.current = new AbortController()
    startChatPolling()
  }

  async function loadChatMessagesFromRepository(conversationIdInput: string): Promise<ChatMessage[]> {
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return []

    const localMessages = await chatRepository.listLocal(
      storeId,
      conversationId,
      SHOWCASE_PAGE_SIZE.chatMessages,
      0
    )

    if (localMessages.length > 0) {
      void chatRepository.syncConversationFromCloud({
        storeId,
        conversationId,
        perspectiveRole: currentChatPerspectiveRole(),
        clientId,
        traceId: `VM${Date.now()}_${conversationId.slice(-4)}`
      })

      return localMessages.map(chatEntityToCloudMessage)
    }

    await chatRepository.syncConversationFromCloud({
      storeId,
      conversationId,
      perspectiveRole: currentChatPerspectiveRole(),
      clientId,
      traceId: `VM${Date.now()}_${conversationId.slice(-4)}`
    })

    const syncedLocalMessages = await chatRepository.listLocal(
      storeId,
      conversationId,
      SHOWCASE_PAGE_SIZE.chatMessages,
      0
    )

    return syncedLocalMessages.map(chatEntityToCloudMessage)
  }

  async function fetchMerchantThreadsFromChatRepository(
    traceId: string,
    limitInput: number = SHOWCASE_PAGE_SIZE.chatThreads,
    offsetInput = 0
  ): Promise<ChatThreadSummary[]> {
    const rows = await chatRepository.fetchCloudThreadSummaries(
      storeId,
      traceId,
      limitInput,
      offsetInput
    )
    const threads = rows
      .map(row => cloudThreadSummaryToLegacyChatThread(row))
      .filter(thread => thread.conversationId.trim().length > 0)

    const counts = await chatRepository.fetchMerchantUnreadCounts(storeId, threads.map(thread => thread.conversationId))
    return threads.map(thread => ({ ...thread, unreadCount: counts.get(thread.conversationId) || 0 }))
  }

  async function searchMerchantThreadsFromChatRepository(
    traceId: string,
    keywordInput: string,
    limitInput: number = SHOWCASE_PAGE_SIZE.chatThreads,
    offsetInput = 0
  ): Promise<ChatThreadSummary[]> {
    const keyword = String(keywordInput || '').trim()

    if (!keyword) return []

    const rows = await chatRepository.searchCloudThreadSummariesByCustomerName(
      storeId,
      keyword,
      traceId,
      limitInput,
      offsetInput
    )
    const threads = rows
      .map(row => cloudThreadSummaryToLegacyChatThread(row))
      .filter(thread => thread.conversationId.trim().length > 0)

    const counts = await chatRepository.fetchMerchantUnreadCounts(storeId, threads.map(thread => thread.conversationId))
    return threads.map(thread => ({ ...thread, unreadCount: counts.get(thread.conversationId) || 0 }))
  }

  async function buildMerchantThreadsWithLocalMeta(cloudThreads: ChatThreadSummary[]): Promise<ChatThreadSummary[]> {
    const localMetaList = await chatRepository.listThreadMetaByStore(storeId)

    return buildMerchantThreadsWithLocalMetaInDomain({
      cloudThreads,
      localMetaList
    })
  }

  async function prepareMerchantThreadWindow(
    initial: ShowcasePagedRead<ChatThreadSummary>, read: (offset: number) => Promise<ChatThreadSummary[]>,
    current: () => boolean, minimumVisible = 1
  ): Promise<ShowcaseThreadPagedRead | null> {
    let snapshot = initial
    let displayRows = await buildMerchantThreadsWithLocalMeta(snapshot.rows)
    // Archived conversations can still occur in the server view. Advance by server rows.
    while (current() && snapshot.hasMore && displayRows.length < minimumVisible) {
      const page = await read(snapshot.nextOffset)
      if (!current()) return null
      snapshot = pagedReadAppend(snapshot, page, SHOWCASE_PAGE_SIZE.chatThreads, row => row.conversationId)
      displayRows = await buildMerchantThreadsWithLocalMeta(snapshot.rows)
    }
    return current() ? { ...snapshot, displayRows } : null
  }

  async function fetchLatestMerchantThreadsForMerge(traceId: string): Promise<ChatThreadSummary[]> {
    const latestThreads = await fetchMerchantThreadsFromChatRepository(
      traceId,
      SHOWCASE_PAGE_SIZE.chatThreads,
      0
    )

    return buildMerchantThreadsWithLocalMeta(latestThreads)
  }

  async function mergeLatestMerchantThreadsIntoState(traceId: string): Promise<ChatThreadSummary[]> {
    const latestThreads = await fetchLatestMerchantThreadsForMerge(traceId)

    const localMetaList = await chatRepository.listThreadMetaByStore(storeId)
    setMerchantChatThreads(current => mergeMerchantThreadSummariesByConversationId(
      buildMerchantThreadsWithLocalMetaInDomain({ cloudThreads: current, localMetaList }),
      latestThreads
    ))
    setMerchantChatListSearchThreads(current =>
      buildMerchantThreadsWithLocalMetaInDomain({ cloudThreads: current, localMetaList })
    )

    return latestThreads
  }

  function onChatScreenVisible(): void {
    const conversationId = String(activeConversationId || activeConversationIdRef.current || '').trim()

    markRuntimeConversationVisible(activeConversationId)
    setRuntimeChatVisible(true)
    postChatVisibilityToServiceWorker({
      visible: true,
      conversationId: activeConversationId,
      screen,
      clientId,
      chatRole: currentChatRole()
    })

    if (currentChatRole() !== 'merchant' && conversationId) {
      void registerChatClientPushDevice(conversationId, 'client-chat-visible', true)
    }

    snapshotCurrentChatContext()
    startChatPolling()
    startChatDbObserve()
    void syncChat()
  }

  function onChatScreenHidden(): void {
    snapshotCurrentChatContext()
    setRuntimeChatVisible(false)
    postChatVisibilityToServiceWorker({
      visible: false,
      conversationId: activeConversationId,
      screen,
      clientId,
      chatRole: currentChatRole()
    })
    stopChatPolling()
    stopChatDbObserve()
  }

  async function refreshChatLatest(): Promise<void> {
    await syncChat()
  }

  async function refreshMerchantChatListByUser(): Promise<void> {
    if (merchantChatListRefreshInFlightRef.current) return

    const normalizedQuery = merchantChatListSearchQuery.trim()
    if (normalizedQuery) {
      merchantChatListSearchRequestSeqRef.current += 1
      await refreshMerchantChatListSearch(normalizedQuery, merchantChatListSearchRequestSeqRef.current)
      return
    }

    await refreshMerchantChatListInternal(true)
  }

  async function loadMoreMerchantChatThreads(): Promise<void> {
    if (merchantChatListSearchQuery.trim()) {
      await loadMoreMerchantChatThreadSearch()
      return
    }

    if (merchantChatListPagination.isLoadingMore || !merchantChatListPagination.hasMore) return

    const paging = chatListPagingRef.current
    if (paging.listMore || !isAdminLoggedIn || !merchantSession?.authUserId) return
    const cache = chatListReadCacheRef.current
    const key = showcaseReadKey(storeId, merchantSession.authUserId, 'threads')
    // Bootstrap can render the first page before the polling cache is populated.
    const previous = cache.get(key) ?? (merchantChatThreads.length ? {
      rows: merchantChatThreads, nextOffset: merchantChatListPagination.nextOffset,
      hasMore: merchantChatListPagination.hasMore, displayRows: merchantChatThreads
    } : undefined)
    if (!previous) {
      await refreshMerchantChatListInternal(false)
      return
    }
    const version = cache.version()
    cache.set(key, previous, version)
    const offset = previous.nextOffset
    paging.listMore = true
    setMerchantChatListPagination(current => ({ ...current, isLoadingMore: true }))
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const current = () => chatListPagingRef.current === paging && cache.version() === version && cache.get(key) === previous
      const read = (pageOffset: number) => fetchMerchantThreadsFromChatRepository(
        `VM${Date.now()}_${storeId.slice(-4)}`, SHOWCASE_PAGE_SIZE.chatThreads, pageOffset)
      const threads = await read(offset)
      if (!current()) return
      const appended = pagedReadAppend(previous, threads, SHOWCASE_PAGE_SIZE.chatThreads, row => row.conversationId)
      const snapshot = await prepareMerchantThreadWindow(appended, read, current, previous.displayRows.length + 1)
      if (!snapshot || !current()) return
      cache.set(key, snapshot, version)
      setMerchantChatThreads(snapshot.displayRows)
      setMerchantChatListPagination(pagedReadPagination(snapshot))
    } catch (error) {
      if (chatListPagingRef.current === paging) {
        setMerchantChatListPagination(pagedReadPagination(previous))
        setStatusMessage(error instanceof Error ? error.message : 'Failed to load more conversations.')
      }
    } finally {
      paging.listMore = false
    }
  }

  async function refreshMerchantChatListSearch(queryInput: string, requestSeq: number): Promise<void> {
    const query = String(queryInput || '').trim()

    if (!query) return

    const cache = chatListReadCacheRef.current
    const version = cache.version()
    const key = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'thread-search', query.toLowerCase())
    const cached = isAdminLoggedIn && merchantSession?.authUserId ? cache.get(key) : undefined
    const paging = chatListPagingRef.current
    const current = () => requestSeq === merchantChatListSearchRequestSeqRef.current &&
      chatListPagingRef.current === paging && cache.version() === version
    setMerchantChatListRefreshing(!cached)
    setMerchantChatListSearchThreads(cached?.displayRows ?? [])
    setMerchantChatListSearchPagination(cached
      ? { ...pagedReadPagination(cached), isLoadingMore: true }
      : { nextOffset: 0, hasMore: false, isLoadingMore: true })
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!current()) return
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const read = (offset: number) => searchMerchantThreadsFromChatRepository(
        `VM${Date.now()}_${storeId.slice(-4)}`, query, SHOWCASE_PAGE_SIZE.chatThreads, offset)
      const raw = await refreshPagedRead(read, SHOWCASE_PAGE_SIZE.chatThreads, cached, row => row.conversationId, current)
      if (!raw || !current()) return
      const snapshot = await prepareMerchantThreadWindow(raw, read, current)
      if (!snapshot || !current()) return
      cache.set(key, snapshot, version)
      setMerchantChatListSearchThreads(snapshot.displayRows)
      setMerchantChatListSearchPagination(pagedReadPagination(snapshot))
      setStatusMessage(null)
    } catch (error) {
      if (!current()) return
      setMerchantChatListSearchPagination(cached ? pagedReadPagination(cached) :
        { nextOffset: 0, hasMore: true, isLoadingMore: false, error: 'Failed to search conversations.' })
      setStatusMessage(error instanceof Error ? error.message : 'Failed to search conversations.')
    } finally {
      if (current()) setMerchantChatListRefreshing(false)
    }
  }

  async function loadMoreMerchantChatThreadSearch(): Promise<void> {
    const query = merchantChatListSearchQuery.trim()

    if (!query) return
    if (merchantChatListSearchPagination.isLoadingMore || !merchantChatListSearchPagination.hasMore) return

    const requestSeq = merchantChatListSearchRequestSeqRef.current
    const paging = chatListPagingRef.current
    if (paging.searchMore === requestSeq || !merchantSession?.authUserId) return
    const cache = chatListReadCacheRef.current
    const version = cache.version()
    const key = showcaseReadKey(storeId, merchantSession.authUserId, 'thread-search', query.toLowerCase())
    const previous = cache.get(key)
    if (!previous) {
      await refreshMerchantChatListSearch(query, requestSeq)
      return
    }
    paging.searchMore = requestSeq
    const current = () => requestSeq === merchantChatListSearchRequestSeqRef.current &&
      chatListPagingRef.current === paging && cache.version() === version && cache.get(key) === previous
    setMerchantChatListSearchPagination(value => ({ ...value, isLoadingMore: true, error: null }))
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!current()) return
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const read = (offset: number) => searchMerchantThreadsFromChatRepository(
        `VM${Date.now()}_${storeId.slice(-4)}`, query, SHOWCASE_PAGE_SIZE.chatThreads, offset)
      const page = await read(previous.nextOffset)
      if (!current()) return
      const appended = pagedReadAppend(previous, page, SHOWCASE_PAGE_SIZE.chatThreads, row => row.conversationId)
      const snapshot = await prepareMerchantThreadWindow(appended, read, current, previous.displayRows.length + 1)
      if (!snapshot || !current()) return
      cache.set(key, snapshot, version)
      setMerchantChatListSearchThreads(snapshot.displayRows)
      setMerchantChatListSearchPagination(pagedReadPagination(snapshot))
    } catch (error) {
      if (!current()) return
      setMerchantChatListSearchPagination({ ...pagedReadPagination(previous), error: 'Failed to load more conversations.' })
      setStatusMessage(error instanceof Error ? error.message : 'Failed to load more search results.')
    } finally {
      if (paging.searchMore === requestSeq) paging.searchMore = null
    }
  }

  async function refreshMerchantChatListInternal(showRefreshing: boolean): Promise<void> {
    const paging = chatListPagingRef.current
    if (merchantChatListRefreshInFlightRef.current || paging.listMore) return
    merchantChatListRefreshInFlightRef.current = true
    const cache = chatListReadCacheRef.current
    const version = cache.version()
    const key = showcaseReadKey(storeId, merchantSession?.authUserId ?? null, 'threads')
    const cached = isAdminLoggedIn && merchantSession?.authUserId ? cache.get(key) : undefined
    const current = () => chatListPagingRef.current === paging && cache.version() === version &&
      !paging.listMore && cache.get(key) === cached
    if (cached) {
      setMerchantChatThreads(cached.displayRows)
      setMerchantChatListPagination(pagedReadPagination(cached))
    }
    if (showRefreshing && !cached) setMerchantChatListRefreshing(true)
    try {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()
      if (!current()) return
      if (!validSession) throw new Error(merchantSessionEnsureFailureMessage())
      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
      const traceId = `VM${Date.now()}_${storeId.slice(-4)}`
      await chatRepository.syncMerchantThreadMetaFromCloud(storeId, traceId)
      const full = showRefreshing || Date.now() - paging.lastFullAt >= 30000
      const read = (offset: number) => fetchMerchantThreadsFromChatRepository(traceId, SHOWCASE_PAGE_SIZE.chatThreads, offset)
      const raw = await refreshPagedHead(read, SHOWCASE_PAGE_SIZE.chatThreads, cached, row => row.conversationId, current, full)
      if (!raw || !current()) return
      const snapshot = await prepareMerchantThreadWindow(raw, read, current)
      if (!snapshot || !current()) return
      cache.set(key, snapshot, version)
      if (full || !cached) paging.lastFullAt = Date.now()
      setMerchantChatThreads(snapshot.displayRows)
      setMerchantChatListPagination(pagedReadPagination(snapshot))
      setStatusMessage(null)
    } catch (error) {
      if (chatListPagingRef.current !== paging || cache.version() !== version) return
      if (!cached && showRefreshing) setMerchantChatListPagination({
        nextOffset: 0, hasMore: true, isLoadingMore: false, error: 'Failed to load conversations.'
      })
      setStatusMessage(error instanceof Error ? error.message : 'refreshMerchantChatList failed')
    } finally {
      merchantChatListRefreshInFlightRef.current = false
      if (showRefreshing) setMerchantChatListRefreshing(false)
    }
  }

  async function refreshMerchantChatListSilently(): Promise<void> {
    await refreshMerchantChatListInternal(false)
  }

  async function refreshChatMessages(
    conversationIdInput = activeConversationId,
    allowOutsideChatScreens = false,
    acknowledgeVisibleConversation = false
  ): Promise<void> {
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return

    if (
      !allowOutsideChatScreens &&
      screen !== ShowcaseScreens.Chat &&
      screen !== ShowcaseScreens.ChatMedia &&
      screen !== ShowcaseScreens.ChatSearchResults
    ) {
      ndjcTrace('SKIP refreshChatMessages outside chat screens', {
        screen,
        conversationId
      })
      return
    }

    const loadSeq = ++chatMessageLoadSeqRef.current
    const role = currentChatRole()
    const traceId = `VM${Date.now()}_${conversationId.slice(-4)}`
    const effectiveClientId = role === 'merchant'
      ? resolveMerchantClientIdForConversation(conversationId)
      : clientId

    if (!effectiveClientId) {
      setChatStatusMessage(role === 'merchant'
        ? 'Conversation unavailable. Please reopen this customer chat.'
        : 'Conversation unavailable.'
      )
      return
    }

    if (role === 'merchant' && !isStillActiveChatTarget('merchant', conversationId)) {
      return
    }

    await chatRepository.syncConversationFromCloud({
      storeId,
      conversationId,
      perspectiveRole: role === 'merchant' ? 'merchant' : 'client',
      clientId: effectiveClientId,
      traceId
    })

    if (
      chatMessageLoadSeqRef.current !== loadSeq ||
      activeConversationIdRef.current.trim() !== conversationId ||
      currentChatRole() !== role
    ) {
      return
    }

    if (
      chatMessageLoadSeqRef.current !== loadSeq ||
      activeConversationIdRef.current.trim() !== conversationId ||
      currentChatRole() !== role
    ) {
      return
    }

    let localMessages = await chatRepository.listLocal(storeId, conversationId)
    const readScope = `${storeId}:${role}:${conversationId}`
    const incomingRole = role === 'merchant' ? 'client' : 'merchant'
    if (currentScreenRef.current === ShowcaseScreens.Chat && document.visibilityState === 'visible' &&
        isStillActiveChatTarget(role, conversationId) &&
        (chatReadScopeRef.current !== readScope || localMessages.some(m => m.role === incomingRole && !m.isRead))) {
      const read = await chatRepository.markConversationRead({
        storeId, conversationId, clientId: effectiveClientId, asMerchant: role === 'merchant'
      }).catch(() => false)
      if (read) {
        chatListReadCacheRef.current.clear()
        if (currentScreenRef.current === ShowcaseScreens.Chat && document.visibilityState === 'visible' &&
            isStillActiveChatTarget(role, conversationId)) {
          chatReadScopeRef.current = readScope
          if (role === 'merchant') {
            setMerchantChatThreads(current => current.map(thread => thread.conversationId === conversationId
              ? { ...thread, unreadCount: 0 } : thread))
            void refreshMerchantChatListSilently()
          } else setChatEntryDotVisible(false)
        }
        localMessages = await chatRepository.listLocal(storeId, conversationId)
      }
    }
    const messages = localMessages.map(chatEntityToCloudMessage)

    if (
      chatMessageLoadSeqRef.current !== loadSeq ||
      activeConversationIdRef.current.trim() !== conversationId ||
      currentChatRole() !== role
    ) {
      return
    }

    const activeWindow = chatMessageWindowRef.current
    const activePagination = chatMessagesPaginationRef.current

    if (activeWindow.mode === 'aroundMessage') {
      setChatMessageWindow(currentWindow => ({
        ...currentWindow,
        hasOlder: currentWindow.hasOlder,
        hasNewer: currentWindow.hasNewer || messages.some(message =>
          message.conversationId === conversationId && Number(message.createdAt || 0) > Number(currentWindow.newestTimeMs || 0)
        ),
        isLoadingOlder: false,
        isLoadingNewer: false,
        oldestTimeMs: currentWindow.oldestTimeMs,
        newestTimeMs: currentWindow.newestTimeMs
      }))
    } else {
      setChatMessages(current => {
        const nextMessages = mergeChatMessagesForConversation(
          current,
          conversationId,
          messages
        )

        const bounds = getChatMessageWindowBounds(nextMessages)

        setChatMessageWindow({
          mode: 'latest',
          anchorMessageId: null,
          hasOlder: activePagination.hasMore,
          hasNewer: false,
          isLoadingOlder: false,
          isLoadingNewer: false,
          oldestTimeMs: bounds.oldestTimeMs,
          newestTimeMs: bounds.newestTimeMs
        })

        return nextMessages
      })
    }

    if (screen !== ShowcaseScreens.ChatMedia && activeWindow.mode !== 'aroundMessage') {
      const latestMediaItems = buildChatMessageMediaItems(messages, conversationId)

      setChatMediaItems(current => mergeChatMediaItems(current, latestMediaItems))
    }

    if (role === 'merchant') {
      const unreadCount = await chatRepository.countUnreadForMerchantConversation(
        storeId,
        conversationId,
        traceId
      )

      if (
        chatMessageLoadSeqRef.current !== loadSeq ||
        !isStillActiveChatTarget('merchant', conversationId)
      ) {
        return
      }

      setMerchantChatThreads(current => current.map(thread => {
        if (thread.conversationId !== conversationId) return thread

        return {
          ...thread,
          unreadCount
        }
      }))

      return
    }

    const unreadCount = await chatRepository.countUnreadForUserEntry(storeId, conversationId)

    setChatEntryDotVisible(
      screen === ShowcaseScreens.Chat
        ? false
        : unreadCount > 0
    )
  }

  async function loadOlderChatMessages(): Promise<void> {
    const conversationId = activeConversationIdRef.current.trim()
    const activeWindow = chatMessageWindowRef.current
    const activePagination = chatMessagesPaginationRef.current

    if (
      !conversationId ||
      activeWindow.isLoadingOlder ||
      activePagination.isLoadingMore ||
      !activeWindow.hasOlder
    ) {
      return
    }

    const windowBounds = getChatMessageWindowBounds(chatMessages)
    const beforeTimeMs = Number(activeWindow.oldestTimeMs || windowBounds.oldestTimeMs || 0)

    if (!Number.isFinite(beforeTimeMs) || beforeTimeMs <= 0) {
      setChatMessageWindow(current => {
        const nextState = {
          ...current,
          hasOlder: false,
          isLoadingOlder: false
        }

        chatMessageWindowRef.current = nextState
        return nextState
      })

      setChatMessagesPagination(current => {
        const nextState = {
          ...current,
          hasMore: false,
          isLoadingMore: false
        }

        chatMessagesPaginationRef.current = nextState
        return nextState
      })

      return
    }

    const limit = SHOWCASE_PAGE_SIZE.chatMessages

    setChatMessagesPagination(current => {
      const nextState = {
        nextOffset: current.nextOffset,
        hasMore: current.hasMore,
        isLoadingMore: true
      }

      chatMessagesPaginationRef.current = nextState
      return nextState
    })

    setChatMessageWindow(current => {
      const nextState = {
        ...current,
        isLoadingOlder: true
      }

      chatMessageWindowRef.current = nextState
      return nextState
    })

    const role = currentChatRole()
    try {
      const traceId = `VM${Date.now()}_${conversationId.slice(-4)}`
      const effectiveClientId = role === 'merchant'
        ? resolveMerchantClientIdForConversation(conversationId)
        : clientId

      if (!effectiveClientId) {
        setChatStatusMessage('Conversation unavailable. Please reopen this customer chat.')
        return
      }

      if (role === 'merchant' && !isStillActiveChatTarget('merchant', conversationId)) {
        return
      }

      const cursorMessage = chatMessages
        .filter(message => message.conversationId === conversationId && Number(message.createdAt) === beforeTimeMs)
        .sort((a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0)[0]
      const nextLocalMessages = await chatRepository.listOlderMessagesBeforeTime({
        storeId,
        conversationId,
        beforeTimeMs,
        cursorId: cursorMessage?.id,
        perspectiveRole: role === 'merchant' ? 'merchant' : 'client',
        clientId: effectiveClientId,
        limit,
        traceId
      })

      if (!isStillActiveChatTarget(role, conversationId)) return

      const nextMessages = nextLocalMessages.map(chatEntityToCloudMessage)

      setChatMessages(current => {
        const page = mergeChatHistoryPage(current, conversationId, nextMessages, 'older')
        const mergedMessages = page.messages
        const bounds = getChatMessageWindowBounds(mergedMessages)

        setChatMessageWindow(currentWindow => {
          const nextState = {
            ...currentWindow,
            mode: mergedMessages.length >= CHAT_LATEST_WINDOW_MAX_MESSAGES ? 'aroundMessage' : currentWindow.mode,
            anchorMessageId: currentWindow.anchorMessageId || mergedMessages[0]?.id || null,
            hasNewer: currentWindow.hasNewer || page.trimmed || mergedMessages.length >= CHAT_LATEST_WINDOW_MAX_MESSAGES,
            hasOlder: nextLocalMessages.length >= limit,
            isLoadingOlder: false,
            oldestTimeMs: bounds.oldestTimeMs,
            newestTimeMs: bounds.newestTimeMs
          }

          chatMessageWindowRef.current = nextState
          return nextState
        })

        return mergedMessages
      })

      setChatMessagesPagination(current => {
        const nextState = {
          nextOffset: current.nextOffset + nextLocalMessages.length,
          hasMore: nextLocalMessages.length >= limit,
          isLoadingMore: false
        }

        chatMessagesPaginationRef.current = nextState
        return nextState
      })
    } catch (error) {
      if (!isStillActiveChatTarget(role, conversationId)) return
      setChatMessagesPagination(current => {
        const nextState = {
          nextOffset: current.nextOffset,
          hasMore: current.hasMore,
          isLoadingMore: false
        }

        chatMessagesPaginationRef.current = nextState
        return nextState
      })

      setChatMessageWindow(current => {
        const nextState = {
          ...current,
          isLoadingOlder: false
        }

        chatMessageWindowRef.current = nextState
        return nextState
      })

      setChatStatusMessage(error instanceof Error ? error.message : 'Failed to load earlier messages.')
    }
  }

  async function loadNewerChatMessages(): Promise<void> {
    const conversationId = activeConversationIdRef.current.trim()
    const activeWindow = chatMessageWindowRef.current

    if (
      !conversationId ||
      activeWindow.mode !== 'aroundMessage' ||
      !activeWindow.hasNewer ||
      activeWindow.isLoadingNewer
    ) {
      return
    }

    const afterTimeMs = Number(activeWindow.newestTimeMs || 0)
    if (!Number.isFinite(afterTimeMs) || afterTimeMs <= 0) return

    const limit = SHOWCASE_PAGE_SIZE.chatMessages

    setChatMessageWindow(current => {
      const nextState = {
        ...current,
        isLoadingNewer: true
      }

      chatMessageWindowRef.current = nextState
      return nextState
    })

    const role = currentChatRole()
    try {
      const traceId = `VM${Date.now()}_${conversationId.slice(-4)}`
      const effectiveClientId = role === 'merchant'
        ? resolveMerchantClientIdForConversation(conversationId)
        : clientId

      if (!effectiveClientId) {
        setChatStatusMessage('Conversation unavailable. Please reopen this customer chat.')
        return
      }

      if (role === 'merchant' && !isStillActiveChatTarget('merchant', conversationId)) {
        return
      }

      const cursorMessage = chatMessages
        .filter(message => message.conversationId === conversationId && Number(message.createdAt) === afterTimeMs)
        .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)[0]
      const nextLocalMessages = await chatRepository.listNewerMessagesAfterTime({
        storeId,
        conversationId,
        afterTimeMs,
        cursorId: cursorMessage?.id,
        perspectiveRole: role === 'merchant' ? 'merchant' : 'client',
        clientId: effectiveClientId,
        limit,
        traceId
      })

      if (!isStillActiveChatTarget(role, conversationId)) return

      const nextMessages = nextLocalMessages.map(chatEntityToCloudMessage)

      setChatMessages(current => {
        const page = mergeChatHistoryPage(current, conversationId, nextMessages, 'newer')
        const mergedMessages = page.messages
        const bounds = getChatMessageWindowBounds(mergedMessages)

        setChatMessageWindow(currentWindow => {
          const nextState = {
            ...currentWindow,
            hasOlder: currentWindow.hasOlder || page.trimmed,
            anchorMessageId: mergedMessages[mergedMessages.length - 1]?.id || currentWindow.anchorMessageId,
            hasNewer: nextLocalMessages.length >= limit,
            isLoadingNewer: false,
            oldestTimeMs: bounds.oldestTimeMs,
            newestTimeMs: bounds.newestTimeMs
          }

          chatMessageWindowRef.current = nextState
          return nextState
        })

        return mergedMessages
      })
    } catch (error) {
      if (!isStillActiveChatTarget(role, conversationId)) return
      setChatMessageWindow(current => {
        const nextState = {
          ...current,
          isLoadingNewer: false
        }

        chatMessageWindowRef.current = nextState
        return nextState
      })
      setChatStatusMessage(error instanceof Error ? error.message : 'Failed to load newer messages.')
    }
  }

  async function retryChat(): Promise<void> {
    await retryChatMessage('')
  }

  async function retryChatMessage(messageIdInput: string): Promise<void> {
    const messageId = String(messageIdInput || '').trim()

    if (guardOfflineWriteOperation()) {
      setChatStatusMessage('You are offline. Please reconnect and try again.')
      return
    }

    if (!messageId) {
      await syncChat()

      if (chatStatusMessage) {
        setChatStatusMessage(null)
      }

      return
    }

    const conversationId = activeConversationIdRef.current.trim()
    if (!conversationId || chatIsSending || chatIsOpeningRef.current) return

    const role = currentChatRole()
    const entity = await chatRepository.findLocalMessageById(storeId, messageId)
    if (!entity || entity.conversationId !== conversationId || entity.status !== 'failed') return
    if (!isStillActiveChatTarget(role, conversationId)) return

    setChatIsSending(true)
    setChatStatusMessage(null)
    setChatMessages(current => current.map(message => {
      if (message.id !== messageId) return message

      return {
        ...message,
        localStatus: 'sending'
      }
    }))

    try {
      const traceId = `VM${Date.now()}_${conversationId.slice(-4)}`
      const ok = await chatRepository.retryMessageToCloud(storeId, messageId, traceId)

      if (ok) {
        const senderRole = role === 'merchant' ? 'merchant' : 'user'
        await repository.dispatchChatPush({
          storeId,
          conversationId,
          messageId,
          title: await resolveChatPushSenderName(senderRole, conversationId),
          body: '',
          senderRole,
          targetAudience: role === 'merchant' ? 'chat_client' : 'chat_merchant',
          openAs: role === 'merchant' ? 'client' : 'merchant',
          targetClientId: entity.clientId,
          senderClientId: role === 'merchant' ? null : entity.clientId
        })
      }

      if (!isStillActiveChatTarget(role, conversationId)) return
      await mergeLatestLocalChatMessages(conversationId)
      if (!ok) {
        setChatStatusMessage('Message send failed.')
        return
      }

      // A failed text send keeps its draft. Clear it after a successful retry
      // only if the user has not started a different draft.
      const retriedText = extractPlainTextFromChatText(entity.text)
      if (retriedText && !chatDraftImageUrls.length && !chatPendingProduct && !chatPendingAppointment &&
          extractPlainTextFromChatText(chatDraft) === retriedText) {
        const clearPlan = buildChatDraftClearPlan()
        setChatDraft(clearPlan.draftText)
        setChatQuotedMessageId(clearPlan.quoteMessageId)
        updateChatDraftPersistence(clearPlan.draftText, clearPlan.draftImageUris,
          clearPlan.pendingProduct, clearPlan.quoteMessageId)
      }

      await syncChat()
      await refreshChatEntryDotOnce()
    } catch (error) {
      setChatMessages(current => current.map(message => {
        if (message.id !== messageId) return message

        return {
          ...message,
          localStatus: 'failed'
        }
      }))
      setChatStatusMessage(normalizeChatSendErrorMessage(error))
    } finally {
      setChatIsSending(false)
    }
  }

  async function sendChatMessage(): Promise<void> {
    chatListReadCacheRef.current.clear()
    chatSearchReadCacheRef.current.clear()
  if (chatIsSending || chatIsOpeningRef.current) return

  const rawBody = chatDraft.trim()
  const draftImageUploadPlan = buildChatDraftImageUploadPlan({
    draftImageUris: chatDraftImageUrls,
    createImageMessageId: () => createId('chat_img')
  })
  const quotePreview = buildChatQuotePreviewForSend(chatQuotedMessageId)

  if (!rawBody && !draftImageUploadPlan.length) return

  if (guardOfflineWriteOperation()) {
    setChatStatusMessage('You are offline. Please reconnect and try again.')
    return
  }

  setChatIsSending(true)
  setChatStatusMessage(null)

  const temporaryUploads: string[] = []
  let insertionStarted = false
  let uploadTarget: { clientId: string; asMerchant: boolean } | null = null
  try {
    const conversation = await ensureActiveConversation()
    if (!conversation) {
      throw new Error('Conversation unavailable.')
    }

    const now = Date.now()
    const traceId = `VM${now}_${conversation.id.slice(-4)}`
    const messageClientId = conversation.clientId || clientId
    const senderRoleForEntity = currentChatRole()
    uploadTarget = { clientId: messageClientId, asMerchant: senderRoleForEntity === 'merchant' }
    const uploadedImages: UploadedShowcaseImage[] = []

    for (const item of draftImageUploadPlan) {
      const uploadedImage = await uploadChatDraftImageForSend({
        sourceUrl: item.sourceUrl,
        needsUpload: item.needsUpload,
        conversation,
        index: item.index,
        messageId: item.messageId,
        traceId,
        onUploaded: url => temporaryUploads.push(url)
      })

      uploadedImages.push(uploadedImage)
    }

    const uploadedImageUrls = uploadedImages
      .map(item => item.url.trim())
      .filter(Boolean)

    const uploadedImageVariants = uploadedImages
      .map(item => item.variants)
      .filter((item): item is ShowcaseImageVariants => item !== null)

    const sendPlan = buildChatMessageSendPlan({
      rawBody,
      uploadedImageUris: uploadedImageUrls,
      uploadedImageVariants,
      quoteMessageId: chatQuotedMessageId,
      quotePreview,
      conversationId: conversation.id,
      storeId,
      clientId: messageClientId,
      senderRole: senderRoleForEntity === 'merchant' ? 'merchant' : 'client',
      now,
      createMessageId: () => createId('msg')
    })

    if (!sendPlan) return

    if (isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
      setChatMessages(current => mergeChatMessagesForConversation(
      current,
      conversation.id,
      sendPlan.entities.map(entity => chatEntityToCloudMessage(entity))
    ))
      triggerChatScrollToBottomForOwnSend()
    }

    const results: boolean[] = []

    insertionStarted = true
    for (const entity of sendPlan.entities) {
      const ok = await chatRepository.insertMessageToCloud(
        entity,
        traceId
      )

      results.push(ok)
    }

    const operationResult = buildChatSendOperationResult({
      sendPlan,
      results
    })

    if (operationResult.shouldFail) {
      throw new Error('Message send failed.')
    }

    draftImageUploadPlan.forEach(item => {
      deleteAppOwnedLocalFileUri(storeId, item.sourceUrl)
    })

    if (operationResult.shouldClearDraft && isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
      const clearPlan = buildChatDraftClearPlan()

      setChatDraft(clearPlan.draftText)
      setChatDraftImageUrls(clearPlan.draftImageUris)
      setChatPendingProduct(clearPlan.pendingProduct)
      setChatQuotedMessageId(clearPlan.quoteMessageId)
      updateChatDraftPersistence(
        clearPlan.draftText,
        clearPlan.draftImageUris,
        clearPlan.pendingProduct,
        clearPlan.quoteMessageId
      )
    }

    if (isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
      await mergeLatestLocalChatMessages(conversation.id)
      triggerChatScrollToBottomForOwnSend()
      if (operationResult.failedCount) setChatStatusMessage('Some messages failed. Retry the failed messages.')
    }

    if (currentChatRole() !== 'merchant') {
      void registerChatClientPushDevice(conversation.id, 'client-chat-message-sent', true)
    }

    const senderRole = senderRoleForEntity
    const targetAudience = senderRole === 'merchant' ? 'chat_client' : 'chat_merchant'
    const openAs = senderRole === 'merchant' ? 'client' : 'merchant'
    const targetClientId = conversation.clientId || clientId
    const senderClientId = senderRole === 'merchant' ? null : targetClientId

    const chatPushOk = await repository.dispatchChatPush({
      storeId,
      conversationId: conversation.id,
      messageId: sendPlan.entities[results.findIndex(Boolean)].id,
      title: await resolveChatPushSenderName(senderRole, conversation.id),
      body: operationResult.pushBody,
      senderRole,
      targetAudience,
      openAs,
      targetClientId,
      senderClientId
    })

    if (!chatPushOk) {
    }

    await syncChat()
    await refreshChatEntryDotOnce()
  } catch (error) {
    // A failed or lost insert response may still have committed. Never delete after an insert attempt.
    if (!insertionStarted && uploadTarget) {
      const target = uploadTarget
      await Promise.allSettled(temporaryUploads.map(url =>
        chatRepository.removeUnsentChatUpload(url, storeId, target.clientId, target.asMerchant)
      ))
    }
    setChatStatusMessage(normalizeChatSendErrorMessage(error))

    if (activeConversationId.trim()) {
      await mergeLatestLocalChatMessages(activeConversationId)
    }
  } finally {
    setChatIsSending(false)
  }
}

  async function openMerchantThread(conversationIdInput: string, titleInput?: string): Promise<void> {
    chatListReadCacheRef.current.clear()
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return

    const restoreSeq = beginChatRestoreTask()
    const thread = merchantChatThreads.find(item => item.conversationId === conversationId) || null
    const threadTitle = titleInput?.trim() || thread?.title || 'Chat'
    const resolvedClientId = thread?.clientId || extractClientIdFromConversationId(conversationId)

    if (!resolvedClientId) {
      setChatStatusMessage('Conversation unavailable. Please reopen this customer chat.')
      return
    }

    let validSession: MerchantAuthSession | null = null

    if (!isOffline) {
      validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)
    }

    if (!isCurrentChatRestoreTask(restoreSeq)) {
      return
    }

    chatBackTargetRef.current = ShowcaseScreens.MerchantChatList
    snapshotCurrentChatContext()

    stopChatPolling()
    stopChatDbObserve()
    stopMerchantChatListPolling()
    stopMerchantChatListDbObserve()

    setChatMode('Merchant')
    resetChatTransientStateForConversation(conversationId)

    activeConversationIdRef.current = conversationId
    setActiveConversationId(conversationId)
    setRuntimeActiveConversationId(conversationId)
    setRuntimeChatVisible(true)
    setActiveConversation({
      id: conversationId,
      storeId,
      clientId: resolvedClientId,
      merchantAuthUserId: validSession?.authUserId || null,
      customerName: threadTitle,
      customerContact: thread?.clientId || resolvedClientId,
      customerSeq: Number(thread?.customerSeq || 0) > 0 ? Math.trunc(Number(thread?.customerSeq)) : null,
      createdAt: null,
      updatedAt: thread?.lastMessageAt || null
    })

    setPreviousScreen(ShowcaseScreens.MerchantChatList)
    setChatStatusMessage(
      isOffline
        ? 'You are offline. Viewing cached messages.'
        : null
    )
    setScreen(ShowcaseScreens.Chat)

    const showedLocalMessages = await applyLocalChatMessagesFirst(conversationId)

    if (!isCurrentChatRestoreTask(restoreSeq) || !isStillActiveChatTarget('merchant', conversationId)) {
      return
    }

    if (!isOffline) {
      if (showedLocalMessages) {
        void refreshChatMessages(conversationId, true, true)
      } else {
        await refreshChatMessages(conversationId, true, true)
      }

      await refreshChatEntryDotOnce()
      await syncChat()

      startChatDbObserve()
      startChatPolling()
      void refreshMerchantChatListSilently()
    }
  }

  async function refreshMerchantThreads(): Promise<void> {
    setMerchantChatListRefreshing(true)

    try {
      const traceId = `VM${Date.now()}_${storeId.slice(-4)}`

      await chatRepository.syncMerchantThreadMetaFromCloud(
        storeId,
        traceId
      )

      const threads = await fetchMerchantThreadsFromChatRepository(
        traceId,
        SHOWCASE_PAGE_SIZE.chatThreads,
        0
      )
      const nextThreads = await buildMerchantThreadsWithLocalMeta(threads)

      setMerchantChatThreads(current => mergeMerchantThreadSummariesByConversationId(
        current,
        nextThreads
      ))
      showSnackbar('Threads refreshed.')
    } finally {
      setMerchantChatListRefreshing(false)
    }
  }

  async function deleteMerchantThread(conversationIdInput: string): Promise<void> {
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return

    await chatRepository.archiveThread(storeId, conversationId)
    chatListReadCacheRef.current.clear()
    chatSearchReadCacheRef.current.clear()

    setMerchantChatThreads(current => removeMerchantThread({
      threads: current,
      conversationId
    }))

    const resetPlan = buildMerchantThreadDeleteResetPlan({
      deletedConversationId: conversationId,
      activeConversationId,
      fallbackConversationId: repository.buildConversationId(storeId, clientId)
    })

    if (resetPlan.shouldResetActiveChat) {
      setActiveConversation(null)
      setChatMessages([])
      setChatSelectedMessageIds([])
      setChatFindResultIds([])
      setChatFocusedMessageId(null)
      setChatMediaItems([])
      setChatMediaPreviewUrls([])
      setChatMediaPreviewIndex(0)
      setChatDraft('')
      setChatDraftImageUrls([])
      setChatPendingProduct(null)
      setChatQuotedMessageId(null)
      setActiveConversationId(resetPlan.nextActiveConversationId)
      setRuntimeActiveConversationId(resetPlan.nextRuntimeActiveConversationId)
      setRuntimeChatVisible(resetPlan.runtimeChatVisible)
    }

    await refreshMerchantChatListSilently()
  }

  async function toggleMerchantThreadPin(conversationIdInput: string, pinned: boolean): Promise<void> {
    const conversationId = conversationIdInput.trim()
    if (!conversationId) return

    const nextPinned = Boolean(pinned)

    await chatRepository.setThreadPinned(storeId, conversationId, nextPinned)
    chatListReadCacheRef.current.clear()

    let shouldSyncActiveChat = false
    let nextChatPinned = nextPinned

    setMerchantChatThreads(current => {
      const operationResult = buildMerchantThreadPinOperationResult({
        threads: current,
        conversationId,
        pinned: nextPinned,
        activeConversationId
      })

      shouldSyncActiveChat = operationResult.shouldSyncActiveChat
      nextChatPinned = operationResult.nextChatPinned

      return operationResult.nextThreads
    })

    await refreshMerchantChatListSilently()

    if (shouldSyncActiveChat) {
      setChatPinned(nextChatPinned)
      await syncChat()
    }
  }

  async function renameMerchantThread(conversationIdInput: string, titleInput: string): Promise<void> {
    const conversationId = conversationIdInput.trim()
    const title = titleInput.trim()

    if (!conversationId || !title) return

    await chatRepository.setThreadAlias(storeId, conversationId, title)
    chatListReadCacheRef.current.clear()
    chatSearchReadCacheRef.current.clear()

    let shouldUpdateActiveConversation = false
    let nextActiveCustomerName = title

    setMerchantChatThreads(current => {
      const operationResult = buildMerchantThreadAliasOperationResult({
        threads: current,
        conversationId,
        title,
        activeConversationId
      })

      shouldUpdateActiveConversation = operationResult.shouldUpdateActiveConversation
      nextActiveCustomerName = operationResult.nextActiveCustomerName

      return operationResult.nextThreads
    })

    if (shouldUpdateActiveConversation && activeConversation) {
      setActiveConversation({
        ...activeConversation,
        customerName: nextActiveCustomerName
      })

      await syncChat()
    }

    await refreshMerchantChatListSilently()
  }

  function openChatSearchResults(): void {
    const sourceScreen = screen || ShowcaseScreens.Chat

    chatSearchQueryBeforeOpenRef.current = ''
    chatSearchBackTargetRef.current = sourceScreen
    chatBackTargetBeforeSearchRef.current = chatBackTargetRef.current || ShowcaseScreens.Chat
    chatSearchScopeRef.current = sourceScreen === ShowcaseScreens.Chat
      ? 'InConversation'
      : 'InExistingThreads'

    const domainState = openFindInDomain({
      ...closeFindInDomain(buildCurrentChatDomainState()),
      findQuery: '',
      findMatchIds: [],
      findFocusedId: null,
      scrollToMessageId: null,
      flashMessageId: null
    })

    chatSearchLoadSeqRef.current += 1
    applyChatDomainInteractionState(domainState)
    setChatSearchResults([])
    setChatSearchPagination({
      nextOffset: 0,
      hasMore: false,
      isLoadingMore: false
    })
    setPreviousScreen(sourceScreen)
    setScreen(ShowcaseScreens.ChatSearchResults)
    void syncChat()
  }

  async function sendChat(): Promise<void> {
    if (chatPendingAppointment) {
      await sendPendingAppointmentShare()
      return
    }

    if (chatPendingProduct) {
      await sendPendingProductShare()
      return
    }

    await sendChatMessage()
  }

  async function sendChatAsClient(): Promise<void> {
    const previousMode = chatModeRef.current

    setChatMode('Client')

    try {
      if (chatPendingAppointment) {
        await sendPendingAppointmentShare()
      } else if (chatPendingProduct) {
        await sendPendingProductShare()
      } else {
        await sendChatMessage()
      }
    } finally {
      setChatMode(previousMode)
    }
  }

  async function sendPendingProductShare(): Promise<void> {
    if (chatIsSending || chatIsOpeningRef.current) return

    const product = chatPendingProduct
    if (!product) return

    if (guardOfflineWriteOperation()) {
      setChatStatusMessage('You are offline. Please reconnect and try again.')
      return
    }

    setChatIsSending(true)
    setChatStatusMessage(null)

    try {
      const conversation = await ensureActiveConversation()
      if (!conversation) {
        throw new Error('Conversation unavailable.')
      }

      const now = Date.now()
      const traceId = `VM${now}_${conversation.id.slice(-4)}`
      const messageClientId = conversation.clientId || clientId
      const senderRoleForEntity = currentChatRole()
      const sendPlan = buildPendingProductShareSendPlan({
        product,
        conversationId: conversation.id,
        storeId,
        clientId: messageClientId,
        senderRole: senderRoleForEntity === 'merchant' ? 'merchant' : 'client',
        now,
        createMessageId: () => createId('msg')
      })

      if (!sendPlan) return

      if (isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
      setChatMessages(current => mergeChatMessagesForConversation(
        current,
        conversation.id,
        sendPlan.entities.map(entity => chatEntityToCloudMessage(entity))
      ))
        triggerChatScrollToBottomForOwnSend()
      }

      const results: boolean[] = []

      for (const entity of sendPlan.entities) {
        const ok = await chatRepository.insertMessageToCloud(entity, traceId)
        results.push(ok)
      }

      const operationResult = buildChatSendOperationResult({
        sendPlan,
        results
      })

      if (operationResult.shouldFail) {
        throw new Error('Message send failed.')
      }

      if (operationResult.shouldClearDraft && isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
        const clearPlan = buildChatDraftClearPlan()

        setChatDraft(clearPlan.draftText)
        setChatDraftImageUrls(clearPlan.draftImageUris)
        setChatPendingProduct(clearPlan.pendingProduct)
        setChatPendingAppointment(clearPlan.pendingAppointment)
        setChatQuotedMessageId(clearPlan.quoteMessageId)
        updateChatDraftPersistence(
          clearPlan.draftText,
          clearPlan.draftImageUris,
          clearPlan.pendingProduct,
          clearPlan.quoteMessageId,
          clearPlan.pendingAppointment
        )
      }

      await mergeLatestLocalChatMessages(conversation.id)
      triggerChatScrollToBottomForOwnSend()

      const senderRole = senderRoleForEntity
      const targetAudience = senderRole === 'merchant' ? 'chat_client' : 'chat_merchant'
      const openAs = senderRole === 'merchant' ? 'client' : 'merchant'
      const targetClientId = conversation.clientId || clientId
      const senderClientId = senderRole === 'merchant' ? null : targetClientId

      const chatPushOk = await repository.dispatchChatPush({
        storeId,
        conversationId: conversation.id,
        messageId: sendPlan.entities[results.findIndex(Boolean)].id,
        title: await resolveChatPushSenderName(senderRole, conversation.id),
        body: operationResult.pushBody,
        senderRole,
        targetAudience,
        openAs,
        targetClientId,
        senderClientId
      })

      if (!chatPushOk) {
      }

      await syncChat()
      await refreshChatEntryDotOnce()
    } catch (error) {
      setChatStatusMessage(normalizeChatSendErrorMessage(error))

      if (activeConversationId.trim()) {
        await mergeLatestLocalChatMessages(activeConversationId)
      }
    } finally {
      setChatIsSending(false)
    }
  }

  async function sendPendingAppointmentShare(): Promise<void> {
    if (chatIsSending || chatIsOpeningRef.current) return

    const appointment = chatPendingAppointment
    if (!appointment) return

    if (guardOfflineWriteOperation()) {
      setChatStatusMessage('You are offline. Please reconnect and try again.')
      return
    }

    setChatIsSending(true)
    setChatStatusMessage(null)

    try {
      const conversation = await ensureActiveConversation()
      if (!conversation) {
        throw new Error('Conversation unavailable.')
      }

      const now = Date.now()
      const traceId = `VM${now}_${conversation.id.slice(-4)}`
      const messageClientId = conversation.clientId || clientId
      const senderRoleForEntity = currentChatRole()
      const sendPlan = buildPendingAppointmentShareSendPlan({
        appointment,
        conversationId: conversation.id,
        storeId,
        clientId: messageClientId,
        senderRole: senderRoleForEntity === 'merchant' ? 'merchant' : 'client',
        now,
        createMessageId: () => createId('msg')
      })

      if (!sendPlan) return

      if (isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
      setChatMessages(current => mergeChatMessagesForConversation(
        current,
        conversation.id,
        sendPlan.entities.map(entity => chatEntityToCloudMessage(entity))
      ))
        triggerChatScrollToBottomForOwnSend()
      }

      const results: boolean[] = []

      for (const entity of sendPlan.entities) {
        const ok = await chatRepository.insertMessageToCloud(entity, traceId)
        results.push(ok)
      }

      const operationResult = buildChatSendOperationResult({
        sendPlan,
        results
      })

      if (operationResult.shouldFail) {
        throw new Error('Message send failed.')
      }

      if (operationResult.shouldClearDraft && isStillActiveChatTarget(senderRoleForEntity, conversation.id)) {
        const clearPlan = buildChatDraftClearPlan()

        setChatDraft(clearPlan.draftText)
        setChatDraftImageUrls(clearPlan.draftImageUris)
        setChatPendingProduct(clearPlan.pendingProduct)
        setChatPendingAppointment(clearPlan.pendingAppointment)
        setChatQuotedMessageId(clearPlan.quoteMessageId)
        updateChatDraftPersistence(
          clearPlan.draftText,
          clearPlan.draftImageUris,
          clearPlan.pendingProduct,
          clearPlan.quoteMessageId,
          clearPlan.pendingAppointment
        )
      }

      await mergeLatestLocalChatMessages(conversation.id)
      triggerChatScrollToBottomForOwnSend()

      const senderRole = senderRoleForEntity
      const targetAudience = senderRole === 'merchant' ? 'chat_client' : 'chat_merchant'
      const openAs = senderRole === 'merchant' ? 'client' : 'merchant'
      const targetClientId = conversation.clientId || clientId
      const senderClientId = senderRole === 'merchant' ? null : targetClientId

      const chatPushOk = await repository.dispatchChatPush({
        storeId,
        conversationId: conversation.id,
        messageId: sendPlan.entities[results.findIndex(Boolean)].id,
        title: await resolveChatPushSenderName(senderRole, conversation.id),
        body: operationResult.pushBody,
        senderRole,
        targetAudience,
        openAs,
        targetClientId,
        senderClientId
      })

      if (!chatPushOk) {
      }

      await syncChat()
      await refreshChatEntryDotOnce()
    } catch (error) {
      setChatStatusMessage(normalizeChatSendErrorMessage(error))

      if (activeConversationId.trim()) {
        await mergeLatestLocalChatMessages(activeConversationId)
      }
    } finally {
      setChatIsSending(false)
    }
  }

  async function rebuildChatSearchResultsForQuery(valueInput: string): Promise<void> {
    const query = valueInput.trim()
    const queryLower = query.toLowerCase()
    const loadSeq = ++chatSearchLoadSeqRef.current
    const limit = SHOWCASE_PAGE_SIZE.chatSearchResults
    const cache = chatSearchReadCacheRef.current
    const version = cache.version()
    const key = showcaseReadKey(storeId, currentChatPerspectiveRole(), clientId,
      merchantSession?.authUserId ?? null, chatSearchScopeRef.current, activeConversationId, queryLower)
    const cached = cache.get(key)
    setChatSearchResults(cached ?? [])

    if (!queryLower) {
      setChatSearchResults([])
      setChatSearchPagination({
        nextOffset: 0,
        hasMore: false,
        isLoadingMore: false
      })
      return
    }

    setChatSearchPagination({
      nextOffset: 0,
      hasMore: true,
      isLoadingMore: true
    })

    try {
      if (chatSearchScopeRef.current === 'InConversation') {
        const conversationId = String(activeConversationId || '').trim()

        if (!conversationId) {
          if (chatSearchLoadSeqRef.current !== loadSeq) return

          setChatSearchResults([])
          setChatSearchPagination({
            nextOffset: 0,
            hasMore: false,
            isLoadingMore: false
          })
          return
        }

        const localResults = await chatRepository.searchLocalMessagesByConversationKeyword(
          storeId,
          conversationId,
          query,
          limit
        )

        if (chatSearchLoadSeqRef.current !== loadSeq) return

        const localUiResults = localResults.map(buildChatSearchResultFromEntity)
        if (cached === undefined) setChatSearchResults(localUiResults)

        const effectiveRole = currentChatPerspectiveRole()

        if (effectiveRole === 'merchant') {
          const validSession = await ensureValidMerchantSessionLoadedForCloud()

          if (!validSession) {
            if (chatSearchLoadSeqRef.current !== loadSeq) return

            setChatSearchPagination({
              nextOffset: 0,
              hasMore: false,
              isLoadingMore: false
            })
            setStatusMessage(merchantSessionEnsureFailureMessage())
            showSnackbar(merchantSessionEnsureSnackbarMessage())
            return
          }

          setStoreMerchantSessionFromAuthSession(validSession)
          bindMerchantSessionToRepository(repository)
        }

        const traceId = `VM${Date.now()}_${storeId.slice(-4)}`
        const effectiveClientId = effectiveRole === 'merchant'
          ? activeConversation?.clientId || merchantChatThreads.find(thread => thread.conversationId === conversationId)?.clientId || clientId
          : clientId

        const cloudResults = await chatRepository.searchCloudMessagesByConversationKeyword({
          storeId,
          conversationId,
          keyword: query,
          perspectiveRole: effectiveRole,
          clientId: effectiveClientId,
          limit,
          offset: 0,
          traceId
        })

        if (chatSearchLoadSeqRef.current !== loadSeq) return

        const cloudUiResults = cloudResults.map(buildChatSearchResultFromEntity)

        const results = mergeChatSearchResults(localUiResults, cloudUiResults)
        cache.set(key, results, version)
        setChatSearchResults(results)
        setChatSearchPagination({
          nextOffset: limit,
          hasMore: cloudResults.length >= limit,
          isLoadingMore: false
        })
        return
      }

      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        if (chatSearchLoadSeqRef.current !== loadSeq) return

        setChatSearchResults([])
        setChatSearchPagination({
          nextOffset: 0,
          hasMore: false,
          isLoadingMore: false
        })
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const localResults = await chatRepository.searchLocalMessagesByStoreKeyword({
        storeId,
        keyword: query,
        limit,
        maxScan: SHOWCASE_PAGE_SIZE.chatSearchMaxLocalScan
      })

      if (chatSearchLoadSeqRef.current !== loadSeq) return

      const localUiResults = localResults.map(buildChatSearchResultFromEntity)
      if (cached === undefined) setChatSearchResults(localUiResults)

      const traceId = `VM${Date.now()}_${storeId.slice(-4)}`
      const cloudResults = await chatRepository.searchCloudMessagesByStoreKeyword({
        storeId,
        keyword: query,
        perspectiveRole: 'merchant',
        clientId: null,
        limit,
        offset: 0,
        traceId
      })

      if (chatSearchLoadSeqRef.current !== loadSeq) return

      const cloudUiResults = cloudResults.map(buildChatSearchResultFromEntity)

      const results = mergeChatSearchResults(localUiResults, cloudUiResults)
      cache.set(key, results, version)
      setChatSearchResults(results)
      setChatSearchPagination({
        nextOffset: limit,
        hasMore: cloudResults.length >= limit,
        isLoadingMore: false
      })
    } catch {
      if (chatSearchLoadSeqRef.current !== loadSeq) return

      setChatSearchPagination({
        nextOffset: 0,
        hasMore: true,
        isLoadingMore: false,
        error: 'Failed to search messages.'
      })
      setStatusMessage('Failed to search messages.')
    }
  }

  async function loadMoreChatSearchResults(): Promise<void> {
    const query = chatFindQuery.trim()

    if (!query || chatSearchPagination.isLoadingMore || !chatSearchPagination.hasMore) return

    const loadSeq = ++chatSearchLoadSeqRef.current
    const offset = chatSearchPagination.nextOffset
    const limit = SHOWCASE_PAGE_SIZE.chatSearchResults

    setChatSearchPagination(current => ({
      ...current,
      error: null,
      isLoadingMore: true
    }))

    try {
      if (chatSearchScopeRef.current === 'InConversation') {
        const conversationId = String(activeConversationId || '').trim()

        if (!conversationId) {
          if (chatSearchLoadSeqRef.current !== loadSeq) return

          setChatSearchPagination({
            nextOffset: 0,
            hasMore: false,
            isLoadingMore: false
          })
          return
        }

        const effectiveRole = currentChatPerspectiveRole()

        if (effectiveRole === 'merchant') {
          const validSession = await ensureValidMerchantSessionLoadedForCloud()

          if (!validSession) {
            if (chatSearchLoadSeqRef.current !== loadSeq) return

            setChatSearchPagination(current => ({
              ...current,
              hasMore: false,
              isLoadingMore: false
            }))
            setStatusMessage(merchantSessionEnsureFailureMessage())
            showSnackbar(merchantSessionEnsureSnackbarMessage())
            return
          }

          setStoreMerchantSessionFromAuthSession(validSession)
          bindMerchantSessionToRepository(repository)
        }

        const traceId = `VM${Date.now()}_${storeId.slice(-4)}`
        const effectiveClientId = effectiveRole === 'merchant'
          ? activeConversation?.clientId || merchantChatThreads.find(thread => thread.conversationId === conversationId)?.clientId || clientId
          : clientId

        const nextResults = await chatRepository.searchCloudMessagesByConversationKeyword({
          storeId,
          conversationId,
          keyword: query,
          perspectiveRole: effectiveRole,
          clientId: effectiveClientId,
          limit,
          offset,
          traceId
        })

        if (chatSearchLoadSeqRef.current !== loadSeq) return

        const nextUiResults = nextResults.map(buildChatSearchResultFromEntity)

        setChatSearchResults(current => mergeChatSearchResults(current, nextUiResults))
        setChatSearchPagination({
          nextOffset: offset + limit,
          hasMore: nextResults.length >= limit,
          isLoadingMore: false
        })
        return
      }

      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        if (chatSearchLoadSeqRef.current !== loadSeq) return

        setChatSearchPagination(current => ({
          ...current,
          hasMore: false,
          isLoadingMore: false
        }))
        setStatusMessage(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const traceId = `VM${Date.now()}_${storeId.slice(-4)}`
      const nextResults = await chatRepository.searchCloudMessagesByStoreKeyword({
        storeId,
        keyword: query,
        perspectiveRole: 'merchant',
        clientId: null,
        limit,
        offset,
        traceId
      })

      if (chatSearchLoadSeqRef.current !== loadSeq) return

      const nextUiResults = nextResults.map(buildChatSearchResultFromEntity)

      setChatSearchResults(current => mergeChatSearchResults(current, nextUiResults))
      setChatSearchPagination({
        nextOffset: offset + limit,
        hasMore: nextResults.length >= limit,
        isLoadingMore: false
      })
    } catch {
      if (chatSearchLoadSeqRef.current !== loadSeq) return

      setChatSearchPagination(current => ({
        ...current,
        isLoadingMore: false,
        error: 'Failed to load more search results.'
      }))
      setStatusMessage('Failed to load more search results.')
    }
  }

  function chatFindQueryChange(value: string): void {
    const domainState = onFindQueryChangeInDomain(buildCurrentChatDomainState(), value)
    applyChatDomainInteractionState(domainState)

    if (chatSearchDebounceRef.current !== null) window.clearTimeout(chatSearchDebounceRef.current)
    if (screen === ShowcaseScreens.ChatSearchResults) {
      chatSearchLoadSeqRef.current += 1
      chatSearchDebounceRef.current = window.setTimeout(() => {
        chatSearchDebounceRef.current = null
        if (currentScreenRef.current === ShowcaseScreens.ChatSearchResults) {
          void rebuildChatSearchResultsForQuery(value)
        }
      }, 200)
    }
  }

  function chatSetFindQuery(value: string): void {
    chatFindQueryChange(value)
  }

  function chatJumpToFoundMessage(messageId: string): void {
    const id = messageId.trim()
    if (!id) return

    const closedFindState = closeFindInDomain({
      ...buildCurrentChatDomainState(),
      findQuery: '',
      findMatchIds: [],
      findFocusedId: null,
      scrollToMessageId: null,
      flashMessageId: null
    })
    const domainState = jumpToMessageInDomain(closedFindState, id)

    chatBackTargetRef.current = chatBackTargetBeforeSearchRef.current

    applyChatDomainInteractionState(domainState)
    setPreviousScreen(chatBackTargetBeforeSearchRef.current)
    setScreen(ShowcaseScreens.Chat)
    void syncChat()
  }

  function chatJumpToMessageFromQuote(messageId: string): void {
    const domainState = jumpToMessageInDomain(buildCurrentChatDomainState(), messageId)
    applyChatDomainInteractionState(domainState)
  }

  function chatOpenFind(): void {
    const domainState = openFindInDomain({
      ...buildCurrentChatDomainState(),
      findQuery: '',
      findMatchIds: [],
      findFocusedId: null,
      scrollToMessageId: null,
      flashMessageId: null
    })

    applyChatDomainInteractionState(domainState)
  }

  async function openChatAroundMessageFromSearch(
    conversationIdInput: string,
    messageIdInput: string
  ): Promise<boolean> {
    const conversationId = String(conversationIdInput || '').trim()
    const messageId = String(messageIdInput || '').trim()

    if (!conversationId || !messageId) return false

    const role = currentChatRole()
    const traceId = `VM${Date.now()}_${conversationId.slice(-4)}`
    const loadSeq = ++chatMessageLoadSeqRef.current
    const effectiveClientId = role === 'merchant'
      ? activeConversation?.clientId || merchantChatThreads.find(thread => thread.conversationId === conversationId)?.clientId || clientId
      : clientId

    setChatStatusMessage(null)

    const result = await chatRepository.listMessagesAroundMessage({
      storeId,
      conversationId,
      messageId,
      perspectiveRole: role === 'merchant' ? 'merchant' : 'client',
      clientId: effectiveClientId,
      beforeLimit: 15,
      afterLimit: 15,
      traceId
    })

    if (
      chatMessageLoadSeqRef.current !== loadSeq ||
      activeConversationIdRef.current.trim() !== conversationId ||
      currentChatRole() !== role
    ) {
      return false
    }

    if (!result.found || !result.targetMessage || result.messages.length === 0) {
      setChatStatusMessage('Message not found.')
      return false
    }

    const { messages, nextWindow, nextPaginationState } = buildAroundChatMessageWindow(
      result,
      messageId,
      () => Date.now()
    )

    chatMessageWindowRef.current = nextWindow
    chatMessagesPaginationRef.current = nextPaginationState

    setChatMessages(messages)
    setChatMessageWindow(nextWindow)
    setChatMessagesPagination(nextPaginationState)

    const mediaItems = buildChatMessageMediaItems(messages, conversationId)

    setChatMediaItems(mediaItems)

    const closedFindState = closeFindInDomain(buildCurrentChatDomainState())
    const domainState = jumpToMessageInDomain({
      ...closedFindState,
      windowMode: 'aroundMessage',
      anchorMessageId: messageId,
      hasNewerMessages: result.hasNewer,
      isLoadingNewerMessages: false,
      oldestMessageTimeMs: nextWindow.oldestTimeMs,
      newestMessageTimeMs: nextWindow.newestTimeMs
    }, messageId)

    applyChatDomainInteractionState(domainState)

    return true
  }

  function chatOpenThreadFromSearch(conversationId: string, messageId?: string | null): void {
    chatSearchQueryBeforeOpenRef.current = buildCurrentChatDomainState().findQuery
    const threadId = conversationId.trim()
    const targetMessageId = messageId?.trim() || null

    if (chatSearchScopeRef.current === 'InConversation') {
      const activeThreadId = threadId || activeConversationIdRef.current.trim()

      chatBackTargetRef.current = ShowcaseScreens.ChatSearchResults

      void (async () => {
        const openedAroundMessage = targetMessageId
          ? await openChatAroundMessageFromSearch(activeThreadId, targetMessageId)
          : false

        if (!openedAroundMessage) {
          const closedFindState = closeFindInDomain(buildCurrentChatDomainState())
          const domainState = targetMessageId
            ? jumpToMessageInDomain(closedFindState, targetMessageId)
            : closedFindState

          applyChatDomainInteractionState(domainState)
        }

        chatBackTargetRef.current = ShowcaseScreens.ChatSearchResults
        setPreviousScreen(ShowcaseScreens.ChatSearchResults)
        setScreen(ShowcaseScreens.Chat)
        void syncChat()
      })()

      return
    }

    if (!threadId) return

    chatSearchBackTargetRef.current = ShowcaseScreens.MerchantChatList
    chatBackTargetBeforeSearchRef.current = ShowcaseScreens.MerchantChatList
    chatBackTargetRef.current = ShowcaseScreens.ChatSearchResults

    const closedFindState = closeFindInDomain(buildCurrentChatDomainState())
    applyChatDomainInteractionState(closedFindState)

    void (async () => {
      await openMerchantThread(threadId)

      chatBackTargetRef.current = ShowcaseScreens.ChatSearchResults
      setPreviousScreen(ShowcaseScreens.ChatSearchResults)
      setScreen(ShowcaseScreens.Chat)

      const openedAroundMessage = targetMessageId
        ? await openChatAroundMessageFromSearch(threadId, targetMessageId)
        : false

      if (!openedAroundMessage && targetMessageId) {
        const domainState = jumpToMessageInDomain(buildCurrentChatDomainState(), targetMessageId)
        applyChatDomainInteractionState(domainState)
      }

      void syncChat()
    })()
  }

  function chatTogglePinned(): void {
    const conversationId = String(activeConversationId || '').trim()
    if (!conversationId) return

    setChatPinned(current => {
      const nextPinned = !current

      void chatRepository.setThreadPinned(storeId, conversationId, nextPinned)

      setMerchantChatThreads(threads => buildMerchantThreadsFromCloudSummaries(threads.map(thread => {
        if (thread.conversationId !== conversationId) return thread

        return {
          ...thread,
          pinned: nextPinned
        }
      })))

      return nextPinned
    })
  }

  function quoteChatMessage(messageIdInput: string): void {
    const messageId = messageIdInput.trim()
    if (!messageId) return

    const domainState = quoteMessageInDomain(buildCurrentChatDomainState(), messageId)
    const quotePreview = domainState.quotePreviewText || buildChatQuotePreviewForSend(messageId) || ''

    setChatQuotedMessageId(domainState.quoteMessageId || messageId)
    setChatPendingProduct(domainState.pendingProduct)
    setChatSelectedMessageIds(domainState.selectedIds)
    updateChatDraftPersistence(chatDraft, chatDraftImageUrls, domainState.pendingProduct, domainState.quoteMessageId || messageId)

    if (quotePreview && domainState.quoteMessageId) {
      setChatStatusMessage(null)
    }

    void syncChat()
  }

  function toggleChatMessageSelection(messageIdInput: string): void {
    const messageId = messageIdInput.trim()
    if (!messageId) return

    const domainState = toggleSelectionInDomain(buildCurrentChatDomainState(), messageId)
    applyChatDomainInteractionState(domainState)
    void syncChat()
  }

  async function deleteSelectedChatMessages(): Promise<void> {
    if (!chatSelectedMessageIds.length) return

    const ids = [...chatSelectedMessageIds]
    chatMediaReadCacheRef.current.clear()
    await chatRepository.deleteLocalByIds(storeId, ids)

    const domainState = deleteSelectedMessagesFromState(buildCurrentChatDomainState())
    const remainingIds = new Set(domainState.messages.map(message => message.id))

    setChatMessages(current => current.filter(message => remainingIds.has(message.id)))
    setChatSelectedMessageIds(domainState.selectedIds)
    showSnackbar('Selected messages removed locally.')
    await syncChat()
  }

  async function deleteChatMessage(messageIdInput: string): Promise<void> {
    const messageId = messageIdInput.trim()
    if (!messageId) return

    chatMediaReadCacheRef.current.clear()
    await chatRepository.deleteLocalById(storeId, messageId)

    setChatMessages(current => current.filter(message => message.id !== messageId))
    setChatSelectedMessageIds(current => current.filter(id => id !== messageId))
    await syncChat()
  }

  function chatCancelQuote(): void {
    const domainState = cancelQuoteInDomain(buildCurrentChatDomainState())

    setChatQuotedMessageId(domainState.quoteMessageId)
    setChatPendingProduct(domainState.pendingProduct)
    setChatPendingAppointment(domainState.pendingAppointment)
    updateChatDraftPersistence(
      domainState.draftText,
      domainState.draftImageUris,
      domainState.pendingProduct,
      domainState.quoteMessageId,
      domainState.pendingAppointment
    )
  }

  function chatCloseFind(): void {
    const domainState = closeFindInDomain(buildCurrentChatDomainState())
    applyChatDomainInteractionState(domainState)
  }

  function chatCloseSearchResults(): void {
    const domainState = closeFindInDomain({
      ...buildCurrentChatDomainState(),
      findQuery: '',
      findMatchIds: [],
      findFocusedId: null,
      scrollToMessageId: null,
      flashMessageId: null
    })

    chatBackTargetRef.current = chatBackTargetBeforeSearchRef.current
    chatSearchLoadSeqRef.current += 1

    applyChatDomainInteractionState(domainState)
    setChatSearchResults([])
    setChatSearchPagination({
      nextOffset: 0,
      hasMore: false,
      isLoadingMore: false
    })
    setPreviousScreen(chatBackTargetBeforeSearchRef.current)
    setScreen(chatSearchBackTargetRef.current)
    void syncChat()
  }

  function chatDeleteMessage(messageId: string): void {
    void deleteChatMessage(messageId)
  }

  function chatDeleteSelected(): void {
    void deleteSelectedChatMessages()
  }

  function chatEnterSelection(messageId: string): void {
    const id = messageId.trim()
    if (!id) return

    const domainState = enterSelectionInDomain(buildCurrentChatDomainState(), id)
    applyChatDomainInteractionState(domainState)
    void syncChat()
  }

  function chatExitSelection(): void {
    const domainState = exitSelectionInDomain(buildCurrentChatDomainState())
    applyChatDomainInteractionState(domainState)
    void syncChat()
  }

  function chatFindNext(): void {
    const domainState = findNextInDomain(buildCurrentChatDomainState())
    applyChatDomainInteractionState(domainState)
  }

  function chatFindPrev(): void {
    const domainState = findPrevInDomain(buildCurrentChatDomainState())
    applyChatDomainInteractionState(domainState)
  }

  function chatQuoteMessage(messageId: string): void {
    quoteChatMessage(messageId)
  }

  function chatToggleSelection(messageId: string): void {
    toggleChatMessageSelection(messageId)
  }

  async function resolveChatDraftImageUrl(fileOrUrl: File | Blob | string): Promise<string | null> {
    if (typeof fileOrUrl === 'string') {
      const url = fileOrUrl.trim()
      return url || null
    }

    const uploadGuardMessage = validateShowcaseImageUploadFile(fileOrUrl, 'chat')

    if (uploadGuardMessage) {
      throw new Error(uploadGuardMessage)
    }

    const preview = await prepareShowcaseImageVariants(fileOrUrl, [{ name: 'large', maxLongEdge: 1080, jpegQuality: 0.84 }])
    const url = await blobToDataImageUrl(preview.get('large')!)
    if (url) rememberImageDraftSource(url, fileOrUrl)
    return url
  }

  async function handleChatImagePicked(fileOrUrl: File | Blob | string): Promise<void> {
    let draftUrl: string | null = null

    try {
      draftUrl = await resolveChatDraftImageUrl(fileOrUrl)
    } catch (error) {
      showSnackbar(error instanceof Error && error.message ? error.message : 'Image compression failed.')
      return
    }

    if (!draftUrl) {
      showSnackbar('Image compression failed.')
      return
    }

    rememberLocalTempImage(storeId, 'chat-draft', draftUrl)

    let shouldShowLimitMessage = false

    setChatDraftImageUrls(current => {
      const result = applyChatDraftImagePicked({
        currentImageUris: current,
        imageUri: draftUrl,
        maxImages: 9
      })

      shouldShowLimitMessage = result.limitReached

      if (result.limitReached) {
        return current
      }

      updateChatDraftPersistence(
        chatDraft,
        result.nextImageUris,
        chatPendingProduct,
        chatQuotedMessageId
      )

      return result.nextImageUris
    })

    if (shouldShowLimitMessage) {
      onChatImageLimitReached()
    }
  }

  async function uploadChatDraftImageForSend(input: {
    sourceUrl: string
    needsUpload: boolean
    conversation: ChatConversation
    index: number
    messageId: string
    traceId: string
    onUploaded: (url: string) => void
  }): Promise<UploadedShowcaseImage> {
    const sourceUrl = input.sourceUrl.trim()

    if (!sourceUrl) {
      throw new Error('Chat image unavailable.')
    }

    if (!input.needsUpload) {
      return {
        url: sourceUrl,
        variants: createRemoteOnlyImageVariants(sourceUrl)
      }
    }

    const response = await fetch(sourceUrl)

    if (!response.ok) {
      throw new Error('Chat image unavailable.')
    }

    const blob = imageDraftSource(sourceUrl) || await response.blob()
    const specs = buildImageVariantSpecs('chat', 'chat')
    const uploaded: Record<ShowcaseImageVariantName, string | null> = {
      original: null,
      large: null,
      medium: null,
      thumb: null,
      blur: null
    }

    const prepared = await prepareShowcaseImageVariants(blob, specs)
    const uploadedBlobs = new Map<Blob, string>()
    for (const spec of specs) {
      const compressed = prepared.get(spec.name)
      if (!compressed) throw new Error('Image compression failed.')
      const existingUrl = uploadedBlobs.get(compressed)
      if (existingUrl) {
        uploaded[spec.name] = existingUrl
        continue
      }
      const contentType = normalizeImageContentType(compressed.type || blob.type || 'image/jpeg')
      const variantIndex = input.index * 10 + specs.findIndex(item => item.name === spec.name)

      const uploadedUrl = await chatRepository.uploadChatImageToPublicUrl({
        bytes: compressed,
        contentType,
        storeId,
        conversationId: input.conversation.id,
        msgId: `${input.messageId}_${spec.name}`,
        clientId: input.conversation.clientId || clientId,
        asMerchant: currentChatRole() === 'merchant',
        index: variantIndex,
        traceId: input.traceId
      })

      if (uploadedUrl) {
        uploaded[spec.name] = uploadedUrl
        uploadedBlobs.set(compressed, uploadedUrl)
        input.onUploaded(uploadedUrl)
      } else {
        throw new Error('Chat image upload failed.')
      }
    }

    const mainUrl = uploaded.large || uploaded.original || uploaded.medium || uploaded.thumb

    if (!mainUrl) {
      throw new Error('Chat image upload failed.')
    }

    return {
      url: mainUrl,
      variants: {
        originalUrl: uploaded.original || mainUrl,
        largeUrl: uploaded.large || mainUrl,
        mediumUrl: uploaded.medium || mainUrl,
        thumbUrl: uploaded.thumb || mainUrl,
        blurDataUrl: uploaded.blur
      }
    }
  }

  function openChatMediaGallery(): void {
    if (screen !== 'Chat') return

    chatMediaBackTargetRef.current = ShowcaseScreens.Chat
    setPreviousScreen(screen)
    setScreen('ChatMedia')
    void loadInitialChatMediaItems()
  }

  function chatOpenImagePreview(urlInput: string, poolInput: string[]): void {
    const url = urlInput.trim()
    const pool = poolInput
      .map(item => item.trim())
      .filter(Boolean)

    const fallbackPool = buildChatMediaItemsForUi(chatMediaItems)
      .map(item => item.url)
      .map(item => item.trim())
      .filter(Boolean)

    const nextPool = pool.length ? Array.from(new Set(pool)) : Array.from(new Set(fallbackPool))

    if (!url || !nextPool.length) return

    const index = nextPool.indexOf(url)

    setChatMediaPreviewUrls(nextPool)
    setChatMediaPreviewIndex(index >= 0 ? index : 0)
    chatMediaBackTargetRef.current = screen === 'ChatMedia'
      ? chatMediaBackTargetRef.current
      : screen
    setPreviousScreen(screen)
    setScreen('ChatMedia')
  }

  function removeDraftChatImage(urlInput: string): void {
    const url = urlInput.trim()
    if (!url) return

    setChatDraftImageUrls(current => {
      const next = current.filter(item => item !== url)
      updateChatDraftPersistence(chatDraft, next, chatPendingProduct, chatQuotedMessageId)
      return next
    })
  }

  function chatCloseMediaGallery(): void {
    chatMediaLoadSeqRef.current += 1
    setChatMediaPreviewUrls([])
    setChatMediaPreviewIndex(0)
    setChatMediaPagination({
      nextOffset: 0,
      hasMore: true,
      isLoadingMore: false
    })
    setPreviousScreen(chatBackTargetRef.current || ShowcaseScreens.Home)
    setScreen(chatMediaBackTargetRef.current)
    void syncChat()
  }

  function chatMediaCacheKey(conversationId: string): string {
    const role = currentChatRole()
    return showcaseReadKey(storeId, role, role === 'merchant' ? merchantSession?.authUserId ?? null : clientId, conversationId)
  }

  async function loadInitialChatMediaItems(): Promise<void> {
    const loadSeq = ++chatMediaLoadSeqRef.current
    const limit = SHOWCASE_PAGE_SIZE.chatMediaItems
    const conversationId = String(activeConversationId || '').trim()
    const role = currentChatRole()
    const cache = chatMediaReadCacheRef.current
    const version = cache.version()
    const key = chatMediaCacheKey(conversationId)
    const cached = conversationId ? cache.get(key) : undefined
    const current = () => chatMediaLoadSeqRef.current === loadSeq && cache.version() === version
    setChatMediaItems(cached?.rows ?? [])
    setChatMediaPagination(cached ? { ...pagedReadPagination(cached), isLoadingMore: true } :
      { nextOffset: 0, hasMore: Boolean(conversationId), isLoadingMore: Boolean(conversationId) })
    if (!conversationId) return

    try {
      const local = await chatRepository.fetchLocalMediaMessagesByConversation({
        storeId, conversationId, limit, maxScan: SHOWCASE_PAGE_SIZE.chatMediaMaxLocalScan
      })
      if (!current()) return
      const pending = local.filter(item => item.status !== 'sent').flatMap(buildChatMediaItemsFromEntity)
      if (!cached) setChatMediaItems(local.flatMap(buildChatMediaItemsFromEntity))
      const validSession = role === 'merchant' ? await ensureValidMerchantSessionLoadedForCloud() : null
      if (!current()) return
      if (role === 'merchant' && !validSession) throw new Error(merchantSessionEnsureFailureMessage())
      if (validSession) {
        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)
      }
      let snapshot: ShowcasePagedRead<ChatMediaItem> = { rows: [], nextOffset: 0, hasMore: true }
      const target = cached?.nextOffset ?? 0
      do {
        const messages = await chatRepository.fetchCloudMediaMessagesByConversation({
          storeId, conversationId, perspectiveRole: role === 'merchant' ? 'merchant' : 'client', clientId: role === 'merchant' ? null : clientId,
          limit, offset: snapshot.nextOffset, traceId: `VM${Date.now()}_${storeId.slice(-4)}`
        })
        if (!current()) return
        // The server pages messages, and each message may contain several images.
        snapshot = {
          rows: mergeChatMediaItems(snapshot.rows, messages.flatMap(buildChatMediaItemsFromEntity)),
          nextOffset: snapshot.nextOffset + messages.length, hasMore: messages.length >= limit
        }
      } while (snapshot.hasMore && snapshot.nextOffset < target)
      cache.set(key, snapshot, version)
      setChatMediaItems(mergeChatMediaItems(pending, snapshot.rows))
      setChatMediaPagination(pagedReadPagination(snapshot))
    } catch {
      if (!current()) return
      setChatMediaPagination(cached ? pagedReadPagination(cached) :
        { nextOffset: 0, hasMore: true, isLoadingMore: false, error: 'Failed to load media.' })
      setStatusMessage('Failed to load media.')
    }
  }

  async function loadMoreChatMediaItems(): Promise<void> {
    if (chatMediaPagination.isLoadingMore || !chatMediaPagination.hasMore) return
    const conversationId = String(activeConversationId || '').trim()
    if (!conversationId) return
    const cache = chatMediaReadCacheRef.current
    const version = cache.version()
    const key = chatMediaCacheKey(conversationId)
    const previous = cache.get(key)
    if (!previous) {
      await loadInitialChatMediaItems()
      return
    }
    const loadSeq = ++chatMediaLoadSeqRef.current
    const role = currentChatRole()
    const current = () => chatMediaLoadSeqRef.current === loadSeq && cache.version() === version
    setChatMediaPagination({ ...pagedReadPagination(previous), isLoadingMore: true })
    try {
      const validSession = role === 'merchant' ? await ensureValidMerchantSessionLoadedForCloud() : null
      if (!current()) return
      if (role === 'merchant' && !validSession) throw new Error(merchantSessionEnsureFailureMessage())
      if (validSession) {
        setStoreMerchantSessionFromAuthSession(validSession)
        bindMerchantSessionToRepository(repository)
      }
      const limit = SHOWCASE_PAGE_SIZE.chatMediaItems
      const messages = await chatRepository.fetchCloudMediaMessagesByConversation({
        storeId, conversationId, perspectiveRole: role === 'merchant' ? 'merchant' : 'client', clientId: role === 'merchant' ? null : clientId,
        limit, offset: previous.nextOffset, traceId: `VM${Date.now()}_${storeId.slice(-4)}`
      })
      if (!current()) return
      const snapshot = { rows: mergeChatMediaItems(previous.rows, messages.flatMap(buildChatMediaItemsFromEntity)),
        nextOffset: previous.nextOffset + messages.length, hasMore: messages.length >= limit }
      cache.set(key, snapshot, version)
      setChatMediaItems(items => mergeChatMediaItems(items, snapshot.rows))
      setChatMediaPagination(pagedReadPagination(snapshot))
    } catch {
      if (!current()) return
      setChatMediaPagination({ ...pagedReadPagination(previous), error: 'Failed to load more media.' })
      setStatusMessage('Failed to load more media.')
    }
  }

  function chatOpenMediaGallery(): void {
    openChatMediaGallery()
  }

  function chatRemoveDraftImage(url: string): void {
    removeDraftChatImage(url)
  }

  async function onChatImagesSelected(values: Array<File | Blob | string>): Promise<void> {
    if (!values.length) return

    const draftUrls: string[] = []
    let failedImageMessage: string | null = null

    for (const value of values) {
      try {
        const draftUrl = await resolveChatDraftImageUrl(value)

        if (!draftUrl) {
          failedImageMessage = failedImageMessage || 'Image compression failed.'
          continue
        }

        draftUrls.push(draftUrl)
      } catch (error) {
        failedImageMessage = error instanceof Error && error.message
          ? error.message
          : 'Image compression failed.'
      }
    }

    if (failedImageMessage) {
      showSnackbar(failedImageMessage)
    }

    if (!draftUrls.length) return

    draftUrls.forEach(url => {
      rememberLocalTempImage(storeId, 'chat-draft', url)
    })

    let shouldShowLimitMessage = false

    setChatDraftImageUrls(current => {
      const result = applyChatDraftImagesPicked({
        currentImageUris: current,
        imageUris: draftUrls,
        maxImages: 9
      })

      shouldShowLimitMessage = result.limitReached || draftUrls.length > Math.max(0, 9 - current.length)

      updateChatDraftPersistence(
        chatDraft,
        result.nextImageUris,
        chatPendingProduct,
        chatQuotedMessageId
      )

      return result.nextImageUris
    })

    if (shouldShowLimitMessage) {
      onChatImageLimitReached()
    }
  }

  function onChatImageLimitReached(): void {
    showSnackbar('Reached max 9 images.')
  }

  async function onChatCameraResult(value: File | Blob | string | null): Promise<void> {
    if (!value) {
      deletePendingChatCameraFile(storeId)
      return
    }

    await handleChatImagePicked(value)
    deletePendingChatCameraFile(storeId)
  }

  function onChatFullCameraUnavailable(): void {
    showSnackbar('Camera is unavailable in this PWA runtime.')
  }

  function onChatDraftChange(value: string): void {
    const parsedProduct = parseNdjcProductSharePayload(value)

    if (parsedProduct) {
      const product: ShowcaseChatProductShare = {
        dishId: parsedProduct.dishId,
        title: parsedProduct.title,
        price: parsedProduct.price,
        originalPriceText: parsedProduct.originalPriceText,
        discountPriceText: parsedProduct.discountPriceText,
        imageUrl: parsedProduct.imageUrl,
        isRecommended: parsedProduct.isRecommended
      }

      setChatPendingProduct(product)
      setChatPendingAppointment(null)
      setChatDraft('')
      setChatQuotedMessageId(null)
      updateChatDraftPersistence('', chatDraftImageUrls, product, null, null)
      return
    }

    setChatDraft(value)
    updateChatDraftPersistence(value, chatDraftImageUrls, chatPendingProduct, chatQuotedMessageId, chatPendingAppointment)
  }

  const chatActions: ShowcaseChatActions = {
    ...ctx.bottomNavigationActions,

    onCopy: ctx.copyText,

    onUseProductCardAsPending: ctx.chatUseProductCardAsPending,

    onUseAppointmentCardAsPending: ctx.setPendingAppointmentForChat,

    onJumpToMessage: chatJumpToMessageFromQuote,

    onBackToHome: ctx.closeToHome,

    onBack: ctx.handleShowcaseBack,

    onDraftChange: onChatDraftChange,

    onSend: () => {
      void sendChat()
    },

    onRetry: (messageId: string) => {
      void retryChatMessage(messageId)
    },

    onRefresh: () => refreshChatLatest(),

    onLoadOlderMessages: () => {
      void loadOlderChatMessages()
    },

    onLoadNewerMessages: () => {
      void loadNewerChatMessages()
    },

    onQuoteMessage: chatQuoteMessage,

    onCancelQuote: chatCancelQuote,

    onEnterSelection: chatEnterSelection,

    onToggleSelection: chatToggleSelection,

    onExitSelection: chatExitSelection,

    onDeleteMessage: chatDeleteMessage,

    onDeleteSelected: chatDeleteSelected,

    onOpenSearchResults: ctx.chatOpenSearchResults,

    onCloseSearchResults: chatCloseSearchResults,

    onOpenMediaGallery: chatOpenMediaGallery,

    onOpenImagePreview: chatOpenImagePreview,

    onJumpToFoundMessage: chatJumpToFoundMessage,

    onOpenThreadFromSearch: chatOpenThreadFromSearch,

    onLoadMoreSearchResults: () => {
      void loadMoreChatSearchResults()
    },

    onLoadMoreMediaItems: () => {
      void loadMoreChatMediaItems()
    },

    onTogglePinned: chatTogglePinned,

    onOpenFind: chatOpenFind,

    onCloseFind: chatCloseFind,

    onFindQueryChange: chatFindQueryChange,

    onFindNext: chatFindNext,

    onFindPrev: chatFindPrev,

    onPickImages: values => {
      void onChatImagesSelected(values)
    },

    onOpenCamera: () => {
      const uri = ctx.prepareChatCameraCapture(ctx.storeId)
      if (!uri) {
        onChatFullCameraUnavailable()
      }
    },

    onCameraCaptured: value => {
      void onChatCameraResult(value)
    },

    onRemoveDraftImage: chatRemoveDraftImage,

    onSavePreviewImage: ctx.saveChatPreviewImage,

    onSendPendingProduct: () => {
      void sendPendingProductShare()
    },

    onClearPendingProduct: () => {
      ctx.chatUseProductCardAsPending(null)
    },

    onSendPendingAppointment: () => {
      void sendPendingAppointmentShare()
    },

    onClearPendingAppointment: () => {
      ctx.setPendingAppointmentForChat(null)
    },

    onOpenProductDetail: ctx.openProductFromChat,

    onOpenAppointmentDetail: () => {
    },

    isProductAvailable: ctx.isProductAvailable,

    buildProductClipboardPayload: ctx.buildChatProductClipboardPayload
  }

  const chatMediaActions: ShowcaseChatMediaActions = {
    onBackToHome: () => {
      ctx.setChatMediaPreviewUrls([])
      ctx.setChatMediaPreviewIndex(0)
      ctx.closeToHome()
    },

    onBack: ctx.handleShowcaseBack,

    onLoadMoreMediaItems: () => {
      void loadMoreChatMediaItems()
    },

    onSavePreviewImage: ctx.savePreviewImage
  }

  const merchantChatListActions: ShowcaseMerchantChatListActions = {
    onBackToHome: ctx.closeMerchantChatListToHome,

    onBack: ctx.handleShowcaseBack,

    onRefresh: () => refreshMerchantChatListByUser(),

    onLoadMore: () => {
      void loadMoreMerchantChatThreads()
    },

    onSearchQueryChange: value => {
      ctx.setMerchantChatListSearchQuery(value)
    },

    onOpenThread: (threadId, title) => {
      void openMerchantThread(threadId, title)
    },

    onDeleteThread: async threadId => {
      try { await merchantChatListDeleteThread(threadId) }
      catch (error) { showSnackbar('Could not archive conversation. Please try again.'); throw error }
    },

    onTogglePin: (threadId, pinned) => {
      void merchantChatListTogglePin(threadId, pinned)
    },

    onRenameThread: async (threadId, newName) => {
      try { await merchantChatListRenameThread(threadId, newName) }
      catch (error) { showSnackbar('Could not save conversation name. Please try again.'); throw error }
    }
  }

  return {
    startMerchantChatListDbObserve,
    stopMerchantChatListDbObserve,
    startMerchantChatListPolling,
    stopMerchantChatListPolling,
    startChatPolling,
    stopChatPolling,
    startChatEntryPolling,
    stopChatEntryPolling,
    startChatDbObserve,
    stopChatDbObserve,
    loadChatMessagesFromRepository,
    fetchMerchantThreadsFromChatRepository,
    searchMerchantThreadsFromChatRepository,
    buildMerchantThreadsWithLocalMeta,
    fetchLatestMerchantThreadsForMerge,
    mergeLatestMerchantThreadsIntoState,
    onChatScreenVisible,
    onChatScreenHidden,
    refreshChatLatest,
    loadInitialChatMediaItems,
    acknowledgeVisibleClientConversation,
    refreshChatEntryDotOnce,
    snapshotCurrentChatContext,
    restoreClientChatContext,
    restoreMerchantChatContext,
    reopenCurrentChatWithoutRoleFlip,
    syncChat,
    openChatFromAppointment,
    chatCloseMediaGallery,
    sendChatMessage,
    retryChat,
    retryChatMessage,
    sendChat,
    sendChatAsClient,
    sendPendingProductShare,
    sendPendingAppointmentShare,
    refreshChatMessages,
    loadOlderChatMessages,
    loadNewerChatMessages,
    rebuildChatSearchResultsForQuery,
    loadMoreChatSearchResults,
    openChatSearchResults,
    openChatAroundMessageFromSearch,
    chatOpenThreadFromSearch,
    refreshMerchantThreads,
    deleteMerchantThread,
    toggleMerchantThreadPin,
    renameMerchantThread,
    openMerchantThread,
    refreshMerchantChatListByUser,
    loadMoreMerchantChatThreads,
    refreshMerchantChatListSearch,
    loadMoreMerchantChatThreadSearch,
    refreshMerchantChatListInternal,
    refreshMerchantChatListSilently,
    merchantChatListDeleteThread,
    merchantChatListRenameThread,
    merchantChatListTogglePin,
    chatFindQueryChange,
    chatSetFindQuery,
    chatJumpToFoundMessage,
    chatJumpToMessageFromQuote,
    chatOpenFind,
    chatTogglePinned,
    chatActions,
    chatMediaActions,
    merchantChatListActions,
    chatCloseSearchResults
  }
}
