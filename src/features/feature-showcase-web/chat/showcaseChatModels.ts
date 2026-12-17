import { SHOWCASE_TABLES } from '../showcaseCloudConfig'
import type {
  ShowcaseChatAppointmentShare,
  ShowcaseChatProductShare,
  ShowcaseChatWindowMode
} from '../showcaseUiContract'

export const ShowcaseChatTables = {
  TABLE_CONVERSATIONS: SHOWCASE_TABLES.chatConversations,
  TABLE_MESSAGES: SHOWCASE_TABLES.chatMessages,
  SENDER_STORE: 'store',
  SENDER_CLIENT: 'client'
} as const

export type ShowcaseChatSender =
  | typeof ShowcaseChatTables.SENDER_STORE
  | typeof ShowcaseChatTables.SENDER_CLIENT

export type ShowcaseChatGlobalSearchResultUi = {
  conversationId: string
  messageId: string | null
  displayName: string
  senderLabel: string
  snippet: string
  timeMs: number
  timeText: string
  matchedInName: boolean
}

export type ChatSearchResult = {
  conversationId: string
  messageId: string | null
  senderLabel: string
  snippet: string
  createdAtText: string
  createdAtMs: number
  matchedInName: boolean
}

export type ChatMediaItem = {
  conversationId: string
  messageId: string
  url: string
  createdAtText: string
  createdAtMs: number
}

export type ChatMode = 'Client' | 'Merchant'

export type ChatMessageWindowRuntimeState = {
  mode: ShowcaseChatWindowMode
  anchorMessageId: string | null
  hasOlder: boolean
  hasNewer: boolean
  isLoadingOlder: boolean
  isLoadingNewer: boolean
  oldestTimeMs: number | null
  newestTimeMs: number | null
}

export const DEFAULT_CUSTOMER_NAME = 'Customer'

export function buildDefaultConversationId(storeId: string, clientId: string): string {
  return `cloud:${storeId}:${clientId}`
}

export function extractClientIdFromConversationId(conversationIdInput: string): string | null {
  const conversationId = conversationIdInput.trim()
  if (!conversationId) return null

  const parts = conversationId.split(':')
  if (parts.length >= 3 && parts[0] === 'cloud') {
    return parts[2] || null
  }

  return conversationId
}

export type ShowcaseChatMessage = {
  id: string
  conversationId: string
  sender: ShowcaseChatSender | string
  body: string
  createdAt: string | null
}

export type ShowcaseChatDirection = 'Incoming' | 'Outgoing'

export type ShowcaseChatSendStatus =
  | 'Idle'
  | 'Sending'
  | 'Sent'
  | 'Failed'

export type ShowcaseChatThreadSummaryUi = {
  threadId: string
  title: string
  lastPreview: string
  lastTimeText: string
  unreadCount: number
  isPinned: boolean
}

export type ShowcaseChatMessageUi = {
  id: string
  direction: ShowcaseChatDirection
  text: string
  timeText: string
  status: ShowcaseChatSendStatus
  isRead: boolean

  quoteMessageId: string | null
  quotePreviewText: string

  isPinned: boolean

  isFindOpen: boolean
  findQuery: string
  findMatchIds: string[]
  findFocusedId: string | null

  scrollToMessageId: string | null
  scrollToMessageSignal: number
}

export type ShowcaseChatQuoteUi = {
  messageId: string
  preview: string
}

export type ShowcaseChatUiStateDomain = {
  title: string
  subtitle: string
  useStoreTitle: boolean
  canTogglePinned: boolean
  isPinned: boolean
  isConnecting: boolean
  isRefreshing: boolean
  isSending: boolean

  isLoadingOlder: boolean
  canLoadOlder: boolean

  errorMessage: string | null

  conversationId: string | null
  draftText: string

  draftImageUris: string[]
  pendingCameraUri: string | null

  messages: ShowcaseChatMessageUi[]

  quote: ShowcaseChatQuoteUi | null

  isSelectionMode: boolean
  selectedIds: string[]

  quoteMessageId: string | null
  quotePreviewText: string
  quoteProduct: ShowcaseChatProductShare | null
  quoteAppointment: ShowcaseChatAppointmentShare | null

  isSearchResults: boolean
  isFindOpen: boolean
  findQuery: string

  globalSearchResults: ShowcaseChatGlobalSearchResultUi[]

  findMatchIds: string[]
  findFocusedIndex: number

  flashMessageId: string | null
  flashSignal: number

  scrollToMessageId: string | null
  scrollToMessageSignal: number

  pendingProduct: ShowcaseChatProductShare | null
  pendingAppointment: ShowcaseChatAppointmentShare | null

  newestCreatedAt: string | null
  oldestCreatedAt: string | null

  windowMode: ShowcaseChatWindowMode
  anchorMessageId: string | null
  hasNewerMessages: boolean
  isLoadingNewerMessages: boolean
  oldestMessageTimeMs: number | null
  newestMessageTimeMs: number | null

  unreadCount: number
  scrollToBottomSignal: number

  findFocusedId: string | null
  findScrollSignal: number
}

export function newLocalChatId(): string {
  const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`

  return `local_${randomId}`
}