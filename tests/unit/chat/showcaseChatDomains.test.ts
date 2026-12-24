import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CHAT_AROUND_MESSAGE_WINDOW_MAX_MESSAGES,
  CHAT_LATEST_WINDOW_MAX_MESSAGES,
  buildAroundChatMessageWindow,
  buildChatMediaItemsForUi,
  buildChatMediaItemsFromEntity,
  buildChatMessageMediaItems,
  buildChatProductShareFromDish,
  buildLocalChatMessageWindow,
  chatEntityToCloudMessage,
  chatMessageToUiMessage,
  formatChatCreatedAtText,
  getChatMessageWindowBounds,
  limitChatMessagesForActiveWindow,
  mergeChatMediaItems,
  mergeChatHistoryPage,
  mergeChatMessagesForConversation,
  sortChatMessagesByCreatedAtAsc
} from '../../../src/features/feature-showcase-web/chat/showcaseChatMessageDomain'
import {
  buildChatSearchResultFromEntity,
  buildChatSearchResultsForUi,
  extractMainBodyForChatSearch,
  mergeChatSearchResults
} from '../../../src/features/feature-showcase-web/chat/showcaseChatSearchDomain'
import {
  buildMerchantThreadsWithLocalMeta,
  buildThreadPreview,
  chatThreadSummaryToUi,
  extractMainBodyForChatListSearch,
  mergeMerchantThreadSummariesByConversationId,
  searchMessagesAndNames
} from '../../../src/features/feature-showcase-web/chat/showcaseChatListDomain'
import {
  extractPlainTextFromChatText,
  enterSelection, toggleSelection, deleteSelectedMessagesFromState,
  buildPendingProductShareSendPlan,
  onFindQueryChange, findNext, findPrev, closeFind,
  buildNdjcAppointmentSharePayload,
  buildNdjcChatPayload,
  buildNdjcProductSharePayload,
  parseNdjcChatPayload,
  parseNdjcChatPayloadUi,
  parseNdjcProductBlock,
  parseNdjcQuotePayloadUi,
  quotePreviewTextFromMessage
} from '../../../src/features/feature-showcase-web/chat/showcaseChatDomain'
import {
  buildChatMessageMediaDisplay,
  buildChatQuoteDisplay
} from '../../../src/features/feature-showcase-web/chat/showcaseChatMessageDomain'
import {
  buildDefaultConversationId,
  extractClientIdFromConversationId,
  type ChatMediaItem,
  type ChatMessageWindowRuntimeState,
  type ChatSearchResult
} from '../../../src/features/feature-showcase-web/chat/showcaseChatModels'
import {
  createDefaultDemoDish,
  createDefaultShowcaseImageVariants,
  mergeUniqueById
} from '../../../src/features/feature-showcase-web/showcaseModels'
import { formatShowcaseDateTime } from '../../../src/features/feature-showcase-web/showcaseDateTime'
import type { ChatMessage, ChatThreadSummary } from '../../../src/features/feature-showcase-web/showcaseCloudRepository'
import type { ChatMessageEntity, ChatThreadMetaEntity } from '../../../src/features/feature-showcase-web/chat/showcaseChatRepository'
import type { ShowcaseChatAppointmentShare, ShowcaseChatMessage } from '../../../src/contracts/showcase-ui/chat'

const latest: ChatMessageWindowRuntimeState = {
  mode: 'latest', anchorMessageId: null, hasOlder: false, hasNewer: false,
  isLoadingOlder: false, isLoadingNewer: false, oldestTimeMs: null, newestTimeMs: null
}

function displayMessage(id: string, overrides: Partial<ShowcaseChatMessage> = {}): ShowcaseChatMessage {
  return {
    id,
    body: '',
    createdAtText: 'Today',
    outgoing: false,
    statusText: null,
    imageUrls: [],
    product: null,
    appointment: null,
    ...overrides
  }
}

