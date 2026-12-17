'use client'

import { parseNdjcChatPayload, resolveChatQuotePreviewForSend, toShowcaseChatDomainMessage } from '../chat/showcaseChatDomain'
import type { ShowcaseChatMessageUi as ShowcaseChatDomainMessageUi, ShowcaseChatUiStateDomain } from '../chat/showcaseChatModels'
import { DEFAULT_CUSTOMER_NAME } from '../chat/showcaseChatModels'
import { isBrowser, postChatVisibilityToServiceWorker, NDJC_CHAT_VISIBILITY_HEARTBEAT_MS, DEFAULT_CHAT_INPUT_PLACEHOLDER, clampIndex, pageStateForUi } from './showcaseViewModelUtils'
import { buildChatSearchResultsForUi } from '../chat/showcaseChatSearchDomain'
import { buildChatMediaItemsForUi, chatMessageToUiMessage } from '../chat/showcaseChatMessageDomain'
import { type ShowcaseChatThreadSummaryUi, type ShowcaseStoreProfile, type ShowcaseChatMessage } from '../showcaseUiContract'
import { useEffect, useRef, useState } from 'react'
import {
  type ChatConversation,
  type ChatMessage,
  type ChatThreadSummary
} from '../showcaseCloudRepository'
import {
  SHOWCASE_PAGE_SIZE
} from '../showcaseCloudConfig'
import {
  buildDefaultConversationId,
  type ChatMediaItem,
  type ChatMessageWindowRuntimeState,
  type ChatMode,
  type ChatSearchResult
} from '../chat/showcaseChatModels'
import {
  ShowcaseScreens
} from '../ui-wiring/showcaseUiState'
import type {
  ShowcaseChatAppointmentShare,
  ShowcaseChatProductShare,
  ShowcaseScreenName
} from '../showcaseUiContract'
import {
  type ShowcasePaginationRuntimeState,
  readChatDraft
} from './showcaseViewModelUtils'
import type { ShowcaseChatUiState, ShowcaseUiState } from '../showcaseUiContract'
import type { ShowcaseChatRepository } from '../chat/showcaseChatRepository'
import { markConversationRecentlySeen as markRuntimeConversationRecentlySeen, markConversationVisible as markRuntimeConversationVisible, setChatVisible as setRuntimeChatVisible } from '../chat/showcaseRuntimeState'

