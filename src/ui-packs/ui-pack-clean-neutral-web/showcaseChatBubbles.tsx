'use client'

import React from 'react'
import type {
  ShowcaseChatActions,
  ShowcaseChatAppointmentShare,
  ShowcaseChatMessage,
  ShowcaseChatProductShare
} from '@/contracts/showcase-ui'
import {
  selectChatImageUrls,
  selectShowcaseImageBlurDataUrl,
  selectShowcaseImageVariantList
} from '@/features/feature-showcase-web/showcaseImageVariants'
import {
  cx,
  NDJC_GLOBAL_UI_TOKENS,
  APK_APPOINTMENT_UI,
  appointmentListTimeText,
  NdjcItemStatusBadgeRow,
  APK_CHAT_UI,
  apkChatMessageRowStyle,
  apkChatMessageContentRowStyle,
  apkChatRetryButtonStyle,
  apkChatRetryIconStyle,
  apkChatMessageStackStyle,
  apkChatFailedBubbleRowStyle,
  apkChatBubbleOnlyStackStyle,
  apkChatRichRetryBubbleHostStyle,
  apkChatRichRetryButtonOverlayStyle,
  NdjcChatMessageMenuPlacement,
  apkChatMessageMenuStyle,
  apkChatMessageMenuItemStyle,
  apkChatTextBubbleStyle,
  apkChatTextStyle,
  apkChatTimeTextStyle,
  apkChatImageButtonBaseStyle,
  apkProductBubbleStyle,
  apkChatProductCardShellStyle,
  apkPendingProductBarStyle,
  apkPendingProductSideBarStyle,
  apkPendingProductActionColumnStyle,
  apkPendingProductIconButtonStyle,
  apkPendingProductPreviewCardStyle,
  apkChatRichBubbleFrameStyle,
  NdjcPillBadge,
  NdjcShimmerImage,
  NdjcLinkedCatalogItemCard,
  copyTextToClipboard
} from './showcaseCommonComponents'
import { AppointmentCatalogItemCard } from './showcaseBookingScreens'

function NdjcProductCardBubble({
  product,
  available,
  onOpen
}: {
  product: ShowcaseChatProductShare
  available: boolean
  onOpen: (dishId: string) => void
}) {
  const cleanImageUrl = product.imageUrl?.trim() || null
  const cleanTitle = product.title?.trim() || 'Selected item'
  const cleanPrice = product.price?.trim() || ''
  const cleanOriginalPrice = product.originalPriceText?.trim() || null
  const cleanDiscountPrice = product.discountPriceText?.trim() || null

  return (
    <section
      className="ndjc-product-card-bubble"
      style={apkProductBubbleStyle}
    >
      <section style={apkChatProductCardShellStyle}>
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
    </section>
  )
}

function ChatProductBubble({
  product,
  available,
  outgoing,
  selected,
  focused,
  matched,
  onOpen
}: {
  product: ShowcaseChatProductShare
  available: boolean
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
  onOpen: (dishId: string) => void
}) {
  return (
    <section
      className={cx(
        'ndjc-chat-product-bubble-frame',
        outgoing && 'is-outgoing',
        selected && 'is-selected',
        focused && 'is-focused',
        matched && 'is-matched'
      )}
      style={apkChatRichBubbleFrameStyle({
        outgoing,
        selected,
        focused,
        matched
      })}
    >
      <NdjcProductCardBubble
        product={product}
        available={available}
        onOpen={onOpen}
      />
    </section>
  )
}

function appointmentShareStatusDisplayLabel(appointment: ShowcaseChatAppointmentShare): string {
  const status = appointment.statusLabel?.trim() || 'Pending'

  if (status === 'Cancelled' && appointment.cancelledBy === 'customer') {
    return 'Cancelled by customer'
  }

  return status
}

function appointmentShareCompactStatusBadgeLabel(appointment: ShowcaseChatAppointmentShare): string {
  const status = appointment.statusLabel?.trim() || 'Pending'
  const normalizedStatus = status.toLowerCase()
  const cancelledBy = String(appointment.cancelledBy || '').trim().toLowerCase()

  if (
    normalizedStatus === 'cancelled by customer' ||
    normalizedStatus === 'booking cancelled by customer' ||
    (normalizedStatus === 'cancelled' && cancelledBy === 'customer')
  ) {
    return 'Cancelled by customer'
  }

  if (normalizedStatus === 'cancelled') {
    return 'Cancelled'
  }

  if (
    normalizedStatus === 'confirmed' ||
    normalizedStatus === 'confirmed by merchant'
  ) {
    return 'Confirmed'
  }

  if (
    normalizedStatus === 'pending' ||
    normalizedStatus === 'pending confirmation'
  ) {
    return 'Pending'
  }

  return status
}