test('legacy chat payload exports preserve tagged and older formats', () => {
  assert.deepEqual(parseNdjcQuotePayloadUi('⟪Q⟫\nmessage-1\nHello\n⟪/Q⟫Body'), {
    quotedMessageId: 'message-1',
    quotedText: 'Hello'
  })
  assert.deepEqual(parseNdjcQuotePayloadUi('[quote:old-id][quoteText]Old text[/quoteText]'), {
    quotedMessageId: 'old-id',
    quotedText: 'Old text'
  })
  assert.equal(parseNdjcProductBlock('⟪P⟫\nitem-1|Tea|12||1\n⟪/P⟫')?.title, 'Tea')
  assert.equal(parseNdjcProductBlock('[product]item-2|Cake|8[/product]')?.dishId, 'item-2')
  assert.equal(parseNdjcProductBlock('dishId=old;title=Tea;price=12;')?.title, 'Tea')
  assert.deepEqual(parseNdjcChatPayloadUi('Hello ⟪P⟫a|Tea⟪/P⟫'), {
    body: 'Hello', productBlock: 'a|Tea', quoteBlock: null, imageUrls: []
  })
})

test('chat quote display resolves direct products, message references and missing messages', () => {
  const quoted = displayMessage('quoted', { body: '  Hello  ' })
  const byId = new Map([[quoted.id, quoted]])
  assert.deepEqual(buildChatQuoteDisplay(displayMessage('reply', { quotedMessageId: 'quoted' }), byId), {
    text: 'Hello', product: null
  })
  assert.deepEqual(buildChatQuoteDisplay(displayMessage('reply', { quotedMessageId: 'missing' }), byId), {
    text: '', product: null
  })
  const product = buildChatQuoteDisplay(displayMessage('reply', {
    quotedMessageId: 'quoted',
    quotePreviewText: '⟪P⟫\nitem-1|Tea|12||1\n⟪/P⟫'
  }), byId)
  assert.equal(product.text, 'Tea')
  assert.equal(product.product?.dishId, 'item-1')
  assert.equal(product.product?.isRecommended, true)
  assert.equal(quotePreviewTextFromMessage(displayMessage('photo', { imageUrls: ['https://example.com/photo.png'] })), 'Photo')
})

test('chat media display uses variants and preserves URL fallback @MEDIA-01 @CHAT-03', () => {
  const message = displayMessage('photo', {
    imageUrls: ['https://example.com/fallback.png'],
    imageVariants: [{
      originalUrl: 'https://example.com/original.png',
      largeUrl: 'https://example.com/large.png',
      mediumUrl: 'https://example.com/medium.png',
      thumbUrl: 'https://example.com/thumb.png',
      blurDataUrl: 'data:image/png;base64,AAAA'
    }]
  })
  const display = buildChatMessageMediaDisplay(message)
  assert.deepEqual(display.thumbnailUrls, ['https://example.com/medium.png'])
  assert.deepEqual(display.previewUrls, ['https://example.com/original.png'])
  assert.deepEqual(display.blurDataUrls, ['data:image/png;base64,AAAA'])
  const fallback = buildChatMessageMediaDisplay(displayMessage('fallback', {
    imageUrls: [' https://example.com/fallback.png ', 'https://example.com/fallback.png']
  }))
  assert.deepEqual(fallback.thumbnailUrls, ['https://example.com/fallback.png'])
  assert.deepEqual(fallback.previewUrls, ['https://example.com/fallback.png'])
})

function entity(id: string, timeMs: number, input: Partial<ChatMessageEntity> = {}): ChatMessageEntity {
  return {
    id, timeMs, storeId: 'shop', conversationId: 'cloud:shop:c1', clientId: 'c1',
    role: 'client', direction: 'out', text: id, status: 'sent', isRead: false,
    ...input
  }
}

function message(id: string, createdAt: number | null, input: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id, createdAt, storeId: 'shop', conversationId: 'cloud:shop:c1', senderRole: 'user',
    senderId: null, body: id, imageUrls: [], productDishId: null, quotedMessageId: null,
    readAt: null, ...input
  }
}

function thread(conversationId: string, input: Partial<ChatThreadSummary> = {}): ChatThreadSummary {
  return {
    conversationId, storeId: 'shop', clientId: 'c1', title: 'Kim', lastMessage: 'Hello',
    lastMessageAt: 100, unreadCount: 0, pinned: false, customerSeq: 1, ...input
  }
}

const product = {
  dishId: 'cut', title: 'Hair cut', price: '$15', originalPriceText: '$20',
  discountPriceText: '$15', imageUrl: 'photo', isRecommended: true
}

