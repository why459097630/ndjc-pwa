'use client'

import React from 'react'
import type {
  ShowcaseAppointmentCard,
  ShowcaseChatActions,
  ShowcaseChatAppointmentShare,
  ShowcaseChatMessage,
  ShowcaseChatProductShare,
  ShowcaseChatUiState
} from '@/contracts/showcase-ui'
import {
  selectChatImageUrls,
  selectShowcaseImageVariantList
} from '@/features/feature-showcase-web/showcaseImageVariants'
import {
  cx,
  NDJC_GLOBAL_UI_TOKENS,
  APK_SHELL_UI,
  NdjcItemStatusBadgeRow,
  APK_CHAT_UI,
  apkConversationTitleStyle,
  apkConversationSubtitleStyle,
  apkChatInputShellStyle,
  apkChatTextareaStyle,
  apkChatPlusMenuStyle,
  apkChatPlusMenuItemStyle,
  apkPendingProductBarStyle,
  apkPendingProductSideBarStyle,
  apkPendingProductActionColumnStyle,
  apkPendingProductIconButtonStyle,
  apkPendingProductPreviewCardStyle,
  apkChatFindBarStyle,
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcSpinner,
  NdjcPaginationFooter,
  ndjcHandleLoadOlderScroll,
  NdjcShimmerImage,
  NdjcFullscreenImageViewerScreen,
  NdjcLinkedCatalogItemCard,
  NdjcChatToolButton,
  parseNdjcProductBlock,
  chatProductShareFromParsedProduct,
  quotePreviewTextFromMessage
} from './showcaseCommonComponents'
import { CustomerBookingDetailsBottomSheet } from './showcaseBookingScreens'
import { NdjcPendingAppointmentBar, ChatMessageBubble } from './showcaseChatBubbles'

export function NdjcConversationPageScaffold({
  title,
  subtitle,
  actions,
  toolbar,
  children,
  footer,
  className,
  showTopBar = true,
  isSelectionMode = false,
  selectedCount = 0,
  topBarActions,
  contentPaddingTop = 12,
  contentPaddingBottom = 20,
  contentPaddingX = APK_CHAT_UI.bodyPaddingX,
  verticalItemSpacing = 8,
  wrapWithUnifiedBackground = true,
  fillContentWhenEmpty = false,
  contentScrollKey,
  contentAutoScrollToBottom = true,
  contentForceScrollToBottomSignal = 0,
  contentPreserveScrollAnchorKey = null,
  contentTrailingSpacerHeight = 0,
  onContentScroll
}: {
  title: string
  subtitle?: string | null
  actions: Pick<ShowcaseChatActions, 'onBack' | 'onBackToHome'>
  toolbar?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
  showTopBar?: boolean
  isSelectionMode?: boolean
  selectedCount?: number
  topBarActions?: React.ReactNode
  contentPaddingTop?: number
  contentPaddingBottom?: number
  contentPaddingX?: number
  verticalItemSpacing?: number
  wrapWithUnifiedBackground?: boolean
  fillContentWhenEmpty?: boolean
  contentScrollKey?: string | number | null
  contentAutoScrollToBottom?: boolean
  contentForceScrollToBottomSignal?: string | number | null
  contentPreserveScrollAnchorKey?: string | number | null
  contentTrailingSpacerHeight?: number
  onContentScroll?: (event: React.UIEvent<HTMLElement>) => void
}) {
  const bodyRef = React.useRef<HTMLElement | null>(null)
  const preserveScrollAnchorRef = React.useRef<{
    key: string | number | null
    scrollHeight: number
    scrollTop: number
  } | null>(null)
  const isChatThreadScreen = typeof className === 'string' && className.includes('ndjc-chat-thread-screen')

  function animateScrollBodyToBottom(
    body: HTMLElement,
    durationMs = 260
  ): () => void {
    let cancelled = false
    let frameId: number | null = null

    const startTop = body.scrollTop
    const targetTop = Math.max(0, body.scrollHeight - body.clientHeight)
    const distance = targetTop - startTop

    if (Math.abs(distance) <= 1) {
      body.scrollTop = targetTop
      return () => {
        cancelled = true
      }
    }

    const startTime = window.performance.now()

    const easeOutCubic = (value: number) => {
      return 1 - Math.pow(1 - value, 3)
    }

    const step = (now: number) => {
      if (cancelled) return

      const progress = Math.min(1, Math.max(0, (now - startTime) / durationMs))
      const eased = easeOutCubic(progress)
      body.scrollTop = startTop + distance * eased

      if (progress < 1) {
        frameId = window.requestAnimationFrame(step)
        return
      }

      body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight)
    }

    frameId = window.requestAnimationFrame(step)

    return () => {
      cancelled = true

      if (frameId != null) {
        window.cancelAnimationFrame(frameId)
      }
    }
  }

React.useLayoutEffect(() => {
  const body = bodyRef.current
  if (!body || contentPreserveScrollAnchorKey == null) return

  const previous = preserveScrollAnchorRef.current
  const nextScrollHeight = body.scrollHeight

  if (
    previous &&
    previous.key !== contentPreserveScrollAnchorKey &&
    previous.scrollTop <= 120
  ) {
    const heightDelta = nextScrollHeight - previous.scrollHeight

    if (heightDelta > 0) {
      body.scrollTop = previous.scrollTop + heightDelta
    }
  }

  preserveScrollAnchorRef.current = {
    key: contentPreserveScrollAnchorKey,
    scrollHeight: body.scrollHeight,
    scrollTop: body.scrollTop
  }
}, [contentPreserveScrollAnchorKey, children])

React.useLayoutEffect(() => {
  if (contentScrollKey == null || !contentAutoScrollToBottom) return

  const body = bodyRef.current
  if (!body) return

  let cancelled = false
  let activeCancelScroll: (() => void) | null = null
  let firstTimeoutId: number | null = null
  let secondTimeoutId: number | null = null

  const scrollToBottom = (durationMs = 220) => {
    if (cancelled) return

    if (activeCancelScroll) {
      activeCancelScroll()
      activeCancelScroll = null
    }

    activeCancelScroll = animateScrollBodyToBottom(body, durationMs)
  }

  const scheduleScrollToBottom = () => {
    scrollToBottom(220)

    if (firstTimeoutId == null) {
      firstTimeoutId = window.setTimeout(() => {
        firstTimeoutId = null
        scrollToBottom(180)
      }, 80)
    }

    if (secondTimeoutId == null) {
      secondTimeoutId = window.setTimeout(() => {
        secondTimeoutId = null
        scrollToBottom(160)
      }, 180)
    }
  }

  scheduleScrollToBottom()

  window.addEventListener('ndjc:keyboard-viewport-change', scheduleScrollToBottom)

  return () => {
    cancelled = true

    if (activeCancelScroll) {
      activeCancelScroll()
      activeCancelScroll = null
    }

    if (firstTimeoutId != null) {
      window.clearTimeout(firstTimeoutId)
    }

    if (secondTimeoutId != null) {
      window.clearTimeout(secondTimeoutId)
    }

    window.removeEventListener('ndjc:keyboard-viewport-change', scheduleScrollToBottom)
  }
}, [contentScrollKey, contentAutoScrollToBottom])