export function useShowcaseChatState(
  storeId: string,
  initialClientIdRef: { readonly current: string },
  defaultChatUiState: ShowcaseChatUiState,
  defaultUiState: ShowcaseUiState,
  loadAdminUnreadMessageCountLocally: (storeId: string) => number
) {
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null)

  const [activeConversationId, setActiveConversationId] = useState<string>(() => buildDefaultConversationId(storeId, initialClientIdRef.current))

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])

  const [merchantChatThreads, setMerchantChatThreads] = useState<ChatThreadSummary[]>([])

  const [adminUnreadMessageCountSnapshot, setAdminUnreadMessageCountSnapshot] = useState(() => {
    return loadAdminUnreadMessageCountLocally(storeId)
  })

  const adminUnreadMessageCountHydrationReadyRef = useRef(false)

  const [merchantChatListRefreshing, setMerchantChatListRefreshing] = useState(defaultUiState.merchantChatListRefreshing)

  const [chatDraft, setChatDraft] = useState(() => readChatDraft(storeId, buildDefaultConversationId(storeId, initialClientIdRef.current))?.draft || defaultChatUiState.draft)

  const [chatDraftImageUrls, setChatDraftImageUrls] = useState<string[]>(() => readChatDraft(storeId, buildDefaultConversationId(storeId, initialClientIdRef.current))?.draftImageUrls || defaultChatUiState.draftImageUrls)

  const [chatPendingProduct, setChatPendingProduct] = useState<ShowcaseChatProductShare | null>(() => readChatDraft(storeId, buildDefaultConversationId(storeId, initialClientIdRef.current))?.pendingProduct || defaultChatUiState.pendingProduct)

  const [chatPendingAppointment, setChatPendingAppointment] = useState<ShowcaseChatAppointmentShare | null>(() => readChatDraft(storeId, buildDefaultConversationId(storeId, initialClientIdRef.current))?.pendingAppointment || defaultChatUiState.pendingAppointment)

  const [chatQuotedMessageId, setChatQuotedMessageId] = useState<string | null>(() => readChatDraft(storeId, buildDefaultConversationId(storeId, initialClientIdRef.current))?.quotedMessageId || defaultChatUiState.quotedMessageId)

  const [chatIsSending, setChatIsSending] = useState(defaultChatUiState.isSending)

  const [chatIsOpening, setChatIsOpening] = useState(false)

  const [chatStatusMessage, setChatStatusMessage] = useState<string | null>(defaultChatUiState.statusMessage)

  const [chatSelectedMessageIds, setChatSelectedMessageIds] = useState<string[]>(defaultChatUiState.selectedMessageIds)

  const [chatFindQuery, setChatFindQuery] = useState(defaultChatUiState.findQuery)

  const [chatFindResultIds, setChatFindResultIds] = useState<string[]>(defaultChatUiState.findResultIds)

  const [chatFocusedMessageId, setChatFocusedMessageId] = useState<string | null>(defaultChatUiState.focusedMessageId)

  const [chatScrollToMessageId, setChatScrollToMessageId] = useState<string | null>(defaultChatUiState.scrollToMessageId)

  const [chatScrollToMessageSignal, setChatScrollToMessageSignal] = useState(defaultChatUiState.scrollToMessageSignal)

  const [chatScrollToBottomSignal, setChatScrollToBottomSignal] = useState(0)

  const [chatFlashMessageId, setChatFlashMessageId] = useState<string | null>(defaultChatUiState.flashMessageId)

  const [chatFlashSignal, setChatFlashSignal] = useState(defaultChatUiState.flashSignal)

  const [chatMediaPreviewUrls, setChatMediaPreviewUrls] = useState<string[]>(defaultChatUiState.mediaPreviewUrls)

  const [chatMediaPreviewIndex, setChatMediaPreviewIndex] = useState(defaultChatUiState.mediaPreviewIndex)

  const [chatPinned, setChatPinned] = useState(defaultChatUiState.pinned)

  const [chatSearchResults, setChatSearchResults] = useState<ChatSearchResult[]>([])

  const [chatMediaItems, setChatMediaItems] = useState<ChatMediaItem[]>([])

  const [chatSearchPagination, setChatSearchPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: 0,
    hasMore: false,
    isLoadingMore: false
  })

  const [chatMediaPagination, setChatMediaPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: 0,
    hasMore: true,
    isLoadingMore: false
  })

  const [chatEntryDotVisible, setChatEntryDotVisible] = useState(false)

  const [chatPollingEnabled, setChatPollingEnabled] = useState(false)

  const [chatEntryPollingEnabled, setChatEntryPollingEnabled] = useState(false)

  const [chatMode, setChatModeState] = useState<ChatMode>('Client')

  const [merchantChatListPagination, setMerchantChatListPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.chatThreads,
    hasMore: true,
    isLoadingMore: false
  })

  const [merchantChatListSearchQuery, setMerchantChatListSearchQuery] = useState('')

  const [merchantChatListSearchThreads, setMerchantChatListSearchThreads] = useState<ChatThreadSummary[]>([])

  const [merchantChatListSearchPagination, setMerchantChatListSearchPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: 0,
    hasMore: false,
    isLoadingMore: false
  })

  const [chatMessagesPagination, setChatMessagesPagination] = useState<ShowcasePaginationRuntimeState>({
    nextOffset: SHOWCASE_PAGE_SIZE.chatMessages,
    hasMore: true,
    isLoadingMore: false
  })

  const [chatMessageWindow, setChatMessageWindow] = useState<ChatMessageWindowRuntimeState>({
    mode: 'latest',
    anchorMessageId: null,
    hasOlder: true,
    hasNewer: false,
    isLoadingOlder: false,
    isLoadingNewer: false,
    oldestTimeMs: null,
    newestTimeMs: null
  })

  const chatMessagesPaginationRef = useRef(chatMessagesPagination)

  const chatMessageWindowRef = useRef(chatMessageWindow)

  const chatBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Home)

  const chatSearchBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Chat)

  const chatBackTargetBeforeSearchRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Chat)

  const chatMediaBackTargetRef = useRef<ShowcaseScreenName>(ShowcaseScreens.Chat)

  const chatSearchScopeRef = useRef<'InConversation' | 'InExistingThreads'>('InConversation')

  const chatModeRef = useRef<ChatMode>('Client')

  const chatPollingTimerRef = useRef<number | null>(null)

  const chatEntryPollingTimerRef = useRef<number | null>(null)

  const merchantChatListPollingTimerRef = useRef<number | null>(null)

  const merchantChatListPollingIntervalMsRef = useRef(0)

  const merchantChatListRefreshInFlightRef = useRef(false)

  const merchantChatListDbObserveAbortRef = useRef<AbortController | null>(null)

  const merchantChatListSearchDebounceTimerRef = useRef<number | null>(null)

  const merchantChatListSearchRequestSeqRef = useRef(0)

  const chatDbObserveAbortRef = useRef<AbortController | null>(null)

  const activeConversationIdRef = useRef(activeConversationId)

  const chatIsOpeningRef = useRef(false)

  const chatRestoreSeqRef = useRef(0)

  const chatSyncScopeRef = useRef<string | null>(null)

  const chatMessageLoadSeqRef = useRef(0)

  const chatSearchLoadSeqRef = useRef(0)

  const chatMediaLoadSeqRef = useRef(0)

  function setChatMode(nextMode: ChatMode): void {
    chatModeRef.current = nextMode
    setChatModeState(nextMode)
  }

  function currentChatRole(): 'merchant' | 'user' {
    return chatModeRef.current === 'Merchant' ? 'merchant' : 'user'
  }

  function currentChatPerspectiveRole(): 'merchant' | 'client' {
    return chatModeRef.current === 'Merchant' ? 'merchant' : 'client'
  }

  const chatContextSnapshotRef = useRef<{
    conversationId: string
    previousScreen: ShowcaseScreenName
    isAdmin: boolean
    focusedMessageId: string | null
  } | null>(null)

  function applyChatDomainInteractionState(domainState: ShowcaseChatUiStateDomain): void {
    const focusedId = domainState.findFocusedId ||
      domainState.scrollToMessageId ||
      domainState.flashMessageId ||
      null

    setChatSelectedMessageIds(domainState.selectedIds)
    setChatFindQuery(domainState.findQuery)
    setChatFindResultIds(domainState.findMatchIds)
    setChatFocusedMessageId(focusedId)
    setChatScrollToMessageId(domainState.scrollToMessageId)
    setChatScrollToMessageSignal(domainState.scrollToMessageSignal)
    setChatFlashMessageId(domainState.flashMessageId)
    setChatFlashSignal(domainState.flashSignal)
    setChatStatusMessage(domainState.errorMessage)
    setChatMessageWindow(current => {
      const nextState = {
        ...current,
        mode: domainState.windowMode,
        anchorMessageId: domainState.anchorMessageId,
        hasNewer: domainState.hasNewerMessages,
        isLoadingNewer: domainState.isLoadingNewerMessages,
        oldestTimeMs: domainState.oldestMessageTimeMs,
        newestTimeMs: domainState.newestMessageTimeMs
      }

      chatMessageWindowRef.current = nextState
      return nextState
    })
  }

  function beginChatRestoreTask(): number {
    chatRestoreSeqRef.current += 1
    return chatRestoreSeqRef.current
  }

  function invalidateChatRestoreTasks(): void {
    chatRestoreSeqRef.current += 1
  }

  function isCurrentChatRestoreTask(restoreSeq: number): boolean {
    return chatRestoreSeqRef.current === restoreSeq
  }

  function isStillActiveChatTarget(role: 'merchant' | 'user', conversationId: string): boolean {
    const activeId = activeConversationIdRef.current.trim()

    return currentChatRole() === role && activeId === conversationId
  }

  return {
    beginChatRestoreTask,
    invalidateChatRestoreTasks,
    isCurrentChatRestoreTask,
    isStillActiveChatTarget,
    applyChatDomainInteractionState,
    setChatMode,
    currentChatRole,
    currentChatPerspectiveRole,
    activeConversation,
    setActiveConversation,
    activeConversationId,
    setActiveConversationId,
    chatMessages,
    setChatMessages,
    merchantChatThreads,
    setMerchantChatThreads,
    adminUnreadMessageCountSnapshot,
    setAdminUnreadMessageCountSnapshot,
    adminUnreadMessageCountHydrationReadyRef,
    merchantChatListRefreshing,
    setMerchantChatListRefreshing,
    chatDraft,
    setChatDraft,
    chatDraftImageUrls,
    setChatDraftImageUrls,
    chatPendingProduct,
    setChatPendingProduct,
    chatPendingAppointment,
    setChatPendingAppointment,
    chatQuotedMessageId,
    setChatQuotedMessageId,
    chatIsSending,
    setChatIsSending,
    chatIsOpening,
    setChatIsOpening,
    chatStatusMessage,
    setChatStatusMessage,
    chatSelectedMessageIds,
    setChatSelectedMessageIds,
    chatFindQuery,
    setChatFindQuery,
    chatFindResultIds,
    setChatFindResultIds,
    chatFocusedMessageId,
    setChatFocusedMessageId,
    chatScrollToMessageId,
    setChatScrollToMessageId,
    chatScrollToMessageSignal,
    setChatScrollToMessageSignal,
    chatScrollToBottomSignal,
    setChatScrollToBottomSignal,
    chatFlashMessageId,
    setChatFlashMessageId,
    chatFlashSignal,
    setChatFlashSignal,
    chatMediaPreviewUrls,
    setChatMediaPreviewUrls,
    chatMediaPreviewIndex,
    setChatMediaPreviewIndex,
    chatPinned,
    setChatPinned,
    chatSearchResults,
    setChatSearchResults,
    chatMediaItems,
    setChatMediaItems,
    chatSearchPagination,
    setChatSearchPagination,
    chatMediaPagination,
    setChatMediaPagination,
    chatEntryDotVisible,
    setChatEntryDotVisible,
    chatPollingEnabled,
    setChatPollingEnabled,
    chatEntryPollingEnabled,
    setChatEntryPollingEnabled,
    chatMode,
    setChatModeState,
    merchantChatListPagination,
    setMerchantChatListPagination,
    merchantChatListSearchQuery,
    setMerchantChatListSearchQuery,
    merchantChatListSearchThreads,
    setMerchantChatListSearchThreads,
    merchantChatListSearchPagination,
    setMerchantChatListSearchPagination,
    chatMessagesPagination,
    setChatMessagesPagination,
    chatMessageWindow,
    setChatMessageWindow,
    chatMessagesPaginationRef,
    chatMessageWindowRef,
    chatBackTargetRef,
    chatSearchBackTargetRef,
    chatBackTargetBeforeSearchRef,
    chatMediaBackTargetRef,
    chatSearchScopeRef,
    chatModeRef,
    chatPollingTimerRef,
    chatEntryPollingTimerRef,
    merchantChatListPollingTimerRef,
    merchantChatListPollingIntervalMsRef,
    merchantChatListRefreshInFlightRef,
    merchantChatListDbObserveAbortRef,
    merchantChatListSearchDebounceTimerRef,
    merchantChatListSearchRequestSeqRef,
    chatDbObserveAbortRef,
    activeConversationIdRef,
    chatIsOpeningRef,
    chatRestoreSeqRef,
    chatSyncScopeRef,
    chatMessageLoadSeqRef,
    chatSearchLoadSeqRef,
    chatMediaLoadSeqRef,
    chatContextSnapshotRef
  }
}
type ShowcaseChatUiInput = {
  currentChatRole: () => "merchant" | "user"
  merchantThreadSummaries: ShowcaseChatThreadSummaryUi[]
  activeConversationId: string
  storeProfileForUi: ShowcaseStoreProfile
  activeConversation: ChatConversation | null
  chatUiMessages: ShowcaseChatMessage[]
  chatDraft: string
  chatDraftImageUrls: string[]
  chatPendingProduct: ShowcaseChatProductShare | null
  chatPendingAppointment: ShowcaseChatAppointmentShare | null
  chatQuotedMessageId: string | null
  chatIsSending: boolean
  chatIsOpening: boolean
  chatStatusMessage: string | null
  snackbarMessage: string | null
  chatPollingEnabled: boolean
  chatEntryPollingEnabled: boolean
  chatSelectedMessageIds: string[]
  chatFindQuery: string
  chatFindResultIds: string[]
  chatFocusedMessageId: string | null
  chatScrollToMessageId: string | null
  chatScrollToMessageSignal: number
  chatScrollToBottomSignal: number
  chatFlashMessageId: string | null
  chatFlashSignal: number
  chatSearchResults: ChatSearchResult[]
  chatMediaItems: ChatMediaItem[]
  chatMediaPreviewUrls: string[]
  chatMediaPreviewIndex: number
  chatPinned: boolean
  chatMessageWindow: ChatMessageWindowRuntimeState
  chatMessagesPagination: ShowcasePaginationRuntimeState
  chatSearchPagination: ShowcasePaginationRuntimeState
  chatMediaPagination: ShowcasePaginationRuntimeState
}