const appointment: ShowcaseChatAppointmentShare = {
  appointmentId: 'one', title: 'Cut', preferredDate: '2024-02-28', preferredTime: '10:00',
  statusLabel: 'Confirmed', cancelledBy: null, cancelledAt: null, imageUrl: 'photo',
  customerName: 'Kim', customerContact: '555', note: '', sourceDishId: 'cut',
  priceText: '$15', originalPriceText: '$20', discountPriceText: '$15',
  categoryText: 'Hair', itemAvailable: true, createdAtText: 'Just now'
}

test('message ordering and bounds retain tie breaking and ignore invalid bounds @CHAT-01', () => {
  const items = [
    message('z', 200), message('b', 100), message('a', 100), message('null', null),
    message('negative', -1), message('zero', 0)
  ]
  const order = items.map(m => m.id)
  assert.deepEqual(sortChatMessagesByCreatedAtAsc(items).map(m => m.id), [
    'negative', 'null', 'zero', 'a', 'b', 'z'
  ])
  assert.deepEqual(items.map(m => m.id), order)
  assert.deepEqual(getChatMessageWindowBounds([...items, message('nan', NaN), message('inf', Infinity)]), {
    oldestTimeMs: 100, newestTimeMs: 200
  })
  assert.deepEqual(getChatMessageWindowBounds([message('zero', 0), message('nan', NaN)]), {
    oldestTimeMs: null, newestTimeMs: null
  })
})

test('latest and anchored message windows preserve the existing limits and fallback', () => {
  const items = Array.from({ length: 400 }, (_, i) => message('m' + i, i + 1)).reverse()
  assert.equal(CHAT_LATEST_WINDOW_MAX_MESSAGES, 180)
  assert.equal(CHAT_AROUND_MESSAGE_WINDOW_MAX_MESSAGES, 240)
  assert.deepEqual(limitChatMessagesForActiveWindow(items, latest).map(m => m.createdAt),
    Array.from({ length: 180 }, (_, i) => i + 221))
  for (const [anchorMessageId, start] of [['m0', 1], ['m200', 81], ['m399', 161], ['missing', 161]] as const) {
    const result = limitChatMessagesForActiveWindow(items, {
      ...latest, mode: 'aroundMessage', anchorMessageId
    })
    assert.deepEqual(result.map(m => m.createdAt), Array.from({ length: 240 }, (_, i) => start + i))
  }
  assert.equal(items[0].id, 'm399')
})

test('shared identity merge preserves insertion order and incoming replacement', () => {
  const old = [{ id: ' a ', value: 1 }, { id: 'b', value: 2 }, { id: '', value: 3 }]
  const incoming = [{ id: 'a', value: 4 }, { id: 'c', value: 5 }, { id: ' ', value: 6 }]
  assert.deepEqual(mergeUniqueById(old, incoming), [incoming[0], old[1], incoming[1]])
  assert.equal(old[0].value, 1)
})

test('conversation merging filters current records and keeps incoming records as before', () => {
  const a = message('a', 1)
  const b = message('b', 2, { conversationId: 'other' })
  const newA = message(' a ', 3, { body: 'updated' })
  const next = message('next', 4)
  assert.deepEqual(mergeChatMessagesForConversation([a, b], ' cloud:shop:c1 ', [newA, next], latest),
    [newA, next])
  assert.deepEqual(mergeChatMessagesForConversation([a, b], '', [newA, next], latest),
    [b, newA, next])
  assert.equal(a.body, 'a')
})

test('local messages preserve status, role, quoted ID, images and lazy read time fallback @CHAT-04', () => {
  let clockCalls = 0
  const now = () => { clockCalls++; return 99 }
  const text = buildNdjcChatPayload({
    rawBody: 'Reply', quoteMessageId: 'q', quotePreview: 'Old reply', imageUris: [' photo ', 'photo', 'two']
  })
  const local = entity('one', 0, { text, isRead: true, status: 'failed' })
  assert.deepEqual(chatEntityToCloudMessage(local, now), {
    id: 'one', storeId: 'shop', conversationId: 'cloud:shop:c1', senderRole: 'user',
    senderId: null, body: text, imageUrls: ['photo', 'two'], productDishId: null,
    quotedMessageId: 'q', createdAt: null, readAt: 99, localStatus: 'failed'
  })
  assert.equal(clockCalls, 1)
  assert.equal(chatEntityToCloudMessage(entity('two', 7, { isRead: true, role: 'merchant' }), now).readAt, 7)
  assert.equal(chatEntityToCloudMessage(entity('three', 0), now).readAt, null)
  assert.equal(clockCalls, 1)
  assert.equal(local.timeMs, 0)
  assert.equal(chatEntityToCloudMessage(entity('p', 8, { text: buildNdjcProductSharePayload(product) }), now).productDishId, 'cut')
})