React.useLayoutEffect(() => {
  if (!contentForceScrollToBottomSignal) return

  const body = bodyRef.current
  if (!body) return

  let cancelled = false
  let activeCancelScroll: (() => void) | null = null
  let firstTimeoutId: number | null = null
  let secondTimeoutId: number | null = null
  let thirdTimeoutId: number | null = null

  const scrollToBottom = (durationMs = 300) => {
    if (cancelled) return

    if (activeCancelScroll) {
      activeCancelScroll()
      activeCancelScroll = null
    }

    activeCancelScroll = animateScrollBodyToBottom(body, durationMs)
  }

  scrollToBottom(300)

  firstTimeoutId = window.setTimeout(() => {
    firstTimeoutId = null
    scrollToBottom(240)
  }, 90)

  secondTimeoutId = window.setTimeout(() => {
    secondTimeoutId = null
    scrollToBottom(200)
  }, 210)

  thirdTimeoutId = window.setTimeout(() => {
    thirdTimeoutId = null
    body.scrollTop = Math.max(0, body.scrollHeight - body.clientHeight)
  }, 380)

  return () => {
    cancelled = true

    if (activeCancelScroll) {
      activeCancelScroll()
      activeCancelScroll = null
    }

    if (firstTimeoutId != null) {
      window.clearTimeout(firstTimeoutId)
    }

    if (secondTimeoutId != null) {
      window.clearTimeout(secondTimeoutId)
    }

    if (thirdTimeoutId != null) {
      window.clearTimeout(thirdTimeoutId)
    }
  }
}, [contentForceScrollToBottomSignal])

const content = (
  <section
    className={cx('ndjc-conversation-page-scaffold', className)}
    style={{
      width: '100%',
      height: isChatThreadScreen ? 'var(--ndjc-stable-viewport-height, 100dvh)' : '100%',
      minHeight: 0,
      maxHeight: isChatThreadScreen ? 'var(--ndjc-stable-viewport-height, 100dvh)' : undefined,
      display: 'grid',
      gridTemplateRows: `${showTopBar ? 'auto ' : ''}minmax(0, 1fr) auto`,
      background: APK_CHAT_UI.pageBg,
      overflow: 'hidden',
      boxSizing: 'border-box'
    }}
  >
      {showTopBar ? (
        <section
          className="ndjc-conversation-top-surface"
          style={{
            position: 'relative',
            width: '100%',
            paddingTop: 'env(safe-area-inset-top)',
            background: APK_CHAT_UI.pageBg,
            boxShadow: 'none',
            boxSizing: 'border-box'
          }}
        >
          <nav
            className="ndjc-conversation-top-bar"
            style={{
              width: '100%',
              height: APK_CHAT_UI.headerHeight,
              padding: `${APK_CHAT_UI.headerTopPadding}px ${APK_CHAT_UI.headerPaddingX}px ${APK_CHAT_UI.headerBottomPadding}px`,
              display: 'grid',
              gridTemplateColumns: `${APK_SHELL_UI.backButtonSize}px minmax(0, 1fr) ${APK_SHELL_UI.backButtonSize}px`,
              alignItems: 'center',
              gap: APK_CHAT_UI.headerGap,
              boxSizing: 'border-box'
            }}
            aria-label="Conversation header"
          >
            <span
              style={{
                width: APK_SHELL_UI.backButtonSize,
                height: APK_SHELL_UI.backButtonSize,
                display: 'block'
              }}
              aria-hidden="true"
            />

            <div
              className="ndjc-conversation-title-block"
              style={{
                minWidth: 0,
                display: 'grid',
                gap: 1,
                textAlign: 'center'
              }}
            >
              {isSelectionMode ? (
                <h1
                  style={{
                    ...apkConversationTitleStyle,
                    color: APK_CHAT_UI.black85
                  }}
                >
                  Selected {selectedCount}
                </h1>
              ) : (
                <>
                  <h1
                    style={{
                      ...apkConversationTitleStyle,
                      color: APK_CHAT_UI.black85
                    }}
                  >
                    {title || 'Chat'}
                  </h1>

                  {subtitle?.trim() ? (
                    <p
                      style={{
                        ...apkConversationSubtitleStyle,
                        color: APK_CHAT_UI.black55
                      }}
                    >
                      {subtitle}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <div
              style={{
                width: APK_SHELL_UI.backButtonSize,
                minWidth: APK_SHELL_UI.backButtonSize,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 6
              }}
            >
              {topBarActions}
            </div>
          </nav>

          <div
            style={{
              width: '100%',
              height: 1,
              background: 'rgba(0, 0, 0, 0.10)'
            }}
            aria-hidden="true"
          />
        </section>
      ) : null}

      <section
        ref={bodyRef}
        className="ndjc-conversation-body"
        onScroll={onContentScroll}
        style={{
          minHeight: 0,
          padding: `0 ${contentPaddingX}px`,
          display: 'grid',
          overflowY: 'auto',
          overflowX: 'hidden',
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.30), rgba(255, 255, 255, 0))',
          WebkitOverflowScrolling: 'touch',
          boxSizing: 'border-box',
          scrollBehavior: 'auto'
        }}
      >
        <section
          className="ndjc-conversation-lazy-content"
          style={{
            minHeight: '100%',
            height: fillContentWhenEmpty ? '100%' : undefined,
            padding: `${contentPaddingTop}px 0 ${contentPaddingBottom}px`,
            display: 'grid',
            alignContent: fillContentWhenEmpty ? 'stretch' : 'start',
            gridTemplateRows: fillContentWhenEmpty ? 'minmax(0, 1fr)' : undefined,
            gap: verticalItemSpacing,
            boxSizing: 'border-box'
          }}
        >
          {toolbar ? (
            <section
              className="ndjc-conversation-toolbar"
              style={{
                width: '100%',
                display: 'flex',
                gap: 8,
                overflowX: 'auto',
                overflowY: 'hidden',
                scrollbarWidth: 'none',
                WebkitOverflowScrolling: 'touch'
              }}
            >
              {toolbar}
            </section>
          ) : null}

          {children}

          {contentTrailingSpacerHeight > 0 ? (
            <span
              aria-hidden="true"
              style={{
                display: 'block',
                width: '100%',
                height: contentTrailingSpacerHeight,
                minHeight: contentTrailingSpacerHeight
              }}
            />
          ) : null}
        </section>
      </section>

      {footer ? (
        <section className="ndjc-conversation-footer">
          {footer}
        </section>
      ) : null}
    </section>
  )

  if (!wrapWithUnifiedBackground) {
    return content
  }

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome,
        iconOnly: true,
        iconTint: APK_SHELL_UI.brand
      }}
    >
      {content}
    </NdjcUnifiedBackground>
  )
}

