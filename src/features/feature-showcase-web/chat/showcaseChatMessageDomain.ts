import type { ChatMessage } from '../showcaseCloudRepository'
import type { ChatMessageEntity, ChatMessagesAroundMessageResult } from './showcaseChatRepository'
import type {
  ShowcaseChatMediaItemUi,
  ShowcaseChatMessage,
  ShowcaseChatMessageMediaDisplay,
  ShowcaseChatProductShare,
  ShowcaseChatQuoteDisplay
} from '@/contracts/showcase-ui/chat'
import { getDishTitle, mergeUniqueById, type DemoDish } from '../showcaseModels'
import { buildDishPriceTextSnapshot } from '../catalog/showcaseCatalogDomain'
import {
  createRemoteOnlyShowcaseImageVariants,
  selectChatImageUrls,
  selectDishImageUrl,
  selectShowcaseImageBlurDataUrl,
  selectShowcaseImageVariantList
} from '../showcaseImageVariants'
import { formatShowcaseDateTime } from '../showcaseDateTime'
import {
  chatProductShareFromParsedProduct,
  parseNdjcChatPayload,
  parseNdjcProductBlock,
  quotePreviewTextFromMessage
} from './showcaseChatDomain'
import type { ChatMediaItem, ChatMessageWindowRuntimeState } from './showcaseChatModels'

export const CHAT_LATEST_WINDOW_MAX_MESSAGES = 180
export const CHAT_AROUND_MESSAGE_WINDOW_MAX_MESSAGES = 240

export function formatChatCreatedAtText(value: number | null | undefined): string {
  return formatShowcaseDateTime(value)
}

export function getChatMessageWindowBounds(messages: ChatMessage[]): {
  oldestTimeMs: number | null
  newestTimeMs: number | null
} {
  const times = messages
    .map(message => Number(message.createdAt || 0))
    .filter(value => Number.isFinite(value) && value > 0)
    .sort((left, right) => left - right)

  if (times.length === 0) {
    return {
      oldestTimeMs: null,
      newestTimeMs: null
    }
  }

  return {
    oldestTimeMs: times[0],
    newestTimeMs: times[times.length - 1]
  }
}

export function sortChatMessagesByCreatedAtAsc<T extends { createdAt?: number | null; id: string }>(items: T[]): T[] {
  return items.slice().sort((left, right) => {
    const leftTime = Number(left.createdAt || 0)
    const rightTime = Number(right.createdAt || 0)

    if (leftTime !== rightTime) return leftTime - rightTime

    return left.id.localeCompare(right.id)
  })
}

export function limitChatMessagesForActiveWindow(
  messages: ChatMessage[],
  activeWindow: ChatMessageWindowRuntimeState
): ChatMessage[] {
  const sortedMessages = sortChatMessagesByCreatedAtAsc(messages)
  const limit = activeWindow.mode === 'aroundMessage'
    ? CHAT_AROUND_MESSAGE_WINDOW_MAX_MESSAGES
    : CHAT_LATEST_WINDOW_MAX_MESSAGES

  if (sortedMessages.length <= limit) return sortedMessages

  if (activeWindow.mode === 'aroundMessage' && activeWindow.anchorMessageId) {
    const anchorIndex = sortedMessages.findIndex(message => message.id === activeWindow.anchorMessageId)

    if (anchorIndex >= 0) {
      const halfWindow = Math.floor(limit / 2)
      const start = Math.max(0, Math.min(anchorIndex - halfWindow, sortedMessages.length - limit))
      const end = Math.min(sortedMessages.length, start + limit)

      return sortedMessages.slice(start, end)
    }
  }

  return sortedMessages.slice(-limit)
}

export function mergeChatHistoryPage(
  current: ChatMessage[], conversationId: string, page: ChatMessage[], direction: 'older' | 'newer'
): { messages: ChatMessage[]; trimmed: boolean } {
  const all = sortChatMessagesByCreatedAtAsc(mergeUniqueById(
    current.filter(message => message.conversationId === conversationId), page
  ))
  const limit = CHAT_AROUND_MESSAGE_WINDOW_MAX_MESSAGES
  return {
    messages: direction === 'older' ? all.slice(0, limit) : all.slice(-limit),
    trimmed: all.length > limit
  }
}