test('local first restoration uses raw page count but limits displayed messages', () => {
  const local = Array.from({ length: 200 }, (_, i) => entity('m' + i, i + 1)).reverse()
  const restored = buildLocalChatMessageWindow(local, 50, () => 99)
  assert.equal(restored.messages.length, 180)
  assert.deepEqual(restored.nextWindow, {
    ...latest, hasOlder: true, oldestTimeMs: 21, newestTimeMs: 200
  })
  assert.deepEqual(restored.nextPaginationState, { nextOffset: 200, hasMore: true, isLoadingMore: false })
  assert.equal(local[0].id, 'm199')
  assert.deepEqual(buildLocalChatMessageWindow([entity('a', 10)], 50, () => 99).nextPaginationState, {
    nextOffset: 1, hasMore: false, isLoadingMore: false
  })
})

test('anchored restoration preserves repository bounds and falls back only for null bounds', () => {
  const local = [entity('b', 20), entity('a', 10)]
  const result = buildAroundChatMessageWindow({
    messages: local, hasOlder: true, hasNewer: true, oldestTimeMs: 0, newestTimeMs: null
  }, 'b', () => 99)
  assert.deepEqual(result.messages.map(m => m.id), ['a', 'b'])
  assert.deepEqual(result.nextWindow, {
    ...latest, mode: 'aroundMessage', anchorMessageId: 'b', hasOlder: true, hasNewer: true,
    oldestTimeMs: 0, newestTimeMs: 20
  })
  assert.deepEqual(result.nextPaginationState, { nextOffset: 2, hasMore: true, isLoadingMore: false })
})

test('message cards preserve delivery status, quoted text and ordered image deduplication', () => {
  const text = buildNdjcChatPayload({ rawBody: 'Reply', imageUris: ['two', 'three'], quoteMessageId: 'q', quotePreview: 'quoted' })
  const record = message('a', 1000, { body: text, imageUrls: ['one', 'two', ' '], localStatus: ' FAILED ', quotedMessageId: 'stored' })
  const card = chatMessageToUiMessage(record, 'user', null)
  assert.deepEqual({
    body: card.body, outgoing: card.outgoing, status: card.statusText, failed: card.failed,
    images: card.imageUrls, quoted: card.quotedMessageId, preview: card.quotePreviewText, selected: card.selected
  }, {
    body: 'Reply', outgoing: true, status: 'Failed to send', failed: true,
    images: ['one', 'two', 'three'], quoted: 'stored', preview: 'quoted', selected: false
  })
  assert.equal(chatMessageToUiMessage(record, 'merchant', null).statusText, null)
  assert.equal(chatMessageToUiMessage({ ...record, localStatus: 'sending' }, 'user', null).statusText, 'Sending...')
  assert.equal(chatMessageToUiMessage({ ...record, localStatus: 'sent', readAt: 1 }, 'user', null).statusText, 'Sent · Read')
  assert.equal(chatMessageToUiMessage({ ...record, localStatus: null, readAt: null }, 'user', null).statusText, 'Sent · Unread')
  assert.equal(card.createdAtText, formatShowcaseDateTime(1000))
})

test('product and booking shares keep snapshots, pricing and live product precedence', () => {
  const imageVariants = createDefaultShowcaseImageVariants({ mediumUrl: 'medium' })
  const live = buildChatProductShareFromDish(createDefaultDemoDish({
    id: 'cut', name: 'Current', originalPrice: 20, discountPrice: 15, imageVariants
  }))
  assert.deepEqual(live, {
    ...product, title: 'Current', imageUrl: 'medium', imageVariants, isRecommended: false
  })
  const record = message('p', 1, { body: buildNdjcProductSharePayload(product) })
  assert.equal(chatMessageToUiMessage(record, 'user', null).product?.imageVariants?.thumbUrl, 'photo')
  assert.equal(chatMessageToUiMessage(record, 'user', live).product, live)
  const booking = chatMessageToUiMessage(message('b', 1, { body: buildNdjcAppointmentSharePayload(appointment) }), 'merchant', null)
  assert.equal(booking.product, null)
  assert.equal(booking.appointment?.appointmentId, 'one')
  assert.equal(booking.appointment?.imageVariants?.thumbUrl, 'photo')
  assert.equal(booking.appointment?.statusLabel, 'Confirmed')
})