export function NdjcConversationTimePill({
  text
}: {
  text: string
}) {
  const cleanText = text.trim()
  if (!cleanText) return null

  return (
    <div
      className="ndjc-conversation-time-pill-wrap"
      style={{
        width: '100%',
        display: 'grid',
        placeItems: 'center',
        padding: `${APK_CHAT_UI.timePillWrapPaddingY}px 0`
      }}
    >
      <span
        className="ndjc-conversation-time-pill"
        style={{
          borderRadius: APK_CHAT_UI.timePillRadius,
          padding: `${APK_CHAT_UI.timePillPaddingY}px ${APK_CHAT_UI.timePillPaddingX}px`,
          color: APK_CHAT_UI.black55,
          background: 'rgba(255, 255, 255, 0.72)',
          fontSize: 11,
          lineHeight: 1,
          fontWeight: 500,
          whiteSpace: 'nowrap'
        }}
      >
        {cleanText}
      </span>
    </div>
  )
}

function chatAppointmentShareToCard(appointment: ShowcaseChatAppointmentShare): ShowcaseAppointmentCard {
  return {
    id: appointment.appointmentId,
    customerName: appointment.customerName || 'Customer',
    customerContact: appointment.customerContact || '',
    serviceTitle: appointment.title || 'General appointment',
    preferredDate: appointment.preferredDate,
    preferredTime: appointment.preferredTime,
    note: appointment.note || '',
    statusLabel: appointment.statusLabel || 'Pending',
    cancelledBy: appointment.cancelledBy,
    cancelledAt: appointment.cancelledAt,
    canCancelByCustomer: false,
    createdAtText: appointment.createdAtText || '',
    imageUrl: appointment.imageUrl,
    sourceDishId: appointment.sourceDishId,
    priceText: appointment.priceText,
    originalPriceText: appointment.originalPriceText,
    discountPriceText: appointment.discountPriceText,
    categoryText: appointment.categoryText,
    isRecommended: false,
    itemAvailable: appointment.itemAvailable
  }
}