export function buildShowcaseChatUiState(input: ShowcaseChatUiInput): ShowcaseChatUiState {
  const {
    currentChatRole,
    merchantThreadSummaries,
    activeConversationId,
    storeProfileForUi,
    activeConversation,
    chatUiMessages,
    chatDraft,
    chatDraftImageUrls,
    chatPendingProduct,
    chatPendingAppointment,
    chatQuotedMessageId,
    chatIsSending,
    chatIsOpening,
    chatStatusMessage,
    snackbarMessage,
    chatPollingEnabled,
    chatEntryPollingEnabled,
    chatSelectedMessageIds,
    chatFindQuery,
    chatFindResultIds,
    chatFocusedMessageId,
    chatScrollToMessageId,
    chatScrollToMessageSignal,
    chatScrollToBottomSignal,
    chatFlashMessageId,
    chatFlashSignal,
    chatSearchResults,
    chatMediaItems,
    chatMediaPreviewUrls,
    chatMediaPreviewIndex,
    chatPinned,
    chatMessageWindow,
    chatMessagesPagination,
    chatSearchPagination,
    chatMediaPagination,
  } = input

  const chatRoleForUi = currentChatRole()

  return {
    title: chatRoleForUi === 'merchant'
      ? merchantThreadSummaries.find(item => item.conversationId === activeConversationId)?.title || DEFAULT_CUSTOMER_NAME
      : storeProfileForUi.displayName,
    subtitle: chatRoleForUi === 'merchant'
      ? activeConversation?.clientId || ''
      : storeProfileForUi.tagline,
    messages: chatUiMessages,
    draft: chatDraft,
    draftImageUrls: chatDraftImageUrls,
    pendingProduct: chatPendingProduct,
    pendingAppointment: chatPendingAppointment,
    quotedMessageId: chatQuotedMessageId,
    isSending: chatIsSending || chatIsOpening,
    statusMessage: chatStatusMessage || snackbarMessage || (chatPollingEnabled || chatEntryPollingEnabled ? null : null),
    inputPlaceholder: DEFAULT_CHAT_INPUT_PLACEHOLDER,

    selectionMode: chatSelectedMessageIds.length > 0,
    selectedMessageIds: chatSelectedMessageIds,
    findQuery: chatFindQuery,
    findResultIds: chatFindResultIds,
    focusedMessageId: chatFocusedMessageId,
    scrollToMessageId: chatScrollToMessageId,
    scrollToMessageSignal: chatScrollToMessageSignal,
    scrollToBottomSignal: chatScrollToBottomSignal,
    flashMessageId: chatFlashMessageId,
    flashSignal: chatFlashSignal,
    searchResults: buildChatSearchResultsForUi(chatSearchResults),
    mediaItems: buildChatMediaItemsForUi(chatMediaItems),
    mediaPreviewUrls: chatMediaPreviewUrls,
    mediaPreviewIndex: clampIndex(chatMediaPreviewIndex, chatMediaPreviewUrls.length),
    pinned: chatPinned,
    canTogglePinned: chatRoleForUi === 'merchant',

    windowMode: chatMessageWindow.mode,
    anchorMessageId: chatMessageWindow.anchorMessageId,
    hasNewerMessages: chatMessageWindow.hasNewer,
    isLoadingNewerMessages: chatMessageWindow.isLoadingNewer,
    oldestMessageTimeMs: chatMessageWindow.oldestTimeMs,
    newestMessageTimeMs: chatMessageWindow.newestTimeMs,

    pagination: pageStateForUi({
      hasMore: chatMessageWindow.hasOlder,
      isLoadingMore: chatMessageWindow.isLoadingOlder || chatMessagesPagination.isLoadingMore
    }),
    searchPagination: pageStateForUi(chatSearchPagination),
    mediaPagination: pageStateForUi(chatMediaPagination)
  }
}