test('media projections retain distinct extraction and merge rules', () => {
  const a = message('a', 100, { imageUrls: [' photo ', ' ', 'photo'] })
  const list = buildChatMessageMediaItems([a], 'selected')
  assert.equal(list.length, 2)
  assert.equal(list[0].conversationId, 'selected')
  assert.equal(list[0].url, 'photo')
  assert.equal(list[0].createdAtText, formatChatCreatedAtText(100))
  const local = entity('a', 100, { text: buildNdjcChatPayload({ rawBody: '', imageUris: ['photo', 'photo'] }) })
  assert.equal(buildChatMediaItemsFromEntity(local).length, 1)
  const updated = { ...list[0], createdAtMs: 200 }
  const other = { ...updated, conversationId: 'another' }
  assert.deepEqual(mergeChatMediaItems(list, [updated, other]), [updated, other])
})

test('media UI keeps the newest matching URL and the original missing-time fallback @MEDIA-02', () => {
  const media: ChatMediaItem[] = [
    { conversationId: 'a', messageId: 'old', url: 'photo', createdAtText: 'old', createdAtMs: 100 },
    { conversationId: 'a', messageId: 'other', url: 'other', createdAtText: '', createdAtMs: 0 },
    { conversationId: 'b', messageId: 'new', url: ' photo ', createdAtText: 'new', createdAtMs: 200 }
  ]
  const cards = buildChatMediaItemsForUi(media)
  assert.deepEqual(cards.map(m => [m.messageId, m.url]), [['other', 'other'], ['new', 'photo']])
  assert.equal(cards[1].createdAtText, 'new')
  assert.equal(media[2].url, ' photo ')
})

test('thread identity and list merging retain trimmed keys, incoming precedence and pin ordering @THREADS-01 @THREADS-04', () => {
  assert.equal(buildDefaultConversationId('shop', 'c1'), 'cloud:shop:c1')
  assert.equal(extractClientIdFromConversationId(' cloud:shop:c1:more '), 'c1')
  assert.equal(extractClientIdFromConversationId('cloud:shop:'), null)
  assert.equal(extractClientIdFromConversationId('other'), 'other')
  const old = [thread(' a ', { title: 'Old' }), thread('b', { pinned: true }), thread(' ')]
  const current = thread('a', { title: 'New', lastMessageAt: 500 })
  assert.deepEqual(mergeMerchantThreadSummariesByConversationId(old, [current]), [old[1], current])
  assert.equal(old[0].title, 'Old')
})

test('thread previews preserve quote removal, photo, item and booking labels', () => {
  assert.equal(buildThreadPreview(buildNdjcChatPayload({
    rawBody: 'New\n message', quoteMessageId: 'q', quotePreview: 'previous'
  })), 'New message')
  assert.equal(buildThreadPreview(buildNdjcChatPayload({ rawBody: '', imageUris: ['photo'] })), '[Photo]')
  assert.equal(buildThreadPreview(buildNdjcProductSharePayload(product)), '[Item] Hair cut')
  assert.equal(buildThreadPreview(buildNdjcAppointmentSharePayload(appointment)),
    '[Booking] Cut · '+formatShowcaseDateTime(new Date(2024, 1, 28, 10)))
  assert.equal(buildThreadPreview('x'.repeat(75)).length, 60)
  assert.equal(chatThreadSummaryToUi(thread('a', { title: ' ', lastMessage: buildNdjcProductSharePayload(product) })).lastMessage, '[Item] Hair cut')
})

test('local thread metadata retains tombstone filtering, alias and pins @THREADS-03', () => {
  const meta: ChatThreadMetaEntity[] = [
    { storeId: 'shop', conversationId: 'a', pinnedAtMs: 4, alias: 'Local', customerSeq: 3, isDeleted: false, deletedAtMs: 0 },
    { storeId: 'shop', conversationId: 'b', pinnedAtMs: 0, alias: null, customerSeq: 2, isDeleted: true, deletedAtMs: 5 }
  ]
  const result = buildMerchantThreadsWithLocalMeta({ cloudThreads: [thread('a'), thread('b')], localMetaList: meta })
  assert.equal(result.length, 1)
  assert.equal(result[0].title, 'Local')
  assert.equal(result[0].pinned, true)
})

