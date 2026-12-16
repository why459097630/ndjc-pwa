'use client'

import { DEFAULT_CUSTOMER_NAME } from '../chat/showcaseChatModels'
import { DEFAULT_CHAT_INPUT_PLACEHOLDER, clampIndex, pageStateForUi } from './showcaseViewModelUtils'
import { buildChatSearchResultsForUi } from '../chat/showcaseChatSearchDomain'
import { buildChatMediaItemsForUi } from '../chat/showcaseChatMessageDomain'
import { type ShowcaseChatThreadSummaryUi, type ShowcaseStoreProfile, type ShowcaseChatMessage } from '../showcaseUiContract'
import { useRef, useState } from 'react'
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
} from '../showcaseUiState'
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

  const chatContextSnapshotRef = useRef<{
    conversationId: string
    previousScreen: ShowcaseScreenName
    isAdmin: boolean
    focusedMessageId: string | null
  } | null>(null)

  return {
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
