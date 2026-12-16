import type { ShowcaseChatSearchResultUi } from '@/contracts/showcase-ui/chat'
import type { ChatMessageEntity } from './showcaseChatRepository'
import type { ChatSearchResult } from './showcaseChatModels'
import { parseNdjcChatPayload } from './showcaseChatDomain'
import { formatChatCreatedAtText } from './showcaseChatMessageDomain'

export function extractMainBodyForChatSearch(rawInput: string): string {
  const raw = String(rawInput || '').trim()

  if (!raw) return ''

  const parsedPayload = parseNdjcChatPayload(raw)
  const body = parsedPayload.body.trim()
  const productTitle = parsedPayload.product?.title?.trim() || ''

  if (body) return body
  if (productTitle) return productTitle
  if (parsedPayload.imageUris.length > 0) return 'Media message'

  return raw
}

export function buildChatSearchResultFromEntity(message: ChatMessageEntity, senderLabel: string): ChatSearchResult {
  const createdAtMs = Number(message.timeMs || 0)
  const snippet = extractMainBodyForChatSearch(message.text) || 'Message'

  return {
    conversationId: message.conversationId,
    messageId: message.id,
    senderLabel,
    snippet,
    createdAtText: formatChatCreatedAtText(createdAtMs) || '',
    createdAtMs,
    matchedInName: false
  }
}

export function mergeChatSearchResults(
  currentItems: ChatSearchResult[],
  nextItems: ChatSearchResult[]
): ChatSearchResult[] {
  const merged = new Map<string, ChatSearchResult>()

  currentItems.forEach(item => {
    const key = `${item.conversationId}:${item.messageId || 'name'}`
    if (!merged.has(key)) {
      merged.set(key, item)
    }
  })

  nextItems.forEach(item => {
    const key = `${item.conversationId}:${item.messageId || 'name'}`
    merged.set(key, item)
  })

  return Array.from(merged.values())
    .sort((left, right) => right.createdAtMs - left.createdAtMs)
}

export function buildChatSearchResultsForUi(chatSearchResults: ChatSearchResult[]): ShowcaseChatSearchResultUi[] {
  return chatSearchResults.map(result => ({
    conversationId: result.conversationId,
    messageId: result.messageId || '',
    senderLabel: result.senderLabel,
    createdAtText: result.createdAtText,
    snippet: result.snippet
  }))
}