export function mergeChatMessagesForConversation(
  currentMessages: ChatMessage[],
  conversationIdInput: string,
  nextMessages: ChatMessage[],
  activeWindow: ChatMessageWindowRuntimeState
): ChatMessage[] {
  const conversationId = String(conversationIdInput || '').trim()

  if (!conversationId) {
    return limitChatMessagesForActiveWindow(
      mergeUniqueById(currentMessages, nextMessages),
      activeWindow
    )
  }

  const currentConversationMessages = currentMessages.filter(message => message.conversationId === conversationId)

  return limitChatMessagesForActiveWindow(
    mergeUniqueById(currentConversationMessages, nextMessages),
    activeWindow
  )
}

export function chatEntityToCloudMessage(entity: ChatMessageEntity, nowMillis: () => number): ChatMessage {
  const parsed = parseNdjcChatPayload(entity.text)
  const senderRole = entity.role === 'client' ? 'user' : entity.role

  return {
    id: entity.id,
    storeId: entity.storeId,
    conversationId: entity.conversationId,
    senderRole,
    senderId: null,
    body: entity.text,
    imageUrls: parsed.imageUris,
    productDishId: parsed.product?.dishId || null,
    quotedMessageId: parsed.quoteMessageId,
    createdAt: entity.timeMs > 0 ? entity.timeMs : null,
    readAt: entity.isRead ? entity.timeMs || nowMillis() : null,
    localStatus: entity.status
  }
}

export function buildLocalChatMessageWindow(
  localMessages: ChatMessageEntity[],
  pageSize: number,
  nowMillis: () => number
): {
  messages: ChatMessage[]
  nextWindow: ChatMessageWindowRuntimeState
  nextPaginationState: { nextOffset: number; hasMore: boolean; isLoadingMore: boolean }
} {
  const messages = limitChatMessagesForActiveWindow(
    localMessages.map(entity => chatEntityToCloudMessage(entity, nowMillis)),
    {
      mode: 'latest',
      anchorMessageId: null,
      hasOlder: localMessages.length >= pageSize,
      hasNewer: false,
      isLoadingOlder: false,
      isLoadingNewer: false,
      oldestTimeMs: null,
      newestTimeMs: null
    }
  )
  const bounds = getChatMessageWindowBounds(messages)

  const nextWindow: ChatMessageWindowRuntimeState = {
    mode: 'latest',
    anchorMessageId: null,
    hasOlder: localMessages.length >= pageSize,
    hasNewer: false,
    isLoadingOlder: false,
    isLoadingNewer: false,
    oldestTimeMs: bounds.oldestTimeMs,
    newestTimeMs: bounds.newestTimeMs
  }

  const nextPaginationState = {
    nextOffset: localMessages.length,
    hasMore: localMessages.length >= pageSize,
    isLoadingMore: false
  }

  return { messages, nextWindow, nextPaginationState }
}

export function buildAroundChatMessageWindow(
  result: Pick<ChatMessagesAroundMessageResult, 'messages' | 'hasOlder' | 'hasNewer' | 'oldestTimeMs' | 'newestTimeMs'>,
  messageId: string,
  nowMillis: () => number
): {
  messages: ChatMessage[]
  nextWindow: ChatMessageWindowRuntimeState
  nextPaginationState: { nextOffset: number; hasMore: boolean; isLoadingMore: boolean }
} {
  const messages = limitChatMessagesForActiveWindow(
    result.messages.map(entity => chatEntityToCloudMessage(entity, nowMillis)),
    {
      mode: 'aroundMessage',
      anchorMessageId: messageId,
      hasOlder: result.hasOlder,
      hasNewer: result.hasNewer,
      isLoadingOlder: false,
      isLoadingNewer: false,
      oldestTimeMs: result.oldestTimeMs,
      newestTimeMs: result.newestTimeMs
    }
  )
  const bounds = getChatMessageWindowBounds(messages)
  const nextWindow: ChatMessageWindowRuntimeState = {
    mode: 'aroundMessage',
    anchorMessageId: messageId,
    hasOlder: result.hasOlder,
    hasNewer: result.hasNewer,
    isLoadingOlder: false,
    isLoadingNewer: false,
    oldestTimeMs: result.oldestTimeMs ?? bounds.oldestTimeMs,
    newestTimeMs: result.newestTimeMs ?? bounds.newestTimeMs
  }
  const nextPaginationState = {
    nextOffset: messages.length,
    hasMore: result.hasOlder,
    isLoadingMore: false
  }

  return { messages, nextWindow, nextPaginationState }
}

