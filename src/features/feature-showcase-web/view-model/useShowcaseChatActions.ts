'use client'

import { cancelQuote as cancelQuoteInDomain, closeFind as closeFindInDomain, deleteSelectedMessagesFromState, enterSelection as enterSelectionInDomain, exitSelection as exitSelectionInDomain, findNext as findNextInDomain, findPrev as findPrevInDomain, quoteMessage as quoteMessageInDomain, toggleSelection as toggleSelectionInDomain } from '../chat/showcaseChatDomain'
import type { Dispatch, SetStateAction } from 'react'
import type { ChatMessage } from '../showcaseCloudRepository'
import type { ShowcaseChatUiStateDomain, ChatSearchResult } from '../chat/showcaseChatModels'
import type { ShowcaseChatRepository } from '../chat/showcaseChatRepository'
import type { ShowcaseChatProductShare, ShowcaseChatAppointmentShare, ShowcaseScreenName } from '../showcaseUiContract'
import type { ShowcasePaginationRuntimeState } from './showcaseViewModelUtils'

import type {
  ShowcaseChatActions,
  ShowcaseChatMediaActions,
  ShowcaseMerchantChatListActions
} from '../showcaseUiContract'

type ShowcaseChatActionObjectsContext = Record<string, any>

type ShowcaseChatInteractionContext = {
  buildCurrentChatDomainState: () => ShowcaseChatUiStateDomain
  applyChatDomainInteractionState: (state: ShowcaseChatUiStateDomain) => void
  buildChatQuotePreviewForSend: (id: string | null) => string | null
  updateChatDraftPersistence: (draft: string, images?: string[], product?: ShowcaseChatProductShare | null, quoteId?: string | null, appointment?: ShowcaseChatAppointmentShare | null) => void
  chatDraft: string
  chatDraftImageUrls: string[]
  chatSelectedMessageIds: string[]
  storeId: string
  chatRepository: ShowcaseChatRepository
  syncChat: () => Promise<void>
  showSnackbar: (message: string) => void
  chatBackTargetRef: { current: ShowcaseScreenName }
  chatBackTargetBeforeSearchRef: { current: ShowcaseScreenName }
  chatSearchBackTargetRef: { current: ShowcaseScreenName }
  chatSearchLoadSeqRef: { current: number }
  setChatMessages: Dispatch<SetStateAction<ChatMessage[]>>
  setChatSelectedMessageIds: Dispatch<SetStateAction<string[]>>
  setChatQuotedMessageId: (value: string | null) => void
  setChatPendingProduct: (value: ShowcaseChatProductShare | null) => void
  setChatPendingAppointment: (value: ShowcaseChatAppointmentShare | null) => void
  setChatStatusMessage: (value: string | null) => void
  setChatSearchResults: (value: ChatSearchResult[]) => void
  setChatSearchPagination: (value: ShowcasePaginationRuntimeState) => void
  setPreviousScreen: (value: ShowcaseScreenName) => void
  setScreen: (value: ShowcaseScreenName) => void
}

export function createShowcaseChatActionObjects(ctx: ShowcaseChatActionObjectsContext & ShowcaseChatInteractionContext): {
  chatActions: ShowcaseChatActions
  chatMediaActions: ShowcaseChatMediaActions
  merchantChatListActions: ShowcaseMerchantChatListActions
  chatCloseSearchResults: () => void
} {
  const {
    buildCurrentChatDomainState,
    applyChatDomainInteractionState,
    buildChatQuotePreviewForSend,
    updateChatDraftPersistence,
    chatDraft,
    chatDraftImageUrls,
    chatSelectedMessageIds,
    storeId,
    chatRepository,
    syncChat,
    showSnackbar,
    chatBackTargetRef,
    chatBackTargetBeforeSearchRef,
    chatSearchBackTargetRef,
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

  const chatActions: ShowcaseChatActions = {
    ...ctx.bottomNavigationActions,

    onCopy: ctx.copyText,

    onUseProductCardAsPending: ctx.chatUseProductCardAsPending,

    onUseAppointmentCardAsPending: ctx.setPendingAppointmentForChat,

    onJumpToMessage: ctx.chatJumpToMessageFromQuote,

    onBackToHome: ctx.closeToHome,

    onBack: ctx.handleShowcaseBack,

    onDraftChange: ctx.onChatDraftChange,

    onSend: () => {
      void ctx.sendChat()
    },

    onRetry: (messageId: string) => {
      void ctx.retryChatMessage(messageId)
    },

    onRefresh: () => {
      void ctx.refreshChatLatest()
    },

    onLoadOlderMessages: () => {
      void ctx.loadOlderChatMessages()
    },

    onLoadNewerMessages: () => {
      void ctx.loadNewerChatMessages()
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

    onOpenMediaGallery: ctx.chatOpenMediaGallery,

    onOpenImagePreview: ctx.chatOpenImagePreview,

    onJumpToFoundMessage: ctx.chatJumpToFoundMessage,

    onOpenThreadFromSearch: ctx.chatOpenThreadFromSearch,

    onLoadMoreSearchResults: () => {
      void ctx.loadMoreChatSearchResults()
    },

    onLoadMoreMediaItems: () => {
      void ctx.loadMoreChatMediaItems()
    },

    onTogglePinned: ctx.chatTogglePinned,

    onOpenFind: ctx.chatOpenFind,

    onCloseFind: chatCloseFind,

    onFindQueryChange: ctx.chatFindQueryChange,

    onFindNext: chatFindNext,

    onFindPrev: chatFindPrev,

    onPickImages: values => {
      void ctx.onChatImagesSelected(values)
    },

    onOpenCamera: () => {
      const uri = ctx.prepareChatCameraCapture(ctx.storeId)
      if (!uri) {
        ctx.onChatFullCameraUnavailable()
      }
    },

    onCameraCaptured: value => {
      void ctx.onChatCameraResult(value)
    },

    onRemoveDraftImage: ctx.chatRemoveDraftImage,

    onSavePreviewImage: ctx.saveChatPreviewImage,

    onSendPendingProduct: () => {
      void ctx.sendPendingProductShare()
    },

    onClearPendingProduct: () => {
      ctx.chatUseProductCardAsPending(null)
    },

    onSendPendingAppointment: () => {
      void ctx.sendPendingAppointmentShare()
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
      void ctx.loadMoreChatMediaItems()
    },

    onSavePreviewImage: ctx.savePreviewImage
  }

  const merchantChatListActions: ShowcaseMerchantChatListActions = {
    onBackToHome: ctx.closeMerchantChatListToHome,

    onBack: ctx.handleShowcaseBack,

    onRefresh: () => {
      void ctx.refreshMerchantChatListByUser()
    },

    onLoadMore: () => {
      void ctx.loadMoreMerchantChatThreads()
    },

    onSearchQueryChange: value => {
      ctx.setMerchantChatListSearchQuery(value)
    },

    onOpenThread: (threadId, title) => {
      void ctx.openMerchantThread(threadId, title)
    },

    onDeleteThread: threadId => {
      return ctx.merchantChatListDeleteThread(threadId)
    },

    onTogglePin: (threadId, pinned) => {
      void ctx.merchantChatListTogglePin(threadId, pinned)
    },

    onRenameThread: (threadId, newName) => {
      return ctx.merchantChatListRenameThread(threadId, newName)
    }
  }

  return {
    chatActions,
    chatMediaActions,
    merchantChatListActions,
    chatCloseSearchResults
  }
}