export function buildShowcaseChatDomainState(input: {
  chat: ReturnType<typeof useShowcaseChatState>
  role: "merchant" | "user"
  storeProfileForUi: ShowcaseStoreProfile
  chatUiMessages: ShowcaseChatMessage[]
}): ShowcaseChatUiStateDomain {
  const { chat, role, storeProfileForUi, chatUiMessages } = input
  const {
    activeConversationId,
    merchantChatThreads,
    chatPinned,
    chatIsSending,
    chatIsOpening,
    chatStatusMessage,
    chatDraft,
    chatDraftImageUrls,
    chatSelectedMessageIds,
    chatQuotedMessageId,
    chatFindQuery,
    chatFindResultIds,
    chatFocusedMessageId,
    chatFlashMessageId,
    chatFlashSignal,
    chatScrollToMessageId,
    chatScrollToMessageSignal,
    chatPendingProduct,
    chatPendingAppointment,
    chatMessageWindow,
    chatScrollToBottomSignal,
  } = chat
  const buildChatQuotePreviewForSend = (messageId: string | null) => resolveChatQuotePreviewForSend({ messageId, messages: chatUiMessages })
  function toChatDomainMessage(message: ShowcaseChatMessage): ShowcaseChatDomainMessageUi {
    const parsedPayload = parseNdjcChatPayload(message.body)
    const resolvedQuoteMessageId = message.quotedMessageId ?? parsedPayload.quoteMessageId

    return toShowcaseChatDomainMessage({
      message,
      quotePreviewText: buildChatQuotePreviewForSend(resolvedQuoteMessageId ?? null) || '',
      findQuery: chatFindQuery,
      findMatchIds: chatFindResultIds,
      focusedMessageId: chatFocusedMessageId
    })
  }

  return {
    title: role === 'merchant'
      ? merchantChatThreads.find(item => item.conversationId === activeConversationId)?.title || DEFAULT_CUSTOMER_NAME
      : storeProfileForUi.displayName || 'Showcase Store',
    subtitle: role === 'merchant' ? activeConversationId || '' : storeProfileForUi.tagline || '',
    useStoreTitle: role !== 'merchant',
    canTogglePinned: role === 'merchant',
    isPinned: chatPinned,
    isConnecting: false,
    isRefreshing: false,
    isSending: chatIsSending || chatIsOpening,

    isLoadingOlder: false,
    canLoadOlder: true,

    errorMessage: chatStatusMessage,

    conversationId: activeConversationId ?? null,
    draftText: chatDraft,

    draftImageUris: chatDraftImageUrls,
    pendingCameraUri: null,

    messages: chatUiMessages.map(toChatDomainMessage),

    quote: null,

    isSelectionMode: chatSelectedMessageIds.length > 0,
    selectedIds: chatSelectedMessageIds,

    quoteMessageId: chatQuotedMessageId,
    quotePreviewText: buildChatQuotePreviewForSend(chatQuotedMessageId ?? null) || '',
    quoteProduct: null,
    quoteAppointment: null,

    isSearchResults: Boolean(chatFindQuery.trim()),
    isFindOpen: Boolean(chatFindQuery.trim()),
    findQuery: chatFindQuery,

    globalSearchResults: [],

    findMatchIds: chatFindResultIds,
    findFocusedIndex: chatFocusedMessageId ? Math.max(chatFindResultIds.indexOf(chatFocusedMessageId), 0) : 0,

    flashMessageId: chatFlashMessageId,
    flashSignal: chatFlashSignal,

    scrollToMessageId: chatScrollToMessageId,
    scrollToMessageSignal: chatScrollToMessageSignal,

    pendingProduct: chatPendingProduct,
    pendingAppointment: chatPendingAppointment,

    newestCreatedAt: null,
    oldestCreatedAt: null,

    windowMode: chatMessageWindow.mode,
    anchorMessageId: chatMessageWindow.anchorMessageId,
    hasNewerMessages: chatMessageWindow.hasNewer,
    isLoadingNewerMessages: chatMessageWindow.isLoadingNewer,
    oldestMessageTimeMs: chatMessageWindow.oldestTimeMs,
    newestMessageTimeMs: chatMessageWindow.newestTimeMs,

    unreadCount: merchantChatThreads.find(item => item.conversationId === activeConversationId)?.unreadCount || 0,
    scrollToBottomSignal: chatScrollToBottomSignal,

    findFocusedId: chatFocusedMessageId,
    findScrollSignal: 0
  }
}