export function buildChatMessageMediaItems(messages: ChatMessage[], conversationId: string): ChatMediaItem[] {
  return messages.flatMap(message => message.imageUrls
    .map(url => url.trim())
    .filter(Boolean)
    .map(url => ({
      conversationId,
      messageId: message.id,
      url,
      createdAtText: formatChatCreatedAtText(message.createdAt),
      createdAtMs: Number(message.createdAt || 0)
    }))
  )
}

export function buildChatMediaItemsFromEntity(message: ChatMessageEntity): ChatMediaItem[] {
  const parsedPayload = parseNdjcChatPayload(message.text)
  const createdAtMs = Number(message.timeMs || 0)
  const createdAtText = formatChatCreatedAtText(createdAtMs) || ''
  const imageUrls = Array.from(new Set(parsedPayload.imageUris
    .map(url => String(url || '').trim())
    .filter(Boolean)
  ))

  return imageUrls.map(url => ({
    conversationId: message.conversationId,
    messageId: message.id,
    url,
    createdAtText,
    createdAtMs
  }))
}

export function mergeChatMediaItems(
  currentItems: ChatMediaItem[],
  nextItems: ChatMediaItem[]
): ChatMediaItem[] {
  const merged = new Map<string, ChatMediaItem>()

  currentItems.forEach(item => {
    const key = `${item.conversationId}:${item.messageId}:${item.url}`
    if (!merged.has(key)) {
      merged.set(key, item)
    }
  })

  nextItems.forEach(item => {
    const key = `${item.conversationId}:${item.messageId}:${item.url}`
    merged.set(key, item)
  })

  return Array.from(merged.values())
    .sort((left, right) => right.createdAtMs - left.createdAtMs)
}

export function buildChatMediaItemsForUi(chatMediaItems: ChatMediaItem[]): ShowcaseChatMediaItemUi[] {
  type SortableChatMediaItem = ShowcaseChatMediaItemUi & {
    createdAtMsForSort: number
  }

  function formatChatMediaDayKey(timeMs: number): string {
    const date = new Date(timeMs)

    if (Number.isNaN(date.getTime())) {
      return 'Unknown date'
    }

    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
  }

  const byUrl = new Map<string, SortableChatMediaItem>()

  chatMediaItems.forEach((item, itemIndex) => {
    const url = String(item.url || '').trim()
    const createdAtMs = Number(item.createdAtMs || 0) || itemIndex * 1000

    if (!url) return

    const current = byUrl.get(url)

    const nextItem: SortableChatMediaItem = {
      conversationId: item.conversationId,
      messageId: item.messageId,
      url,
      dayKey: formatChatMediaDayKey(createdAtMs),
      createdAtText: item.createdAtText,
      createdAtMsForSort: createdAtMs
    }

    if (!current || nextItem.createdAtMsForSort > current.createdAtMsForSort) {
      byUrl.set(url, nextItem)
    }
  })

  return Array.from(byUrl.values())
    .sort((left, right) => right.createdAtMsForSort - left.createdAtMsForSort)
    .map(item => ({
      conversationId: item.conversationId,
      messageId: item.messageId,
      url: item.url,
      dayKey: item.dayKey,
      createdAtText: item.createdAtText
    }))
}

export function buildChatProductShareFromDish(dish: DemoDish): ShowcaseChatProductShare {
  const priceSnapshot = buildDishPriceTextSnapshot(dish)

  return {
    dishId: dish.id,
    title: getDishTitle(dish),
    price: priceSnapshot.priceText,
    originalPriceText: priceSnapshot.originalPriceText,
    discountPriceText: priceSnapshot.discountPriceText,
    imageUrl: selectDishImageUrl(dish, 'list'),
    imageVariants: dish.imageVariants ?? null,
    isRecommended: Boolean(dish.isRecommended)
  }
}