test('message search snippets keep raw payload fallback, product titles and image labels', () => {
  const photo = buildNdjcChatPayload({ rawBody: '', imageUris: ['photo'] })
  assert.equal(extractMainBodyForChatSearch(photo), 'Media message')
  assert.equal(extractMainBodyForChatSearch(buildNdjcProductSharePayload(product)), 'Hair cut')
  const booking = buildNdjcAppointmentSharePayload(appointment)
  assert.equal(extractMainBodyForChatSearch(booking), booking.trim())
  assert.equal(extractMainBodyForChatSearch('  text  '), 'text')
  assert.equal(extractMainBodyForChatSearch(' '), '')
  const hit = buildChatSearchResultFromEntity(entity('a', 42, { text: photo }), 'Kim')
  assert.deepEqual(hit, {
    conversationId: 'cloud:shop:c1', messageId: 'a', senderLabel: 'Kim',
    snippet: 'Media message', createdAtText: formatShowcaseDateTime(42), createdAtMs: 42, matchedInName: false
  })
})

test('message search merges by conversation and ID, retains first local and latest incoming hit @SEARCH-01 @SEARCH-03', () => {
  const a = buildChatSearchResultFromEntity(entity('a', 1), 'Me')
  const duplicate = { ...a, snippet: 'ignored local duplicate' }
  const updated = { ...a, createdAtMs: 5, snippet: 'updated' }
  const other = { ...a, conversationId: 'other', createdAtMs: 7 }
  const name: ChatSearchResult = { ...a, messageId: null, matchedInName: true }
  const merged = mergeChatSearchResults([a, duplicate, name], [updated, other])
  assert.deepEqual(merged, [other, updated, name])
  assert.deepEqual(mergeChatSearchResults([a, duplicate], []), [a])
  assert.equal(buildChatSearchResultsForUi(merged)[2].messageId, '')
  assert.equal(a.snippet, 'a')
})

test('list search keeps its own exclusion rules and allowed conversations', () => {
  const quote = buildNdjcChatPayload({ rawBody: 'cut', quotePreview: 'previous', quoteMessageId: 'q' })
  assert.equal(extractMainBodyForChatListSearch(quote), 'cut')
  assert.equal(extractMainBodyForChatListSearch(buildNdjcProductSharePayload(product)), '')
  assert.equal(extractMainBodyForChatListSearch(buildNdjcAppointmentSharePayload(appointment)), '')
  const threads = [thread('a', { title: 'Cut customer' }), thread('b', { title: 'Other' })]
  const messages = [
    message('one', 10, { conversationId: 'a', body: quote, senderRole: 'merchant' }),
    message('two', 20, { conversationId: 'b', body: 'cut' }),
    message('three', 30, { conversationId: 'a', body: buildNdjcProductSharePayload(product) })
  ]
  const results = searchMessagesAndNames({ messages, threads, keyword: ' CUT ', merchantSenderLabel: 'Shop', allowedConversationIds: new Set(['a']) })
  assert.deepEqual(results.map(r => [r.conversationId, r.messageId, r.senderLabel]), [
    ['a', null, 'Cut customer'], ['a', 'one', 'Shop']
  ])
  assert.equal(parseNdjcChatPayload(quote).quoteMessageId, 'q')
})

test('plain chat text retains legacy and incomplete tags while removing structured spans', () => {
  const cases: Array<[string, string]> = [
    ['', ''],
    ['  plain   text  ', 'plain text'],
    ['Hello ⟪P⟫item⟪/P⟫ world ⟪I⟫photo⟪/I⟫', 'Hello world'],
    ['A ⟪B⟫line one\nline two⟪/B⟫ B', 'A B'],
    ['[quote:old-id][quoteText]Old text[/quoteText]', '[quote:old-id][quoteText]Old text[/quoteText]'],
    ['A ⟪P⟫unfinished', 'A ⟪P⟫unfinished'],
    ['A ⟪P⟫value⟪/I⟫ B', 'A B']
  ]

  for (const [input, expected] of cases) {
    assert.equal(extractPlainTextFromChatText(input), expected)
  }
})