function NdjcComposerTextQuoteBar({
  text,
  onClick,
  onCancel
}: {
  text: string
  onClick?: () => void
  onCancel: () => void
}) {
  const cleanText = text.trim()
  if (!cleanText) return null

  return (
    <section
      className="ndjc-composer-text-quote-bar"
      style={{
        width: '100%',
        paddingBottom: 10,
        boxSizing: 'border-box'
      }}
    >
      <section
        style={{
          width: '100%',
          minWidth: 0,
          padding: `8px 6px 8px ${APK_CHAT_UI.quotedBarPaddingX + APK_CHAT_UI.quoteRailWidth + APK_CHAT_UI.quoteRailGap}px`,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 32px',
          alignItems: 'stretch',
          color: APK_CHAT_UI.black,
          backgroundColor: APK_CHAT_UI.white,
          backgroundImage: `linear-gradient(to right, ${APK_CHAT_UI.brand} 0px, ${APK_CHAT_UI.brand} ${APK_CHAT_UI.quoteRailWidth}px, transparent ${APK_CHAT_UI.quoteRailWidth}px, transparent 100%)`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${APK_CHAT_UI.quoteRailWidth}px calc(100% - 16px)`,
          backgroundPosition: `${APK_CHAT_UI.quotedBarPaddingX}px 8px`,
          border: '1px solid rgba(0, 0, 0, 0.18)',
          borderRadius: 12,
          boxSizing: 'border-box'
        }}
      >
        <button
          type="button"
          style={{
            minWidth: 0,
            alignSelf: 'center',
            border: 0,
            padding: 0,
            display: 'grid',
            gap: 2,
            textAlign: 'left',
            background: 'transparent',
            cursor: onClick ? 'pointer' : 'default'
          }}
          onClick={onClick}
          disabled={!onClick}
        >
          <span
            style={{
              color: APK_CHAT_UI.black55,
              fontSize: 11,
              lineHeight: 1.2,
              fontWeight: 500
            }}
          >
            Replying to
          </span>

          <strong
            style={{
              color: APK_CHAT_UI.black85,
              fontSize: 13,
              lineHeight: 1.25,
              fontWeight: 600,
              minWidth: 0,
              maxWidth: '100%',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word'
            }}
          >
            {cleanText}
          </strong>
        </button>

        <button
          type="button"
          style={{
            width: 32,
            height: 32,
            alignSelf: 'center',
            border: 0,
            borderRadius: 999,
            color: APK_CHAT_UI.black55,
            background: 'transparent',
            fontSize: 18,
            lineHeight: 1
          }}
          onClick={onCancel}
          aria-label="Cancel reply"
        >
          ×
        </button>
      </section>
    </section>
  )
}

function NdjcComposerProductQuoteBar({
  product,
  available,
  onClick,
  onCancel
}: {
  product: ShowcaseChatProductShare
  available: boolean
  onClick: () => void
  onCancel: () => void
}) {
  const cleanTitle = product.title?.trim() || 'Shared item'
  const cleanPrice = product.price?.trim() || ''
  const cleanOriginalPrice = product.originalPriceText?.trim() || null
  const cleanDiscountPrice = product.discountPriceText?.trim() || null
  const cleanImageUrl = product.imageUrl?.trim() || null

  return (
    <section
      className="ndjc-composer-product-quote-bar"
      style={{
        width: '100%',
        padding: '10px',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 36px',
        gap: 8,
        alignItems: 'center',
        color: APK_CHAT_UI.black,
        background: APK_CHAT_UI.softSurface,
        borderRadius: 16,
        boxSizing: 'border-box'
      }}
    >
      <section
        style={{
          minWidth: 0,
          borderRadius: 14,
          overflow: 'hidden'
        }}
      >
        <NdjcLinkedCatalogItemCard
          title={cleanTitle}
          imageUrl={cleanImageUrl}
          price={cleanPrice}
          originalPrice={cleanOriginalPrice}
          discountPrice={cleanDiscountPrice}
          available={available}
          allowClickWhenUnavailable={false}
          onOpen={onClick}
          middle={
            <NdjcItemStatusBadgeRow
              recommended={product.isRecommended}
              hidden={false}
            />
          }
        />
      </section>

      <button
        type="button"
        style={{
          width: 36,
          height: 36,
          border: 0,
          borderRadius: 999,
          color: APK_CHAT_UI.black65,
          background: 'transparent',
          fontSize: 20,
          lineHeight: 1
        }}
        onClick={onCancel}
        aria-label="Cancel Quote"
      >
        ×
      </button>
    </section>
  )
}

function NdjcPendingProductBar({
  product,
  available,
  onOpen,
  onSend,
  onClear
}: {
  product: ShowcaseChatProductShare
  available: boolean
  onOpen: (dishId: string) => void
  onSend: () => void
  onClear: () => void
}) {
  const cleanImageUrl = product.imageUrl?.trim() || null
  const cleanTitle = product.title?.trim() || 'Selected item'
  const cleanPrice = product.price?.trim() || ''
  const cleanOriginalPrice = product.originalPriceText?.trim() || null
  const cleanDiscountPrice = product.discountPriceText?.trim() || null

  return (
    <section className="ndjc-pending-product-bar" style={apkPendingProductBarStyle}>
      <span style={apkPendingProductSideBarStyle} aria-hidden="true" />

      <section
        style={apkPendingProductPreviewCardStyle}
      >
        <NdjcLinkedCatalogItemCard
          title={cleanTitle}
          imageUrl={cleanImageUrl}
          price={cleanPrice}
          originalPrice={cleanOriginalPrice}
          discountPrice={cleanDiscountPrice}
          available={available}
          allowClickWhenUnavailable={false}
          onOpen={() => onOpen(product.dishId)}
          middle={
            <NdjcItemStatusBadgeRow
              recommended={product.isRecommended}
              hidden={false}
            />
          }
        />
      </section>

      <section
        className="ndjc-pending-product-actions"
        style={apkPendingProductActionColumnStyle}
      >
        <button
          type="button"
          style={apkPendingProductIconButtonStyle('close')}
          onClick={onClear}
          aria-label="Cancel"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            style={{
              width: 24,
              height: 24,
              display: 'block'
            }}
          >
            <path
              d="M18.3 5.71 12 12l6.3 6.29-1.41 1.41L10.59 13.41 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.3l6.3 6.29 6.3-6.29Z"
              fill="currentColor"
            />
          </svg>
        </button>

        <button
          type="button"
          style={{
            ...apkPendingProductIconButtonStyle('send'),
            opacity: available ? 1 : 0.45,
            cursor: available ? 'pointer' : 'not-allowed'
          }}
          disabled={!available}
          onClick={() => {
            if (available) {
              onSend()
            }
          }}
          aria-label="Send"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            style={{
              width: 24,
              height: 24,
              display: 'block'
            }}
          >
            <path
              d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2Z"
              fill="currentColor"
            />
          </svg>
        </button>
      </section>
    </section>
  )
}

function ChatFindBar({
  state,
  actions
}: {
  state: ShowcaseChatUiState
  actions: ShowcaseChatActions
}) {
  if (!state.findQuery && !state.findResultIds.length) return null

  return (
    <section className="ndjc-chat-find-bar" style={apkChatFindBarStyle}>
      <NdjcTextField
        value={state.findQuery}
        onChange={actions.onFindQueryChange}
        placeholder="Find in chat"
      />

      <NdjcChatToolButton label="Prev" icon="↑" onClick={actions.onFindPrev} />
      <NdjcChatToolButton label="Next" icon="↓" onClick={actions.onFindNext} />
      <NdjcChatToolButton label="Close" icon="×" onClick={actions.onCloseFind} />
    </section>
  )
}

export function ShowcaseChatThread({
  state,
  actions
}: {
  state: ShowcaseChatUiState
  actions: ShowcaseChatActions
}) {
  const [plusMenuExpanded, setPlusMenuExpanded] = React.useState(false)
  const [chatImagePreview, setChatImagePreview] = React.useState<{
    images: string[]
    startIndex: number
  } | null>(null)
  const photoLibraryInputRef = React.useRef<HTMLInputElement | null>(null)
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null)
  const plusMenuButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const plusMenuPanelRef = React.useRef<HTMLElement | null>(null)
  const chatComposerTextareaRef = React.useRef<HTMLTextAreaElement | null>(null)
  const draftImageRowRef = React.useRef<HTMLElement | null>(null)
  const draftImageRowPointerRef = React.useRef<{
    pointerId: number
    startX: number
    startScrollLeft: number
    dragging: boolean
  } | null>(null)
  const draftImageClickSuppressUntilRef = React.useRef(0)
  const [activeFlashMessageId, setActiveFlashMessageId] = React.useState<string | null>(null)
  const [appointmentDetailsItem, setAppointmentDetailsItem] = React.useState<ShowcaseAppointmentCard | null>(null)
  const [activeMessageMenuId, setActiveMessageMenuId] = React.useState<string | null>(null)

  const closeAppointmentDetailsSheet = React.useCallback(() => {
    setAppointmentDetailsItem(null)
  }, [])

  const previewDraftImages = React.useMemo(() => {
    return Array.from(new Set(
      state.draftImageUrls
        .map(url => String(url || '').trim())
        .filter(Boolean)
    )).slice(0, 9)
  }, [state.draftImageUrls])

  const canSend = !state.isSending && Boolean(
    state.draft.trim() ||
    previewDraftImages.length ||
    state.pendingProduct ||
    state.pendingAppointment
  )

  const resizeChatComposerTextarea = React.useCallback((textarea: HTMLTextAreaElement) => {
    const minHeight = APK_CHAT_UI.inputMinHeight - APK_CHAT_UI.inputPaddingY * 2
    const maxHeight = APK_CHAT_UI.inputMaxHeight - APK_CHAT_UI.inputPaddingY * 2

    textarea.style.height = 'auto'

    const nextHeight = Math.max(
      minHeight,
      Math.min(textarea.scrollHeight, maxHeight)
    )

    textarea.style.height = `${nextHeight}px`
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [])

  React.useLayoutEffect(() => {
    const textarea = chatComposerTextareaRef.current
    if (!textarea) return

    resizeChatComposerTextarea(textarea)
  }, [resizeChatComposerTextarea, state.draft])

  React.useEffect(() => {
    if (!plusMenuExpanded) return
    if (typeof document === 'undefined') return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null
      if (!target) return

      const button = plusMenuButtonRef.current
      const panel = plusMenuPanelRef.current

      if (button?.contains(target)) return
      if (panel?.contains(target)) return

      setPlusMenuExpanded(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlusMenuExpanded(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [plusMenuExpanded])

  function openPhotoLibrary(): void {
    setPlusMenuExpanded(false)
    photoLibraryInputRef.current?.click()
  }

  function openCameraCapture(): void {
    setPlusMenuExpanded(false)
    cameraInputRef.current?.click()
  }

  function handlePhotoLibraryChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files || [])
    event.currentTarget.value = ''
    setPlusMenuExpanded(false)

    if (!files.length) return

    actions.onPickImages(files)
  }

  function handleCameraCaptureChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.[0] ?? null
    event.currentTarget.value = ''
    setPlusMenuExpanded(false)

    actions.onCameraCaptured(file)
  }

  function handleDraftImageRowPointerDown(event: React.PointerEvent<HTMLElement>): void {
    const row = draftImageRowRef.current
    if (!row) return

    draftImageRowPointerRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: row.scrollLeft,
      dragging: false
    }

    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function handleDraftImageRowPointerMove(event: React.PointerEvent<HTMLElement>): void {
    const row = draftImageRowRef.current
    const pointer = draftImageRowPointerRef.current

    if (!row || !pointer || pointer.pointerId !== event.pointerId) return

    const deltaX = event.clientX - pointer.startX

    if (Math.abs(deltaX) > 4) {
      pointer.dragging = true
      draftImageClickSuppressUntilRef.current = Date.now() + 220
    }

    if (!pointer.dragging) return

    event.preventDefault()
    row.scrollLeft = pointer.startScrollLeft - deltaX
  }

  function handleDraftImageRowPointerEnd(event: React.PointerEvent<HTMLElement>): void {
    const pointer = draftImageRowPointerRef.current

    if (!pointer || pointer.pointerId !== event.pointerId) {
      draftImageRowPointerRef.current = null
      return
    }

    const wasDragging = pointer.dragging

    if (wasDragging) {
      draftImageClickSuppressUntilRef.current = Date.now() + 220
      draftImageRowPointerRef.current = null
      return
    }

    const target = event.target instanceof HTMLElement ? event.target : null
    const previewTarget = target?.closest('[data-draft-image-preview-url]') as HTMLElement | null
    const previewUrl = previewTarget?.dataset.draftImagePreviewUrl || ''

    draftImageRowPointerRef.current = null

    if (!previewUrl) return

    openChatImagePreview(previewUrl, previewDraftImages)
  }

  function shouldSuppressDraftImageClick(): boolean {
    return Date.now() < draftImageClickSuppressUntilRef.current
  }

  function minuteKey(value: string) {
    return value.trim().replace(/\s+/g, ' ')
  }

  function timeHeaderText(value: string) {
    return value.trim().replace(/\s+/g, ' ')
  }

  const messageById = React.useMemo(() => {
    const map = new Map<string, ShowcaseChatMessage>()
    state.messages.forEach(message => {
      map.set(message.id, message)
    })
    return map
  }, [state.messages])

  const allThreadImageUrls = React.useMemo(() => {
    return Array.from(new Set(
      state.messages.flatMap(message => {
        const variantUrls = selectShowcaseImageVariantList(message.imageVariants, 'chatPreview')
        return variantUrls.length ? variantUrls : selectChatImageUrls(message.imageUrls, 'chatPreview')
      })
    ))
  }, [state.messages])

  function openChatImagePreview(urlInput: string, poolInput: string[]): void {
    const url = urlInput.trim()
    if (!url) return

    const pool = Array.from(new Set(
      (poolInput.length ? poolInput : [url])
        .map(item => item.trim())
        .filter(Boolean)
    ))

    const index = pool.indexOf(url)

    setChatImagePreview({
      images: pool.length ? pool : [url],
      startIndex: index >= 0 ? index : 0
    })
  }

  function openAppointmentShareDetails(appointment: ShowcaseChatAppointmentShare): void {
    setAppointmentDetailsItem(chatAppointmentShareToCard(appointment))
  }

  const [chatIsNearBottom, setChatIsNearBottom] = React.useState(true)

  const chatScrollKey = [
    state.messages[state.messages.length - 1]?.id || 'empty',
    previewDraftImages.length,
    state.pendingProduct?.dishId || 'no-product',
    state.pendingAppointment?.appointmentId || 'no-appointment',
    state.quotedMessageId || 'no-quote'
  ].join('|')

  const chatPreserveScrollAnchorKey = [
    state.messages[0]?.id || 'empty',
    state.messages.length
  ].join('|')

  const chatHasPendingMessageJump = Boolean(
    state.scrollToMessageId?.trim() &&
    state.scrollToMessageSignal
  )

  const chatShouldBlockAutoScrollToBottom = Boolean(
    state.windowMode === 'aroundMessage' ||
    chatHasPendingMessageJump
  )

  const chatShouldAutoScrollToBottom = Boolean(
    chatIsNearBottom &&
    !chatShouldBlockAutoScrollToBottom
  )

  function handleChatContentScroll(event: React.UIEvent<HTMLElement>): void {
    const element = event.currentTarget
    const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight
    const isNearBottom = distanceFromBottom <= 120

    setChatIsNearBottom(isNearBottom)

    ndjcHandleLoadOlderScroll(
      event,
      state.pagination,
      actions.onLoadOlderMessages
    )

    if (
      state.windowMode === 'aroundMessage' &&
      state.hasNewerMessages &&
      !state.isLoadingNewerMessages &&
      isNearBottom
    ) {
      void Promise.resolve(actions.onLoadNewerMessages())
    }
  }

  React.useLayoutEffect(() => {
    const targetId = state.scrollToMessageId?.trim()

    if (!targetId || !state.scrollToMessageSignal) return

    let cancelled = false

    const scrollToTarget = () => {
      if (cancelled) return

      const target = document.getElementById(`chat-message-${targetId}`)
      if (!target) return

      target.scrollIntoView({
        behavior: 'auto',
        block: 'center',
        inline: 'nearest'
      })
    }

    scrollToTarget()

    const frameId = window.requestAnimationFrame(() => {
      scrollToTarget()

      window.requestAnimationFrame(scrollToTarget)
    })

    const timeoutId = window.setTimeout(scrollToTarget, 120)

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(timeoutId)
    }
  }, [state.scrollToMessageId, state.scrollToMessageSignal, state.messages.length])

  React.useEffect(() => {
    const targetId = state.flashMessageId?.trim()

    if (!targetId || !state.flashSignal) return

    setActiveFlashMessageId(targetId)

    const timeoutId = window.setTimeout(() => {
      setActiveFlashMessageId(current => current === targetId ? null : current)
    }, 950)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [state.flashMessageId, state.flashSignal])

  React.useEffect(() => {
    if (!activeMessageMenuId) return

    function handleDocumentPointerDown(event: PointerEvent): void {
      const target = event.target instanceof HTMLElement ? event.target : null
      if (!target) return

      if (target.closest('[data-ndjc-chat-message-menu="true"]')) return

      setActiveMessageMenuId(null)
    }

    document.addEventListener('pointerdown', handleDocumentPointerDown, true)

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
    }
  }, [activeMessageMenuId])

  React.useEffect(() => {
    setActiveMessageMenuId(null)
  }, [
    state.messages.length,
    state.selectionMode,
    state.focusedMessageId,
    state.findQuery,
    state.scrollToMessageId
  ])

  function quoteProductFor(message: ShowcaseChatMessage): ShowcaseChatProductShare | null {
    const directQuotePreview = String(message.quotePreviewText || '').trim()
    const parsedQuoteProduct = directQuotePreview
      ? parseNdjcProductBlock(directQuotePreview)
      : null

    if (parsedQuoteProduct) {
      return chatProductShareFromParsedProduct(parsedQuoteProduct)
    }

    const quotedId = message.quotedMessageId?.trim()
    if (!quotedId) return null

    const quotedMessage = messageById.get(quotedId)
    if (!quotedMessage?.product) return null

    return quotedMessage.product
  }

  function quotePreviewFor(message: ShowcaseChatMessage): string {
    const directQuotePreview = String(message.quotePreviewText || '').trim()
    const directQuoteProduct = directQuotePreview
      ? parseNdjcProductBlock(directQuotePreview)
      : null

    if (directQuoteProduct) return directQuoteProduct.title || 'Shared item'
    if (directQuotePreview) return directQuotePreview

    const quotedId = message.quotedMessageId?.trim()
    if (!quotedId) return ''

    const quotedMessage = messageById.get(quotedId)
    if (!quotedMessage) return ''

    return quotePreviewTextFromMessage(quotedMessage)
  }

  function composerQuoteProduct(): ShowcaseChatProductShare | null {
    const quotedId = state.quotedMessageId?.trim()
    if (!quotedId) return null

    const quotedMessage = messageById.get(quotedId)
    if (!quotedMessage?.product) return null

    return quotedMessage.product
  }

  function composerQuotePreviewText(): string {
    const quotedId = state.quotedMessageId?.trim()
    if (!quotedId) return ''

    const quotedMessage = messageById.get(quotedId)
    if (!quotedMessage) return 'Selected message'

    return quotePreviewTextFromMessage(quotedMessage)
  }

  return (
    <NdjcUnifiedBackground
      className="ndjc-chat-keyboard-shell"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <NdjcConversationPageScaffold
        wrapWithUnifiedBackground={false}
        showTopBar
        title={state.title}
        subtitle={undefined}
        actions={actions}
        className="ndjc-chat-thread-screen"
        isSelectionMode={state.selectionMode}
        selectedCount={state.selectedMessageIds.length}
        contentPaddingTop={12}
        contentPaddingBottom={0}
        contentPaddingX={APK_CHAT_UI.bodyPaddingX}
        verticalItemSpacing={APK_CHAT_UI.messageRowGap}
        contentScrollKey={chatScrollKey}
        contentAutoScrollToBottom={chatShouldAutoScrollToBottom}
        contentForceScrollToBottomSignal={state.scrollToBottomSignal}
        contentPreserveScrollAnchorKey={chatPreserveScrollAnchorKey}
        contentTrailingSpacerHeight={APK_CHAT_UI.chatBubbleToDividerGap}
        onContentScroll={handleChatContentScroll}
        topBarActions={
          state.selectionMode ? (
            <>
              <button
                type="button"
                style={{
                  width: 34,
                  height: 34,
                  border: 0,
                  borderRadius: 999,
                  padding: 0,
                  display: 'grid',
                  placeItems: 'center',
                  color: APK_CHAT_UI.danger,
                  background: 'transparent',
                  boxShadow: 'none',
                  fontSize: 18,
                  lineHeight: 1
                }}
                onClick={actions.onDeleteSelected}
                aria-label="Delete Selected"
              >
                ×
              </button>

              <button
                type="button"
                style={{
                  width: 34,
                  height: 34,
                  border: 0,
                  borderRadius: 999,
                  padding: 0,
                  display: 'grid',
                  placeItems: 'center',
                  color: APK_CHAT_UI.black65,
                  background: 'transparent',
                  boxShadow: 'none',
                  fontSize: 18,
                  lineHeight: 1
                }}
                onClick={actions.onExitSelection}
                aria-label="Exit Selection"
              >
                ✕
              </button>
            </>
          ) : null
        }

        footer={
          <section
            className="ndjc-chat-composer-column"
            style={{
              width: '100%',
              minWidth: 0,
              padding: `${APK_CHAT_UI.composerTopPadding}px ${APK_CHAT_UI.footerPaddingX}px calc(${APK_CHAT_UI.composerBottomPadding}px + env(safe-area-inset-bottom))`,
              display: 'grid',
              gap: 8,
              background: APK_CHAT_UI.pageBg,
              borderTop: '1px solid rgba(0, 0, 0, 0.10)',
              boxSizing: 'border-box'
            }}
          >
          {state.selectionMode ? (
            <section
              className="ndjc-chat-selection-footer"
              style={{
                width: '100%',
                height: 52,
                display: 'grid',
                placeItems: 'center'
              }}
            >
              <button
                type="button"
                style={{
                  width: 40,
                  height: 40,
                  border: 0,
                  borderRadius: 999,
                  padding: 0,
                  display: 'grid',
                  placeItems: 'center',
                  color: '#ffffff',
                  background: APK_CHAT_UI.danger,
                  boxShadow: 'none',
                  fontSize: 18,
                  lineHeight: 1
                }}
                onClick={actions.onDeleteSelected}
                aria-label="Delete selected"
              >
                ×
              </button>
            </section>
          ) : (
            <>
              {state.quotedMessageId ? (
                composerQuoteProduct() ? (
                  <NdjcComposerProductQuoteBar
                    product={composerQuoteProduct() as ShowcaseChatProductShare}
                    available={
                      actions.isProductAvailable
                        ? actions.isProductAvailable((composerQuoteProduct() as ShowcaseChatProductShare).dishId)
                        : true
                    }
                    onCancel={actions.onCancelQuote}
                    onClick={() => {
                      const product = composerQuoteProduct()
                      if (product) {
                        actions.onOpenProductDetail(product.dishId)
                      }
                    }}
                  />
                ) : (
                  <NdjcComposerTextQuoteBar
                    text={composerQuotePreviewText()}
                    onCancel={actions.onCancelQuote}
                    onClick={() => actions.onJumpToMessage(state.quotedMessageId || '')}
                  />
                )
              ) : null}

              {previewDraftImages.length ? (
                <section
                  ref={draftImageRowRef}
                  className="ndjc-chat-draft-image-row"
                  style={{
                    width: '100%',
                    display: 'flex',
                    gap: 10,
                    paddingBottom: 10,
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    scrollbarWidth: 'none',
                    WebkitOverflowScrolling: 'touch',
                    touchAction: 'pan-x',
                    cursor: previewDraftImages.length > 1 ? 'grab' : 'default',
                    userSelect: 'none'
                  }}
                  onPointerDown={handleDraftImageRowPointerDown}
                  onPointerMove={handleDraftImageRowPointerMove}
                  onPointerUp={handleDraftImageRowPointerEnd}
                  onPointerCancel={handleDraftImageRowPointerEnd}
                  onPointerLeave={handleDraftImageRowPointerEnd}
                >
                  {previewDraftImages.map((url, index) => (
                    <span
                      key={`${url}-${index}`}
                      style={{
                        position: 'relative',
                        width: APK_CHAT_UI.draftPreviewSize,
                        minWidth: APK_CHAT_UI.draftPreviewSize,
                        height: APK_CHAT_UI.draftPreviewSize,
                        borderRadius: APK_CHAT_UI.draftPreviewCorner,
                        display: 'block',
                        overflow: 'hidden',
                        border: '1px solid rgba(0, 0, 0, 0.10)',
                        background: 'rgba(255, 255, 255, 0.92)',
                        boxShadow: 'none'
                      }}
                    >
                      <button
                        type="button"
                        data-draft-image-preview-url={url}
                        style={{
                          width: '100%',
                          height: '100%',
                          border: 0,
                          padding: 0,
                          display: 'block',
                          background: 'transparent',
                          boxShadow: 'none',
                          cursor: 'pointer'
                        }}
                        onClick={() => {
                          if (shouldSuppressDraftImageClick()) return

                          openChatImagePreview(url, previewDraftImages)
                        }}
                        aria-label="Preview draft image"
                      >
                        <NdjcShimmerImage
                          src={url}
                          alt="Draft image"
                          placeholderCornerRadius={APK_CHAT_UI.draftPreviewCorner}
                          contentScale="cover"
                          loading="eager"
                          fetchPriority="high"
                          decoding="async"
                        />
                      </button>

                      <button
                        type="button"
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: APK_CHAT_UI.draftPreviewRemoveButtonSize,
                          height: APK_CHAT_UI.draftPreviewRemoveButtonSize,
                          border: 0,
                          borderRadius: 999,
                          padding: 0,
                          display: 'grid',
                          placeItems: 'center',
                          color: APK_CHAT_UI.white,
                          background: 'rgba(0, 0, 0, 0.55)',
                          boxShadow: 'none',
                          fontSize: APK_CHAT_UI.draftPreviewRemoveIconSize,
                          lineHeight: 1,
                          cursor: 'pointer',
                          zIndex: 2
                        }}
                        onPointerDown={event => {
                          event.preventDefault()
                          event.stopPropagation()
                        }}
                        onPointerUp={event => {
                          event.preventDefault()
                          event.stopPropagation()
                        }}
                        onClick={event => {
                          event.preventDefault()
                          event.stopPropagation()
                          actions.onRemoveDraftImage(url)
                        }}
                        aria-label="Remove image"
                      >
                        ×
                      </button>

                      {previewDraftImages.length > 1 ? (
                        <span
                          style={{
                            position: 'absolute',
                            right: 4,
                            bottom: 4,
                            borderRadius: APK_CHAT_UI.draftPreviewCountRadius,
                            padding: `${APK_CHAT_UI.draftPreviewCountPaddingY}px ${APK_CHAT_UI.draftPreviewCountPaddingX}px`,
                            color: APK_CHAT_UI.white,
                            background: 'rgba(0, 0, 0, 0.45)',
                            fontSize: 11,
                            lineHeight: 1.2,
                            fontWeight: 500
                          }}
                        >
                          {index + 1}/{previewDraftImages.length}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </section>
              ) : null}

              {state.pendingProduct ? (
                <NdjcPendingProductBar
                  product={state.pendingProduct}
                  available={actions.isProductAvailable(state.pendingProduct.dishId)}
                  onOpen={actions.onOpenProductDetail}
                  onSend={actions.onSendPendingProduct}
                  onClear={actions.onClearPendingProduct}
                />
              ) : null}

              {state.pendingAppointment ? (
                <NdjcPendingAppointmentBar
                  appointment={state.pendingAppointment}
                  onOpen={openAppointmentShareDetails}
                  onSend={actions.onSendPendingAppointment}
                  onClear={actions.onClearPendingAppointment}
                />
              ) : null}

              {state.statusMessage?.trim() ? (
                <p
                  className="ndjc-chat-composer-status-message"
                  style={{
                    width: '100%',
                    maxWidth: '100%',
                    minWidth: 0,
                    margin: 0,
                    color: APK_CHAT_UI.danger,
                    fontSize: 12,
                    lineHeight: 1.35,
                    fontWeight: 500,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    boxSizing: 'border-box'
                  }}
                >
                  {state.statusMessage}
                </p>
              ) : null}

              <section
                className="ndjc-chat-composer-row"
                style={{
                  position: 'relative',
                  width: '100%',
                  minWidth: 0,
                  display: 'grid',
                  gridTemplateColumns: `${APK_CHAT_UI.attachButtonSize}px minmax(0, 1fr) ${APK_CHAT_UI.toolButtonWidth}px`,
                  gap: 8,
                  alignItems: 'end',
                  boxSizing: 'border-box'
                }}
              >
                <input
                  ref={photoLibraryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handlePhotoLibraryChange}
                />

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handleCameraCaptureChange}
                />

                <button
                  ref={plusMenuButtonRef}
                  type="button"
                  style={{
                    width: APK_CHAT_UI.attachButtonSize,
                    height: APK_CHAT_UI.attachButtonSize,
                    border: 0,
                    borderRadius: 999,
                    padding: 0,
                    display: 'grid',
                    placeItems: 'center',
                    color: APK_CHAT_UI.black65,
                    background: 'transparent',
                    boxShadow: 'none',
                    lineHeight: 1
                  }}
                  onClick={() => setPlusMenuExpanded(value => !value)}
                  aria-expanded={plusMenuExpanded}
                  aria-label="Attachments"
                >
                  <svg
                    width={APK_CHAT_UI.attachIconSize}
                    height={APK_CHAT_UI.attachIconSize}
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M8.25 12.75L14.95 6.05C16.25 4.75 18.35 4.75 19.65 6.05C20.95 7.35 20.95 9.45 19.65 10.75L10.65 19.75C8.55 21.85 5.15 21.85 3.05 19.75C0.95 17.65 0.95 14.25 3.05 12.15L12.35 2.85"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {plusMenuExpanded ? (
                  <section
                    ref={plusMenuPanelRef}
                    className="ndjc-chat-plus-menu"
                    style={apkChatPlusMenuStyle}
                  >
                    {state.canTogglePinned ? (
                      <button
                        type="button"
                        style={apkChatPlusMenuItemStyle(false)}
                        onClick={() => {
                          setPlusMenuExpanded(false)
                          actions.onTogglePinned()
                        }}
                      >
                        {state.pinned ? 'Unpin chat' : 'Pin chat'}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      style={apkChatPlusMenuItemStyle(false)}
                      onClick={() => {
                        setPlusMenuExpanded(false)
                        actions.onOpenMediaGallery()
                      }}
                    >
                      View photos
                    </button>

                    <button
                      type="button"
                      style={apkChatPlusMenuItemStyle(false)}
                      onClick={() => {
                        setPlusMenuExpanded(false)
                        actions.onOpenSearchResults()
                      }}
                    >
                      Search messages
                    </button>

                    <button
                      type="button"
                      style={apkChatPlusMenuItemStyle(false)}
                      onClick={() => {
                        openPhotoLibrary()
                      }}
                    >
                      Photo library
                    </button>

                    <button
                      type="button"
                      style={apkChatPlusMenuItemStyle(false)}
                      onClick={() => {
                        actions.onOpenCamera()
                        openCameraCapture()
                      }}
                    >
                      Camera
                    </button>
                  </section>
                ) : null}

                <span
                  className="ndjc-chat-input-surface"
                  style={apkChatInputShellStyle}
                >
                  <textarea
                    ref={chatComposerTextareaRef}
                    className="ndjc-chat-input"
                    style={apkChatTextareaStyle}
                    value={state.draft}
                    placeholder={state.inputPlaceholder || 'Message'}
                    onChange={event => {
                      resizeChatComposerTextarea(event.currentTarget)
                      actions.onDraftChange(event.currentTarget.value)
                    }}
                    rows={1}
                  />
                </span>

                <button
                  type="button"
                  style={{
                    width: APK_CHAT_UI.toolButtonWidth,
                    minWidth: APK_CHAT_UI.toolButtonWidth,
                    maxWidth: APK_CHAT_UI.toolButtonWidth,
                    height: APK_CHAT_UI.toolButtonHeight,
                    minHeight: APK_CHAT_UI.toolButtonHeight,
                    maxHeight: APK_CHAT_UI.toolButtonHeight,
                    border: 0,
                    borderRadius: APK_CHAT_UI.toolButtonRadius,
                    padding: 0,
                    margin: 0,
                    display: 'grid',
                    placeItems: 'center',
                    color: canSend ? NDJC_GLOBAL_UI_TOKENS.colors.surface : NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
                    background: canSend ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : NDJC_GLOBAL_UI_TOKENS.colors.controlDisabledSurface,
                    boxShadow: canSend ? '0 2px 6px rgba(0, 0, 0, 0.10)' : 'none',
                    fontSize: 14,
                    lineHeight: 1,
                    fontWeight: 600,
                    fontFamily: 'inherit',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    opacity: 1,
                    cursor: canSend ? 'pointer' : 'not-allowed',
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                    appearance: 'none',
                    WebkitAppearance: 'none'
                  }}
                  disabled={!canSend}
                  onClick={() => {
                    if (!canSend) return
                    actions.onSend()
                  }}
                >
                  {state.isSending ? (
                    <NdjcSpinner size={16} stroke={2} tone="light" />
                  ) : (
                    <span
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'grid',
                        placeItems: 'center',
                        lineHeight: 1,
                        textAlign: 'center'
                      }}
                    >
                      Send
                    </span>
                  )}
                </button>
              </section>
            </>
          )}
        </section>
        }
      >
      <style>
        {`
          @keyframes ndjc-chat-message-flash {
            0% {
              filter: brightness(1);
              transform: scale(1);
            }
            18% {
              filter: brightness(1.08);
              transform: scale(1.018);
            }
            38% {
              filter: brightness(1);
              transform: scale(1);
            }
            58% {
              filter: brightness(1.08);
              transform: scale(1.014);
            }
            100% {
              filter: brightness(1);
              transform: scale(1);
            }
          }
        `}
      </style>

      <ChatFindBar state={state} actions={actions} />

      <NdjcPaginationFooter
        pagination={state.pagination}
        idleText="Load earlier messages"
        loadingText="Loading earlier messages..."
        endText=""
        onLoadMore={actions.onLoadOlderMessages}
      />

      {state.messages.length ? (
        state.messages.map((message, index) => {
          const currentKey = minuteKey(message.createdAtText)
          const previousKey = index > 0 ? minuteKey(state.messages[index - 1].createdAtText) : ''
          const showMinuteHeader = currentKey && currentKey !== previousKey

          return (
            <React.Fragment key={message.id}>
              {showMinuteHeader ? (
                <NdjcConversationTimePill text={timeHeaderText(message.createdAtText)} />
              ) : null}

              <ChatMessageBubble
                message={message}
                actions={actions}
                quotePreviewText={quotePreviewFor(message)}
                quoteProduct={quoteProductFor(message)}
                imagePreviewPool={allThreadImageUrls}
                selectionMode={state.selectionMode}
                focused={state.focusedMessageId === message.id}
                matched={state.findResultIds.includes(message.id)}
                flashing={activeFlashMessageId === message.id}
                menuOpen={activeMessageMenuId === message.id}
                onOpenMenu={() => setActiveMessageMenuId(message.id)}
                onCloseMenu={() => setActiveMessageMenuId(current => current === message.id ? null : current)}
                onOpenImagePreview={openChatImagePreview}
                onOpenAppointmentDetail={openAppointmentShareDetails}
              />
            </React.Fragment>
          )
        })
      ) : null}

      {state.windowMode === 'aroundMessage' ? (
        <NdjcPaginationFooter
          pagination={{
            hasMore: state.hasNewerMessages,
            isLoadingMore: state.isLoadingNewerMessages
          }}
          idleText="Load newer messages"
          loadingText="Loading newer messages..."
          endText=""
          onLoadMore={actions.onLoadNewerMessages}
        />
      ) : null}

      {chatImagePreview ? (
        <NdjcFullscreenImageViewerScreen
          images={chatImagePreview.images}
          startIndex={chatImagePreview.startIndex}
          onDismiss={() => setChatImagePreview(null)}
          onSave={actions.onSavePreviewImage}
        />
      ) : null}

      <CustomerBookingDetailsBottomSheet
        item={appointmentDetailsItem}
        onClose={closeAppointmentDetailsSheet}
        onOpenProduct={actions.onOpenProductDetail}
        onCopy={actions.onCopy}
      />
    </NdjcConversationPageScaffold>
  </NdjcUnifiedBackground>
  )
}