export function buildShowcaseChatUiMessages(input: {
  messages: ChatMessage[]
  role: 'merchant' | 'user'
  productsById: ReadonlyMap<string, ShowcaseChatProductShare>
  selectedIds: string[]
  hydrateAppointment: (appointment: ShowcaseChatAppointmentShare) => ShowcaseChatAppointmentShare
}): ShowcaseChatMessage[] {
  const { messages, role, productsById, selectedIds, hydrateAppointment } = input

  return messages.map(message => {
    const product = message.productDishId ? productsById.get(message.productDishId) || null : null
    const ui = chatMessageToUiMessage(message, role, product)
    const hydratedAppointment = ui.appointment ? hydrateAppointment(ui.appointment) : null

    return {
      ...ui,
      appointment: hydratedAppointment,
      selected: selectedIds.includes(message.id)
    }
  })
}

type ShowcaseChatVisibilityEffectsContext = Pick<ReturnType<typeof useShowcaseChatState>,
  'activeConversationId' | 'activeConversationIdRef' | 'setMerchantChatThreads' | 'chatMode'
> & {
  screen: ShowcaseScreenName
  clientId: string
  storeId: string
  currentChatRole: () => 'merchant' | 'user'
  startChatPolling: () => void
  stopChatPolling: () => void
  startChatDbObserve: () => void
  stopChatDbObserve: () => void
  syncChat: () => Promise<void>
  chatRepository: ShowcaseChatRepository
  acknowledgeVisibleClientConversation: (conversationId: string) => Promise<void>
  refreshChatEntryDotOnce: () => Promise<void>
  refreshMerchantChatListSilently: () => Promise<void>
}