export function chatMessageToUiMessage(message: ChatMessage, currentRole: 'merchant' | 'user', product: ShowcaseChatProductShare | null): ShowcaseChatMessage {
  const outgoing = message.senderRole === currentRole
  const parsedPayload = parseNdjcChatPayload(message.body)
  const localStatus = String(message.localStatus || 'sent').trim().toLowerCase()
  const isSending = localStatus === 'sending'
  const isFailed = localStatus === 'failed'
  const statusText = outgoing
    ? isFailed
      ? 'Failed to send'
      : isSending
        ? 'Sending...'
        : message.readAt
          ? 'Sent · Read'
          : 'Sent · Unread'
    : null
  const payloadProduct = parsedPayload.product
    ? {
        dishId: parsedPayload.product.dishId,
        title: parsedPayload.product.title,
        price: parsedPayload.product.price,
        originalPriceText: parsedPayload.product.originalPriceText,
        discountPriceText: parsedPayload.product.discountPriceText,
        imageUrl: parsedPayload.product.imageUrl,
        imageVariants: parsedPayload.product.imageVariants ?? createRemoteOnlyShowcaseImageVariants(parsedPayload.product.imageUrl),
        isRecommended: parsedPayload.product.isRecommended
      }
    : null
  const payloadAppointment = parsedPayload.appointment
    ? {
        appointmentId: parsedPayload.appointment.appointmentId,
        title: parsedPayload.appointment.title,
        preferredDate: parsedPayload.appointment.preferredDate,
        preferredTime: parsedPayload.appointment.preferredTime,
        statusLabel: parsedPayload.appointment.statusLabel,
        cancelledBy: parsedPayload.appointment.cancelledBy,
        cancelledAt: parsedPayload.appointment.cancelledAt,
        imageUrl: parsedPayload.appointment.imageUrl,
        imageVariants: parsedPayload.appointment.imageVariants ?? createRemoteOnlyShowcaseImageVariants(parsedPayload.appointment.imageUrl),
        customerName: parsedPayload.appointment.customerName,
        customerContact: parsedPayload.appointment.customerContact,
        note: parsedPayload.appointment.note,
        sourceDishId: parsedPayload.appointment.sourceDishId,
        priceText: parsedPayload.appointment.priceText,
        originalPriceText: parsedPayload.appointment.originalPriceText,
        discountPriceText: parsedPayload.appointment.discountPriceText,
        categoryText: parsedPayload.appointment.categoryText,
        itemAvailable: parsedPayload.appointment.itemAvailable,
        createdAtText: parsedPayload.appointment.createdAtText
      }
    : null

  return {
    id: message.id,
    body: parsedPayload.body,
    createdAtText: formatChatCreatedAtText(message.createdAt) || '',
    outgoing,
    statusText,
    imageUrls: Array.from(new Set([
      ...message.imageUrls,
      ...parsedPayload.imageUris
    ].map(url => String(url || '').trim()).filter(Boolean))),
    imageVariants: parsedPayload.imageVariants,
    product: product || payloadProduct,
    appointment: payloadAppointment,
    quotedMessageId: message.quotedMessageId || parsedPayload.quoteMessageId,
    quotePreviewText: parsedPayload.quotePreview,
    failed: isFailed,
    selected: false
  }
}

export function buildChatMessageMediaDisplay(message: ShowcaseChatMessage): ShowcaseChatMessageMediaDisplay {
  const thumbnails = selectShowcaseImageVariantList(message.imageVariants, 'chatThumb')
  const previews = selectShowcaseImageVariantList(message.imageVariants, 'chatPreview')

  return {
    thumbnailUrls: thumbnails.length ? thumbnails : selectChatImageUrls(message.imageUrls, 'chatThumb'),
    previewUrls: previews.length ? previews : selectChatImageUrls(message.imageUrls, 'chatPreview'),
    blurDataUrls: (message.imageVariants || []).map(selectShowcaseImageBlurDataUrl)
  }
}

export function buildChatQuoteDisplay(
  message: ShowcaseChatMessage,
  messagesById: ReadonlyMap<string, ShowcaseChatMessage>
): ShowcaseChatQuoteDisplay {
  const directPreview = String(message.quotePreviewText || '').trim()
  const parsedProduct = directPreview ? parseNdjcProductBlock(directPreview) : null
  const quotedId = message.quotedMessageId?.trim()
  const quoted = quotedId ? messagesById.get(quotedId) : undefined

  return {
    text: parsedProduct
      ? parsedProduct.title || 'Shared item'
      : directPreview || (quoted ? quotePreviewTextFromMessage(quoted) : ''),
    product: parsedProduct
      ? chatProductShareFromParsedProduct(parsedProduct)
      : quoted?.product || null
  }
}