test('appointment quote keeps its own status normalization', () => {
  // The card preserves some original labels, including 'Cancelled by customer' and 'CANCELLED'.
  const cases: Array<[string, string | null, string]> = [
    ['Cancelled', 'customer', 'Cancelled'],
    ['Cancelled by customer', null, 'Cancelled'],
    ['CANCELLED', 'customer', 'Cancelled'],
    ['Confirmed by merchant', null, 'Confirmed'],
    ['Pending confirmation', null, '']
  ]

  for (const [statusLabel, cancelledBy, quoteStatus] of cases) {
    const share = { ...appointment, statusLabel, cancelledBy, preferredDate: '', preferredTime: '' }
    const quote = quotePreviewTextFromMessage(displayMessage('booking', { appointment: share }))
    assert.equal(quote, [quoteStatus, 'Cut', 'Time · Not selected'].filter(Boolean).join(' · '))
  }
})

test('history pages retain the requested end of a bounded window', () => {
  const current = Array.from({ length: 240 }, (_, i) => message('m' + (i + 20), i + 20))
  const older = Array.from({ length: 20 }, (_, i) => message('m' + i, i))
  const newer = Array.from({ length: 20 }, (_, i) => message('m' + (i + 260), i + 260))
  const oldPage = mergeChatHistoryPage(current, current[0].conversationId, older, 'older')
  const newPage = mergeChatHistoryPage(current, current[0].conversationId, newer, 'newer')
  assert.equal(oldPage.trimmed, true)
  assert.equal(oldPage.messages[0].createdAt, 0)
  assert.equal(oldPage.messages.length, 240)
  assert.equal(newPage.trimmed, true)
  assert.equal(newPage.messages[newPage.messages.length - 1]?.createdAt, 279)
  assert.equal(newPage.messages.length, 240)
})


test('G-X38 selected messages are removed only from the local view', () => {
  const messages = ['a', 'b', 'c'].map(id => chatMessageToUiMessage(message(id, 100), 'user', null))
  const initial = { messages, isSelectionMode: false, selectedIds: [], quote: null } as unknown as
    import('../../../src/features/feature-showcase-web/chat/showcaseChatModels').ShowcaseChatUiStateDomain
  const selected = toggleSelection(enterSelection(initial, 'a'), 'c')
  const next = deleteSelectedMessagesFromState(selected)
  assert.deepEqual(next.messages.map(m => m.id), ['b'])
  assert.deepEqual(initial.messages.map(m => m.id), ['a', 'b', 'c'])
  assert.equal(next.isSelectionMode, false)
  assert.deepEqual(next.selectedIds, [])
})

test('G-X40 find navigation wraps within the current conversation', () => {
  const messages = ['one match', 'other', 'two match'].map((body, i) =>
    chatMessageToUiMessage(message(String(i), 100, { body }), 'user', null))
  const initial = { messages: messages.map(m => ({ ...m, text: m.body })), findMatchIds: [], findFocusedId: null } as unknown as
    import('../../../src/features/feature-showcase-web/chat/showcaseChatModels').ShowcaseChatUiStateDomain
  const found = onFindQueryChange(initial, 'MATCH')
  assert.deepEqual(found.findMatchIds, ['0', '2'])
  assert.equal(found.scrollToMessageId, '0')
  assert.equal(findPrev(found).scrollToMessageId, '2')
  assert.equal(findNext(findPrev(found)).scrollToMessageId, '0')
  assert.deepEqual(closeFind(found).findMatchIds, [])
})


test('G-X32 product share preserves the selected item and recipient', () => {
  const input = { product, conversationId: 'cloud:shop:guest', storeId: 'shop', clientId: 'guest',
    senderRole: 'merchant' as const, now: 123, createMessageId: () => 'message-id' }
  assert.equal(buildPendingProductShareSendPlan({ ...input, product: null }), null)
  const plan = buildPendingProductShareSendPlan(input)
  assert.ok(plan)
  assert.equal(plan.hasProduct, true)
  assert.equal(plan.entities[0].conversationId, input.conversationId)
  assert.equal(plan.entities[0].clientId, input.clientId)
  const rendered = chatMessageToUiMessage(message('message-id', 123, { body: plan.bodies[0] }), 'user', null)
  assert.equal(rendered.product?.dishId, product.dishId)
  assert.equal(rendered.product?.title, product.title)
})