export function useShowcaseChatVisibilityEffects(context: ShowcaseChatVisibilityEffectsContext): void {
  const {
    screen,
    activeConversationId,
    activeConversationIdRef,
    clientId,
    chatMode,
    currentChatRole,
    startChatPolling,
    stopChatPolling,
    startChatDbObserve,
    stopChatDbObserve,
    syncChat,
    chatRepository,
    storeId,
    setMerchantChatThreads,
    acknowledgeVisibleClientConversation,
    refreshChatEntryDotOnce,
    refreshMerchantChatListSilently
  } = context

  useEffect(() => {
    const postVisibleState = (visible: boolean): void => {
      postChatVisibilityToServiceWorker({
        visible,
        conversationId: activeConversationId,
        screen,
        clientId,
        chatRole: currentChatRole()
      })
    }

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible' && screen === ShowcaseScreens.Chat) {
        markRuntimeConversationVisible(activeConversationId)
        setRuntimeChatVisible(true)
        postVisibleState(true)
        return
      }

      postVisibleState(false)
    }

    const handleControllerChange = (): void => {
      if (screen !== ShowcaseScreens.Chat) return
      postVisibleState(true)
    }

    if (screen === ShowcaseScreens.Chat) {
      markRuntimeConversationVisible(activeConversationId)
      setRuntimeChatVisible(true)
      postVisibleState(true)
      startChatPolling()
      startChatDbObserve()

      if (isBrowser()) {
        window.document.addEventListener('visibilitychange', handleVisibilityChange)
        window.navigator.serviceWorker?.addEventListener('controllerchange', handleControllerChange)
      }

      const heartbeatTimer = isBrowser()
        ? window.setInterval(() => {
            postVisibleState(document.visibilityState === 'visible')
          }, NDJC_CHAT_VISIBILITY_HEARTBEAT_MS)
        : null

      return () => {
        if (heartbeatTimer != null && isBrowser()) {
          window.clearInterval(heartbeatTimer)
        }

        if (isBrowser()) {
          window.document.removeEventListener('visibilitychange', handleVisibilityChange)
          window.navigator.serviceWorker?.removeEventListener('controllerchange', handleControllerChange)
        }

        markRuntimeConversationRecentlySeen(activeConversationId)
        setRuntimeChatVisible(false)
        postVisibleState(false)
        stopChatPolling()
        stopChatDbObserve()
      }
    }

    markRuntimeConversationRecentlySeen(activeConversationId)
    setRuntimeChatVisible(false)
    postVisibleState(false)
    stopChatPolling()
    stopChatDbObserve()
    return undefined
  }, [screen, activeConversationId, clientId, chatMode])

  useEffect(() => {
    if (!isBrowser()) return undefined

    const serviceWorkerContainer = window.navigator.serviceWorker
    if (!serviceWorkerContainer) return undefined

    function handleServiceWorkerMessage(event: MessageEvent): void {
      const payload = event.data || {}

      if (!payload || payload.type !== 'NDJC_CHAT_PUSH_RECEIVED') {
        return
      }

      const pushedConversationId = String(payload.conversation_id || '').trim()
      const activeChatConversationId = activeConversationIdRef.current.trim()
      const isCurrentConversationVisible =
        screen === ShowcaseScreens.Chat &&
        pushedConversationId &&
        activeChatConversationId === pushedConversationId

      console.log('[NDJC_CHAT] Service Worker chat push received.', {
        pushedConversationId,
        screen,
        activeConversationId: activeChatConversationId,
        openAs: String(payload.open_as || payload.openAs || '').trim(),
        isCurrentConversationVisible
      })

      if (isCurrentConversationVisible) {
        void syncChat().then(async () => {
          if (currentChatRole() === 'merchant') {
            const traceId = `VM${Date.now()}_${pushedConversationId.slice(-4)}`

            await chatRepository.markUserMessagesReadToCloud(
              storeId,
              pushedConversationId,
              traceId
            )

            setMerchantChatThreads(current => current.map(thread => {
              if (thread.conversationId !== pushedConversationId) return thread

              return {
                ...thread,
                unreadCount: 0
              }
            }))

            return
          }

          await acknowledgeVisibleClientConversation(pushedConversationId)
        })

        return
      }

      void refreshChatEntryDotOnce()

      if (screen === ShowcaseScreens.MerchantChatList) {
        void refreshMerchantChatListSilently()
      }
    }

    serviceWorkerContainer.addEventListener('message', handleServiceWorkerMessage)

    return () => {
      serviceWorkerContainer.removeEventListener('message', handleServiceWorkerMessage)
    }
  }, [screen])
}