export function appointmentShareSummaryText(appointment: ShowcaseChatAppointmentShare): string {
  const status = appointmentShareStatusDisplayLabel(appointment)
  const title = appointment.title?.trim() || 'General appointment'
  const timeText = appointmentListTimeText(appointment.preferredDate, appointment.preferredTime)
  const parts = [
    status === 'Pending' ? '' : status,
    title,
    timeText
  ].map(value => value.trim()).filter(Boolean)

  return parts.join(' · ')
}

function NdjcAppointmentCardBubble({
  appointment,
  onOpen
}: {
  appointment: ShowcaseChatAppointmentShare
  onOpen: (appointment: ShowcaseChatAppointmentShare) => void
}) {
  const cleanImageUrl = appointment.imageUrl?.trim() || null
  const cleanTitle = appointment.title?.trim() || 'General appointment'
  const cleanStatus = appointmentShareCompactStatusBadgeLabel(appointment)

  return (
    <section
      className="ndjc-appointment-card-bubble"
      style={apkProductBubbleStyle}
    >
      <section style={apkChatProductCardShellStyle}>
        <AppointmentCatalogItemCard
          title={cleanTitle}
          imageUrl={cleanImageUrl}
          priceTextValue={appointment.priceText}
          originalPriceTextValue={appointment.originalPriceText}
          discountPriceTextValue={appointment.discountPriceText}
          categoryText={null}
          itemAvailable={true}
          allowClickWhenUnavailable
          onOpen={() => onOpen(appointment)}
          bottom={
            <>
              <span
                style={{
                  color: APK_APPOINTMENT_UI.black75,
                  fontSize: APK_APPOINTMENT_UI.bodyMediumSize,
                  lineHeight: APK_APPOINTMENT_UI.bodyMediumLineHeight,
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {appointmentListTimeText(appointment.preferredDate, appointment.preferredTime)}
              </span>

              <div style={{ height: 4 }} aria-hidden="true" />

              <NdjcPillBadge selected allowOverflow>
                {cleanStatus}
              </NdjcPillBadge>
            </>
          }
        />
      </section>
    </section>
  )
}

function ChatAppointmentBubble({
  appointment,
  outgoing,
  selected,
  focused,
  matched,
  onOpen
}: {
  appointment: ShowcaseChatAppointmentShare
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
  onOpen: (appointment: ShowcaseChatAppointmentShare) => void
}) {
  return (
    <section
      className={cx(
        'ndjc-chat-appointment-bubble-frame',
        outgoing && 'is-outgoing',
        selected && 'is-selected',
        focused && 'is-focused',
        matched && 'is-matched'
      )}
      style={apkChatRichBubbleFrameStyle({
        outgoing,
        selected,
        focused,
        matched
      })}
    >
      <NdjcAppointmentCardBubble
        appointment={appointment}
        onOpen={onOpen}
      />
    </section>
  )
}

export function NdjcPendingAppointmentBar({
  appointment,
  onOpen,
  onSend,
  onClear
}: {
  appointment: ShowcaseChatAppointmentShare
  onOpen: (appointment: ShowcaseChatAppointmentShare) => void
  onSend: () => void
  onClear: () => void
}) {
  const cleanImageUrl = appointment.imageUrl?.trim() || null
  const cleanTitle = appointment.title?.trim() || 'General appointment'
  const cleanStatus = appointmentShareCompactStatusBadgeLabel(appointment)

  return (
    <section className="ndjc-pending-appointment-bar" style={apkPendingProductBarStyle}>
      <span style={apkPendingProductSideBarStyle} aria-hidden="true" />

      <section
        style={apkPendingProductPreviewCardStyle}
      >
        <AppointmentCatalogItemCard
          title={cleanTitle}
          imageUrl={cleanImageUrl}
          priceTextValue={null}
          categoryText={null}
          itemAvailable={appointment.itemAvailable && Boolean(appointment.sourceDishId)}
          allowClickWhenUnavailable
          onOpen={() => onOpen(appointment)}
          bottom={
            <>
              <span
                style={{
                  color: APK_APPOINTMENT_UI.black75,
                  fontSize: APK_APPOINTMENT_UI.bodyMediumSize,
                  lineHeight: APK_APPOINTMENT_UI.bodyMediumLineHeight,
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {appointmentListTimeText(appointment.preferredDate, appointment.preferredTime)}
              </span>

              <div style={{ height: 4 }} aria-hidden="true" />

              <NdjcPillBadge selected>
                {cleanStatus}
              </NdjcPillBadge>
            </>
          }
        />
      </section>

      <section
        className="ndjc-pending-appointment-actions"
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
          style={apkPendingProductIconButtonStyle('send')}
          onClick={onSend}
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

function NdjcChatSingleImageBubble({
  url,
  blurDataUrl,
  outgoing,
  shouldSuppressClick,
  onOpen
}: {
  url: string
  blurDataUrl?: string | null
  outgoing?: boolean
  shouldSuppressClick?: () => boolean
  onOpen: (url: string) => void
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-chat-single-image-bubble', outgoing && 'is-outgoing')}
      style={{
        ...apkChatImageButtonBaseStyle,
        width: APK_CHAT_UI.singleImageWidth,
        height: APK_CHAT_UI.singleImageHeight
      }}
      onClick={event => {
        if (shouldSuppressClick?.()) {
          event.preventDefault()
          event.stopPropagation()
          return
        }

        onOpen(url)
      }}
    >
      <NdjcShimmerImage
        src={url}
        alt="Chat image"
        placeholderCornerRadius={APK_CHAT_UI.imageRadius}
        contentScale="cover"
        loading="lazy"
        fetchPriority="low"
        decoding="async"
        imageWidth={APK_CHAT_UI.singleImageWidth}
        imageHeight={APK_CHAT_UI.singleImageHeight}
        sizes="min(72vw, 260px)"
        blurDataUrl={blurDataUrl}
      />
    </button>
  )
}

function NdjcChatImageBubbleUi({
  url,
  onOpen
}: {
  url: string
  onOpen: (url: string) => void
}) {
  return (
    <button
      type="button"
      className="ndjc-chat-image-bubble-ui"
      style={{
        ...apkChatImageButtonBaseStyle,
        width: APK_CHAT_UI.gridImageSize,
        height: APK_CHAT_UI.gridImageSize
      }}
      onClick={() => onOpen(url)}
    >
      <NdjcShimmerImage
        src={url}
        alt="Chat image"
        placeholderCornerRadius={APK_CHAT_UI.imageRadius}
        contentScale="cover"
      />
    </button>
  )
}

function NdjcChatImagesGridUi({
  urls,
  previewUrls,
  blurDataUrls,
  outgoing,
  previewPool,
  shouldSuppressClick,
  onOpen
}: {
  urls: string[]
  previewUrls?: string[]
  blurDataUrls?: Array<string | null | undefined>
  outgoing?: boolean
  previewPool: string[]
  shouldSuppressClick?: () => boolean
  onOpen: (url: string, pool: string[]) => void
}) {
  const cleanUrls = urls.map(url => url.trim()).filter(Boolean)
  const cleanPreviewUrls = (previewUrls || []).map(url => url.trim()).filter(Boolean)
  const cleanPreviewPool = previewPool.map(url => url.trim()).filter(Boolean)
  if (!cleanUrls.length) return null

  return (
    <section
      className={cx('ndjc-chat-images-bubble-list', outgoing && 'is-outgoing')}
      style={{
        width: '100%',
        display: 'grid',
        justifyItems: outgoing ? 'end' : 'start',
        gap: 8
      }}
    >
      {cleanUrls.map((url, index) => (
        <div
          key={`${url}-${index}`}
          className="ndjc-chat-image-bubble-row"
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: outgoing ? 'flex-end' : 'flex-start',
            paddingTop: index === 0 ? 6 : 8,
            boxSizing: 'border-box'
          }}
        >
          <NdjcChatSingleImageBubble
            url={url}
            blurDataUrl={blurDataUrls?.[index] || null}
            outgoing={outgoing}
            shouldSuppressClick={shouldSuppressClick}
            onOpen={() => {
              const previewUrl = cleanPreviewUrls[index] || url
              const pool = cleanPreviewPool.length ? cleanPreviewPool : cleanPreviewUrls.length ? cleanPreviewUrls : cleanUrls
              onOpen(previewUrl, pool)
            }}
          />
        </div>
      ))}
    </section>
  )
}

function NdjcChatQuoteBlock({
  text,
  onClick
}: {
  text: string
  onClick?: () => void
}) {
  const cleanText = text.trim()
  if (!cleanText) return null

  return (
    <button
      type="button"
      className="ndjc-chat-quote-block"
      style={{
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        border: 0,
        borderRadius: APK_CHAT_UI.quotedBarRadius,
        padding: 0,
        display: 'block',
        textAlign: 'left',
        color: APK_CHAT_UI.black,
        background: APK_CHAT_UI.white,
        cursor: onClick ? 'pointer' : 'default',
        boxSizing: 'border-box'
      }}
      onClick={onClick}
      disabled={!onClick}
    >
      <span
        style={{
          width: '100%',
          minWidth: 0,
          border: '1px solid rgba(0, 0, 0, 0.18)',
          borderRadius: APK_CHAT_UI.quotedBarRadius,
          padding: `${APK_CHAT_UI.quotedBarPaddingY}px ${APK_CHAT_UI.quotedBarPaddingX}px ${APK_CHAT_UI.quotedBarPaddingY}px ${APK_CHAT_UI.quotedBarPaddingX + APK_CHAT_UI.quoteRailWidth + APK_CHAT_UI.quoteRailGap}px`,
          display: 'flex',
          alignItems: 'stretch',
          color: APK_CHAT_UI.black,
          backgroundColor: APK_CHAT_UI.white,
          backgroundImage: `linear-gradient(to right, ${APK_CHAT_UI.brand} 0px, ${APK_CHAT_UI.brand} ${APK_CHAT_UI.quoteRailWidth}px, transparent ${APK_CHAT_UI.quoteRailWidth}px, transparent 100%)`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${APK_CHAT_UI.quoteRailWidth}px calc(100% - ${APK_CHAT_UI.quotedBarPaddingY * 2}px)`,
          backgroundPosition: `${APK_CHAT_UI.quotedBarPaddingX}px ${APK_CHAT_UI.quotedBarPaddingY}px`,
          boxSizing: 'border-box'
        }}
      >
        <span
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            maxWidth: '100%',
            display: 'grid',
            gap: 2
          }}
        >
          <span
            style={{
              color: APK_CHAT_UI.black55,
              fontSize: APK_CHAT_UI.quoteLabelSize,
              lineHeight: 1.2,
              fontWeight: 500
            }}
          >
            Replying to
          </span>

          <strong
            style={{
              color: APK_CHAT_UI.black70,
              fontSize: APK_CHAT_UI.quoteTextSize,
              lineHeight: 1.25,
              fontWeight: 600,
              minWidth: 0,
              maxWidth: '100%',
              display: 'block',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word'
            }}
          >
            {cleanText}
          </strong>
        </span>
      </span>
    </button>
  )
}

function NdjcChatQuotedProductBlock({
  product,
  available,
  onOpen
}: {
  product: ShowcaseChatProductShare
  available: boolean
  onOpen: (dishId: string) => void
}) {
  const cleanTitle = product.title?.trim() || 'Shared item'
  const cleanPrice = product.price?.trim() || ''
  const cleanOriginalPrice = product.originalPriceText?.trim() || null
  const cleanDiscountPrice = product.discountPriceText?.trim() || null
  const cleanImageUrl = product.imageUrl?.trim() || null

  return (
    <section
      className="ndjc-chat-quoted-product-block"
      style={{
        width: '100%',
        maxWidth: APK_CHAT_UI.productQuoteMaxWidth,
        border: '1px solid rgba(0, 0, 0, 0.18)',
        borderRadius: APK_CHAT_UI.productRadius,
        padding: 2,
        background: APK_CHAT_UI.white,
        boxSizing: 'border-box',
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
        onOpen={() => {
          if (available) {
            onOpen(product.dishId)
          }
        }}
        middle={
          <NdjcItemStatusBadgeRow
            recommended={product.isRecommended}
            hidden={false}
          />
        }
      />
    </section>
  )
}

function NdjcChatTextBubbleFrame({
  children,
  outgoing,
  selected,
  focused,
  matched
}: {
  children: React.ReactNode
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
}) {
  return (
    <div
      className="ndjc-chat-text-bubble"
      style={{
        ...apkChatTextBubbleStyle(
          outgoing,
          selected,
          focused,
          matched
        ),
        width: 'fit-content',
        minWidth: 0,
        maxWidth: '100%',
        display: 'grid',
        gap: APK_CHAT_UI.richBubblePadding,
        overflow: 'visible',
        boxSizing: 'border-box',
        justifySelf: outgoing ? 'end' : 'start'
      }}
    >
      {children}
    </div>
  )
}

function NdjcChatBodyText({
  body,
  outgoing
}: {
  body: string
  outgoing?: boolean
}) {
  const cleanBody = body.trim()
  if (!cleanBody) return null

  return (
    <p
      style={{
        ...apkChatTextStyle,
        width: 'auto',
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: `${APK_CHAT_UI.textBubblePaddingY}px ${APK_CHAT_UI.textBubblePaddingX}px`,
        color: outgoing ? NDJC_GLOBAL_UI_TOKENS.colors.surface : NDJC_GLOBAL_UI_TOKENS.colors.textBody,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        wordBreak: 'break-word'
      }}
    >
      {cleanBody}
    </p>
  )
}

function NdjcChatPlainTextBubble({
  body,
  outgoing,
  selected,
  focused,
  matched
}: {
  body: string
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
}) {
  const cleanBody = body.trim()
  if (!cleanBody) return null

  return (
    <NdjcChatTextBubbleFrame
      outgoing={outgoing}
      selected={selected}
      focused={focused}
      matched={matched}
    >
      <NdjcChatBodyText body={cleanBody} outgoing={outgoing} />
    </NdjcChatTextBubbleFrame>
  )
}

function NdjcChatTextQuoteBubble({
  body,
  quoteText,
  outgoing,
  selected,
  focused,
  matched,
  onJumpToQuote
}: {
  body: string
  quoteText: string
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
  onJumpToQuote: () => void
}) {
  const cleanBody = body.trim()
  const cleanQuoteText = quoteText.trim()

  if (!cleanBody && !cleanQuoteText) return null

  return (
    <NdjcChatTextBubbleFrame
      outgoing={outgoing}
      selected={selected}
      focused={focused}
      matched={matched}
    >
      <NdjcChatBodyText body={cleanBody} outgoing={outgoing} />

      {cleanQuoteText ? (
        <section
          className="ndjc-chat-quote-width-shell"
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box'
          }}
        >
          <NdjcChatQuoteBlock
            text={cleanQuoteText}
            onClick={onJumpToQuote}
          />
        </section>
      ) : null}
    </NdjcChatTextBubbleFrame>
  )
}

function NdjcChatProductQuoteBubble({
  body,
  quoteProduct,
  outgoing,
  selected,
  focused,
  matched,
  isProductAvailable,
  onOpenProduct
}: {
  body: string
  quoteProduct: ShowcaseChatProductShare
  outgoing?: boolean
  selected?: boolean
  focused?: boolean
  matched?: boolean
  isProductAvailable?: (dishId: string) => boolean
  onOpenProduct: (dishId: string) => void
}) {
  const cleanBody = body.trim()

  return (
    <NdjcChatTextBubbleFrame
      outgoing={outgoing}
      selected={selected}
      focused={focused}
      matched={matched}
    >
      <NdjcChatBodyText body={cleanBody} outgoing={outgoing} />

<section
  className="ndjc-chat-product-quote-shell"
  style={{
    width: '100%',
    maxWidth: `min(100%, ${APK_CHAT_UI.productQuoteMaxWidth}px)`,
    minWidth: 0,
    boxSizing: 'border-box'
  }}
>
        <NdjcChatQuotedProductBlock
          product={quoteProduct}
          available={
            isProductAvailable
              ? isProductAvailable(quoteProduct.dishId)
              : true
          }
          onOpen={onOpenProduct}
        />
      </section>
    </NdjcChatTextBubbleFrame>
  )
}

export function ChatMessageBubble({
  message,
  actions,
  quotePreviewText,
  quoteProduct,
  imagePreviewPool,
  selectionMode,
  focused,
  matched,
  flashing,
  menuOpen,
  onOpenMenu,
  onCloseMenu,
  onOpenImagePreview,
  onOpenAppointmentDetail
}: {
  message: ShowcaseChatMessage
  actions: ShowcaseChatActions
  quotePreviewText: string
  quoteProduct: ShowcaseChatProductShare | null
  imagePreviewPool: string[]
  selectionMode: boolean
  focused?: boolean
  matched?: boolean
  flashing?: boolean
  menuOpen: boolean
  onOpenMenu: () => void
  onCloseMenu: () => void
  onOpenImagePreview: (url: string, pool: string[]) => void
  onOpenAppointmentDetail: (appointment: ShowcaseChatAppointmentShare) => void
}) {
  const articleRef = React.useRef<HTMLElement | null>(null)
  const longPressTimerRef = React.useRef<number | null>(null)
  const longPressReleaseTimerRef = React.useRef<number | null>(null)
  const pointerStartRef = React.useRef<{
    pointerId: number
    x: number
    y: number
  } | null>(null)
  const suppressClickUntilRef = React.useRef(0)
  const longPressTriggeredRef = React.useRef(false)
  const [menuPlacement, setMenuPlacement] = React.useState<NdjcChatMessageMenuPlacement>('below')

  const unavailable = Boolean(
    actions.isProductAvailable &&
    message.product &&
    !actions.isProductAvailable(message.product.dishId)
  )

  const isProductBubble = Boolean(message.product)
  const isAppointmentBubble = Boolean(message.appointment)
  const isImageOnlyBubble = Boolean(message.imageUrls.length && !message.body.trim() && !message.product && !message.appointment)

  function shouldSuppressClick(): boolean {
    return longPressTriggeredRef.current || Date.now() < suppressClickUntilRef.current
  }

  function suppressNextClick(): void {
    suppressClickUntilRef.current = Date.now() + 760
  }

  function estimateMessageMenuHeight(): number {
    const itemCount = isProductBubble || isAppointmentBubble || isImageOnlyBubble
      ? 1
      : message.body.trim()
        ? 2
        : 1

    return (
      APK_CHAT_UI.messageMenuPadding * 2 +
      APK_CHAT_UI.messageMenuItemHeight * itemCount +
      Math.max(0, itemCount - 1) * 2
    )
  }

  function updateMessageMenuPlacement(): void {
    const article = articleRef.current

    if (!article || typeof window === 'undefined') {
      setMenuPlacement('below')
      return
    }

    const stack = article.querySelector('.ndjc-chat-message-stack')
    const anchor = stack instanceof HTMLElement ? stack : article
    const anchorRect = anchor.getBoundingClientRect()
    const scrollBody = article.closest('.ndjc-conversation-body')
    const boundaryRect = scrollBody instanceof HTMLElement
      ? scrollBody.getBoundingClientRect()
      : null

    const boundaryTop = boundaryRect?.top ?? 0
    const boundaryBottom = boundaryRect?.bottom ?? window.innerHeight
    const menuHeight = estimateMessageMenuHeight()
    const menuGap = 4
    const safetyGap = 10
    const availableBelow = boundaryBottom - anchorRect.bottom
    const availableAbove = anchorRect.top - boundaryTop

    if (
      availableBelow < menuHeight + menuGap + safetyGap &&
      availableAbove > availableBelow
    ) {
      setMenuPlacement('above')
      return
    }

    setMenuPlacement('below')
  }

  function clearLongPressTimer() {
    if (longPressTimerRef.current != null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  function clearLongPressReleaseTimer() {
    if (longPressReleaseTimerRef.current != null) {
      window.clearTimeout(longPressReleaseTimerRef.current)
      longPressReleaseTimerRef.current = null
    }
  }

  function openMessageMenu() {
    clearLongPressTimer()
    clearLongPressReleaseTimer()
    longPressTriggeredRef.current = true
    suppressNextClick()
    updateMessageMenuPlacement()
    onOpenMenu()
  }

  function closeMessageMenu() {
    clearLongPressTimer()
    onCloseMenu()
  }

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return

    clearLongPressTimer()
    clearLongPressReleaseTimer()
    longPressTriggeredRef.current = false

    pointerStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY
    }

    longPressTimerRef.current = window.setTimeout(() => {
      openMessageMenu()
      longPressTimerRef.current = null
    }, 460)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
    const pointerStart = pointerStartRef.current
    if (!pointerStart || pointerStart.pointerId !== event.pointerId) return

    const deltaX = event.clientX - pointerStart.x
    const deltaY = event.clientY - pointerStart.y
    const distance = Math.sqrt((deltaX * deltaX) + (deltaY * deltaY))

    if (distance > 10 && !longPressTriggeredRef.current) {
      clearLongPressTimer()
      pointerStartRef.current = null
    }
  }

  function handlePointerEnd() {
    clearLongPressTimer()
    pointerStartRef.current = null

    if (longPressTriggeredRef.current) {
      suppressNextClick()
      clearLongPressReleaseTimer()

      longPressReleaseTimerRef.current = window.setTimeout(() => {
        longPressTriggeredRef.current = false
        longPressReleaseTimerRef.current = null
      }, 780)
    }
  }

  function handleClickCapture(event: React.MouseEvent<HTMLElement>) {
    const target = event.target

    if (
      target instanceof Element &&
      target.closest('[data-ndjc-chat-message-menu="true"]')
    ) {
      return
    }

    if (!shouldSuppressClick()) return

    event.preventDefault()
    event.stopPropagation()
  }

  async function handleCopy() {
    const text = message.body.trim()

    await copyTextToClipboard(text)

    closeMessageMenu()
  }

  function handleQuote() {
    actions.onQuoteMessage(message.id)
    closeMessageMenu()
  }

  function handleSendAgain() {
    if (message.product) {
      actions.onUseProductCardAsPending(message.product)
      closeMessageMenu()
      return
    }

    if (message.appointment) {
      actions.onUseAppointmentCardAsPending(message.appointment)
      closeMessageMenu()
      return
    }

    if (message.imageUrls.length) {
      actions.onPickImages(message.imageUrls)
      closeMessageMenu()
      return
    }

    closeMessageMenu()
  }

  React.useEffect(() => {
    return () => {
      clearLongPressTimer()
      clearLongPressReleaseTimer()
    }
  }, [])

  const hasQuotedTextBlock = Boolean(message.quotedMessageId && !quoteProduct)
  const hasQuotedProductBlock = Boolean(message.quotedMessageId && quoteProduct)
  const hasTextOrQuoteBubble = Boolean(message.body || hasQuotedTextBlock || hasQuotedProductBlock)
  const isRichRetryBubble = Boolean(message.product || message.appointment)

  const shouldShowRetryButton = Boolean(
    message.outgoing &&
    message.failed
  )

  const messageBubbleContent = (
    <>
      {message.product ? (
        <ChatProductBubble
          product={message.product}
          available={!unavailable}
          outgoing={message.outgoing}
          selected={message.selected}
          focused={focused}
          matched={matched}
          onOpen={actions.onOpenProductDetail}
        />
      ) : null}

      {message.appointment ? (
        <ChatAppointmentBubble
          appointment={message.appointment}
          outgoing={message.outgoing}
          selected={message.selected}
          focused={focused}
          matched={matched}
          onOpen={onOpenAppointmentDetail}
        />
      ) : null}

      <NdjcChatImagesGridUi
        urls={
          selectShowcaseImageVariantList(message.imageVariants, 'chatThumb').length
            ? selectShowcaseImageVariantList(message.imageVariants, 'chatThumb')
            : selectChatImageUrls(message.imageUrls, 'chatThumb')
        }
        previewUrls={
          selectShowcaseImageVariantList(message.imageVariants, 'chatPreview').length
            ? selectShowcaseImageVariantList(message.imageVariants, 'chatPreview')
            : selectChatImageUrls(message.imageUrls, 'chatPreview')
        }
        blurDataUrls={(message.imageVariants || []).map(item => selectShowcaseImageBlurDataUrl(item))}
        outgoing={message.outgoing}
        previewPool={imagePreviewPool}
        shouldSuppressClick={shouldSuppressClick}
        onOpen={onOpenImagePreview}
      />

      {hasTextOrQuoteBubble ? (
        hasQuotedProductBlock && quoteProduct ? (
          <NdjcChatProductQuoteBubble
            body={message.body}
            quoteProduct={quoteProduct}
            outgoing={message.outgoing}
            selected={message.selected}
            focused={focused}
            matched={matched}
            isProductAvailable={actions.isProductAvailable}
            onOpenProduct={actions.onOpenProductDetail}
          />
        ) : hasQuotedTextBlock ? (
          <NdjcChatTextQuoteBubble
            body={message.body}
            quoteText={quotePreviewText || 'Quoted message'}
            outgoing={message.outgoing}
            selected={message.selected}
            focused={focused}
            matched={matched}
            onJumpToQuote={() => actions.onJumpToMessage(message.quotedMessageId || '')}
          />
        ) : (
          <NdjcChatPlainTextBubble
            body={message.body}
            outgoing={message.outgoing}
            selected={message.selected}
            focused={focused}
            matched={matched}
          />
        )
      ) : null}
    </>
  )

  return (
    <article
      ref={articleRef}
      id={`chat-message-${message.id}`}
      data-ndjc-chat-message-bubble="true"
      data-ndjc-chat-message-id={message.id}
      className={cx(
        'ndjc-chat-message-row',
        message.outgoing && 'is-outgoing',
        message.selected && 'is-selected',
        message.failed && 'is-failed',
        unavailable && 'is-unavailable',
        flashing && 'is-flashing'
      )}
      style={{
        ...apkChatMessageRowStyle(message.outgoing, message.selected, message.failed),
        animation: flashing ? 'ndjc-chat-message-flash 900ms ease-out 1' : undefined,
        borderRadius: APK_CHAT_UI.textBubbleRadius,
        willChange: flashing ? 'filter, transform' : undefined
      }}
      onContextMenu={event => {
        event.preventDefault()
        openMessageMenu()
      }}
      onDoubleClick={openMessageMenu}
      onClickCapture={handleClickCapture}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
    >
      <div
        className="ndjc-chat-message-content-row"
        style={apkChatMessageContentRowStyle(message.outgoing)}
      >
        <div
          className="ndjc-chat-message-stack"
          style={apkChatMessageStackStyle(message.outgoing, message.failed)}
        >
          {shouldShowRetryButton ? (
            isRichRetryBubble ? (
              <div
                className="ndjc-chat-rich-retry-bubble-host"
                style={apkChatRichRetryBubbleHostStyle()}
              >
                <button
                  type="button"
                  className="ndjc-chat-retry-button"
                  style={{
                    ...apkChatRetryButtonStyle(),
                    ...apkChatRichRetryButtonOverlayStyle()
                  }}
                  onClick={event => {
                    event.preventDefault()
                    event.stopPropagation()

                    if (message.failed) {
                      actions.onRetry(message.id)
                    }
                  }}
                  onPointerDown={event => {
                    event.stopPropagation()
                  }}
                  aria-label="Retry failed message"
                  title="Retry"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                    style={apkChatRetryIconStyle}
                  >
                    <path
                      d="M18.2 7.8A7.4 7.4 0 0 0 12.4 5C8.3 5 5 8.3 5 12.4C5 16.5 8.3 19.8 12.4 19.8C15.3 19.8 17.9 18.1 19.1 15.5C19.3 15 19.1 14.4 18.6 14.2C18.1 14 17.5 14.2 17.3 14.7C16.4 16.6 14.5 17.8 12.4 17.8C9.4 17.8 7 15.4 7 12.4C7 9.4 9.4 7 12.4 7C13.9 7 15.3 7.6 16.3 8.7H14.3C13.7 8.7 13.3 9.1 13.3 9.7C13.3 10.3 13.7 10.7 14.3 10.7H19.2C19.8 10.7 20.2 10.3 20.2 9.7V4.8C20.2 4.2 19.8 3.8 19.2 3.8C18.6 3.8 18.2 4.2 18.2 4.8V7.8Z"
                      fill="currentColor"
                    />
                  </svg>
                </button>

                {messageBubbleContent}
              </div>
            ) : (
              <div className="ndjc-chat-failed-bubble-row" style={apkChatFailedBubbleRowStyle()}>
                <button
                  type="button"
                  className="ndjc-chat-retry-button"
                  style={apkChatRetryButtonStyle()}
                  onClick={event => {
                    event.preventDefault()
                    event.stopPropagation()

                    if (message.failed) {
                      actions.onRetry(message.id)
                    }
                  }}
                  onPointerDown={event => {
                    event.stopPropagation()
                  }}
                  aria-label="Retry failed message"
                  title="Retry"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                    style={apkChatRetryIconStyle}
                  >
                    <path
                      d="M18.2 7.8A7.4 7.4 0 0 0 12.4 5C8.3 5 5 8.3 5 12.4C5 16.5 8.3 19.8 12.4 19.8C15.3 19.8 17.9 18.1 19.1 15.5C19.3 15 19.1 14.4 18.6 14.2C18.1 14 17.5 14.2 17.3 14.7C16.4 16.6 14.5 17.8 12.4 17.8C9.4 17.8 7 15.4 7 12.4C7 9.4 9.4 7 12.4 7C13.9 7 15.3 7.6 16.3 8.7H14.3C13.7 8.7 13.3 9.1 13.3 9.7C13.3 10.3 13.7 10.7 14.3 10.7H19.2C19.8 10.7 20.2 10.3 20.2 9.7V4.8C20.2 4.2 19.8 3.8 19.2 3.8C18.6 3.8 18.2 4.2 18.2 4.8V7.8Z"
                      fill="currentColor"
                    />
                  </svg>
                </button>

                <span
                  style={{
                    width: APK_CHAT_UI.retryButtonGap,
                    minWidth: APK_CHAT_UI.retryButtonGap
                  }}
                  aria-hidden="true"
                />

                <div
                  className="ndjc-chat-bubble-only-stack"
                  style={apkChatBubbleOnlyStackStyle(message.outgoing, false)}
                >
                  {messageBubbleContent}
                </div>
              </div>
            )
          ) : (
            messageBubbleContent
          )}

          {message.outgoing && message.statusText ? (
            <span className="ndjc-chat-message-status" style={apkChatTimeTextStyle}>
              {message.statusText}
            </span>
          ) : null}

          {menuOpen ? (
            <section
              data-ndjc-chat-message-menu="true"
              className="ndjc-chat-message-menu"
              style={apkChatMessageMenuStyle(message.outgoing, menuPlacement)}
              role="menu"
              onPointerDown={event => {
                event.stopPropagation()
              }}
              onPointerUp={event => {
                event.stopPropagation()
              }}
              onClick={event => {
                event.preventDefault()
                event.stopPropagation()
              }}
            >
              {isProductBubble || isAppointmentBubble || isImageOnlyBubble ? (
                <button
                  type="button"
                  style={apkChatMessageMenuItemStyle(false)}
                  onPointerDown={event => {
                    event.preventDefault()
                    event.stopPropagation()
                    handleSendAgain()
                  }}
                  onClick={event => {
                    event.preventDefault()
                    event.stopPropagation()
                  }}
                  role="menuitem"
                >
                  Send again
                </button>
              ) : (
                <>
                  {message.body.trim() ? (
                    <button
                      type="button"
                      style={apkChatMessageMenuItemStyle(false)}
                      onPointerDown={event => {
                        event.preventDefault()
                        event.stopPropagation()
                        void handleCopy()
                      }}
                      onClick={event => {
                        event.preventDefault()
                        event.stopPropagation()
                      }}
                      role="menuitem"
                    >
                      Copy
                    </button>
                  ) : null}

                  <button
                    type="button"
                    style={apkChatMessageMenuItemStyle(false)}
                    onPointerDown={event => {
                      event.preventDefault()
                      event.stopPropagation()
                      handleQuote()
                    }}
                    onClick={event => {
                      event.preventDefault()
                      event.stopPropagation()
                    }}
                    role="menuitem"
                  >
                    Quote
                  </button>
                </>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </article>
  )
}