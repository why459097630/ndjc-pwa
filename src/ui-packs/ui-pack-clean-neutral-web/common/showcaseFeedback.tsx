'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import React from 'react'
import type {
  ShowcasePaginationUiState,
  ShowcaseStoreUnavailableUiState
} from '@/contracts/showcase-ui'
import { APK_CORE_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NdjcSpinner } from './showcaseLayout'
import {
  APK_FILTER_UI,
  NdjcControlPillButton,
  NdjcTextField,
  apkSheetHeaderRootStyle,
  apkSheetHeaderRowStyle,
  apkSheetHeaderTitleStyle,
  apkSheetDividerStyle,
  apkSheetBackdropStyle,
  apkSheetSurfaceStyle,
  apkSheetDragHandleWrapStyle,
  apkSheetDragHandleStyle,
  apkSheetContentStyle
} from './showcaseControls'

export function NdjcStatusBadge({ children, tone = 'neutral', filled = false }: {
  children: React.ReactNode
  tone?: 'positive' | 'warning' | 'neutral' | 'accent'
  filled?: boolean
}) {
  const { colors, components, spacing } = NDJC_GLOBAL_UI_TOKENS
  const color = tone === 'positive' ? colors.success : tone === 'warning' || tone === 'accent' ? colors.brandStrong : colors.textMuted
  const background = tone === 'positive' ? colors.successSoft : tone === 'warning' || tone === 'accent' ? colors.brandSoft : filled ? colors.controlDisabledSurface : 'transparent'

  return <span style={{ display: 'inline-flex', alignItems: 'center', padding: `${spacing.xxs}px ${components.badge.paddingX}px`,
    borderRadius: components.badge.radius, background, color, fontSize: components.badge.fontSize,
    fontWeight: components.badge.fontWeight, lineHeight: NDJC_TEXT.lineHeights.small }}>{children}</span>
}

export function NdjcLoadingStatus({
  text = 'Loading…',
  layout = 'inline'
}: {
  text?: string
  layout?: 'inline' | 'centered'
}) {
  const [visible, setVisible] = React.useState(false)

  React.useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 250)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: layout === 'centered' ? 'center' : 'flex-start',
        gap: 8,
        minHeight: layout === 'centered' ? 120 : undefined,
        color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
        fontSize: NDJC_TEXT.sizes.small,
        lineHeight: NDJC_TEXT.lineHeights.small
      }}
    >
      <NdjcSpinner size={18} />
      <span>{text}</span>
    </div>
  )
}

export function NdjcListLoadingStatus({ text = 'Loading…' }: { text?: string }) {
  return <div style={{ width: '100%', minHeight: 120, flex: '1 1 auto', display: 'grid', placeItems: 'center' }}>
    <NdjcLoadingStatus text={text} layout="centered" />
  </div>
}

export const apkDialogBackdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000002,
  padding: 24,
  display: 'grid',
  placeItems: 'center',
  background: APK_CORE_UI.dialogBackdropColor
}

export const apkDialogSurfaceStyle: React.CSSProperties = {
  width: `min(100%, ${APK_CORE_UI.dialogWidth}px)`,
  borderRadius: APK_CORE_UI.dialogRadius,
  padding: APK_CORE_UI.dialogPadding,
  display: 'grid',
  gap: 18,
  boxSizing: 'border-box',
  color: APK_CORE_UI.dialogContentColor,
  background: APK_CORE_UI.dialogContainerColor,
  border: `1px solid ${APK_CORE_UI.dialogBorderColor}`,
  boxShadow: APK_CORE_UI.dialogElevation
}

export const apkDialogTitleStyle: React.CSSProperties = {
  margin: 0,
  color: APK_CORE_UI.dialogTitleColor,
  fontSize: APK_CORE_UI.dialogTitleSize,
  lineHeight: APK_CORE_UI.dialogTitleLineHeight,
  fontWeight: NDJC_TEXT.weights.medium
}

export const apkDialogMessageStyle: React.CSSProperties = {
  margin: 0,
  color: APK_CORE_UI.dialogMessageColor,
  fontSize: APK_CORE_UI.dialogMessageSize,
  lineHeight: APK_CORE_UI.dialogMessageLineHeight,
  fontWeight: NDJC_TEXT.weights.regular
}

export const apkDialogContentStyle: React.CSSProperties = {
  minWidth: 0,
  color: APK_CORE_UI.dialogContentColor,
  fontSize: APK_CORE_UI.dialogMessageSize,
  lineHeight: APK_CORE_UI.dialogMessageLineHeight,
  fontWeight: NDJC_TEXT.weights.regular
}

export function apkDialogTextButtonStyle({
  primary = false,
  destructive = false,
  disabled = false
}: {
  primary?: boolean
  destructive?: boolean
  disabled?: boolean
} = {}): React.CSSProperties {
  return {
    minHeight: APK_CORE_UI.dialogButtonHeight,
    border: 0,
    borderRadius: APK_CORE_UI.dialogButtonRadius,
    padding: `0 ${APK_CORE_UI.dialogButtonPaddingX}px`,
    display: 'inline-grid',
    placeItems: 'center',
    color: disabled
      ? APK_CORE_UI.dialogDisabledActionColor
      : destructive
        ? APK_CORE_UI.dialogDestructiveActionColor
        : primary
          ? APK_CORE_UI.dialogPrimaryActionColor
          : APK_CORE_UI.dialogSecondaryActionColor,
    background: 'transparent',
    boxShadow: 'none',
    fontSize: NDJC_TEXT.sizes.label,
    lineHeight: NDJC_TEXT.lineHeights.label,
    fontWeight: primary || destructive ? NDJC_TEXT.weights.medium : NDJC_TEXT.weights.medium,
    whiteSpace: 'nowrap',
    cursor: disabled ? 'not-allowed' : 'pointer'
  }
}

export const apkDialogActionsStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  alignItems: 'center',
  gap: 8
}

export const apkInlineEmptyStateRootStyle: React.CSSProperties = {
  width: '100%',
  padding: `${APK_CORE_UI.emptyVerticalPadding}px 0`,
  display: 'grid',
  placeItems: 'center',
  textAlign: 'center'
}

export const apkInlineEmptyStateColumnStyle: React.CSSProperties = {
  display: 'grid',
  justifyItems: 'center',
  gap: APK_CORE_UI.emptyGap
}

export const apkInlineEmptyStateTitleStyle: React.CSSProperties = {
  margin: 0,
  color: APK_CORE_UI.emptyTextColor,
  fontSize: APK_CORE_UI.emptyTitleSize,
  lineHeight: APK_CORE_UI.emptyTitleLineHeight,
  fontWeight: APK_CORE_UI.emptyTitleWeight,
  textAlign: 'center'
}

export const apkInlineEmptyStateMessageStyle: React.CSSProperties = {
  margin: 0,
  color: APK_CORE_UI.emptyTextColor,
  fontSize: APK_CORE_UI.emptyMessageSize,
  lineHeight: APK_CORE_UI.emptyMessageLineHeight,
  fontWeight: APK_CORE_UI.emptyMessageWeight,
  textAlign: 'center'
}

export const apkNoMoreListFooterStyle: React.CSSProperties = {
  width: '100%',
  marginTop: APK_CORE_UI.noMoreBalancedEdgeGap,
  padding: `0 0 ${APK_CORE_UI.noMoreBalancedEdgeGap}px`,
  color: APK_CORE_UI.noMoreTextColor,
  fontSize: APK_CORE_UI.noMoreTextSize,
  lineHeight: APK_CORE_UI.noMoreLineHeight,
  fontWeight: NDJC_TEXT.weights.regular,
  textAlign: 'center'
}

export const apkSnackbarHostStyle: React.CSSProperties = {
  position: 'absolute',
  left: 16,
  right: 16,
  bottom: `calc(${APK_CORE_UI.snackbarBottomOffset}px + env(safe-area-inset-bottom))`,
  zIndex: 180,
  pointerEvents: 'none',
  boxSizing: 'border-box'
}

export const apkSnackbarSurfaceStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  borderRadius: APK_CORE_UI.snackbarRadius,
  padding: `${APK_CORE_UI.snackbarPaddingY}px ${APK_CORE_UI.snackbarPaddingX}px`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'center',
  color: APK_CORE_UI.snackbarTextColor,
  background: APK_CORE_UI.snackbarBg,
  boxShadow: APK_CORE_UI.snackbarShadow,
  pointerEvents: 'auto',
  boxSizing: 'border-box',
  overflow: 'hidden'
}

export const apkSnackbarTextStyle: React.CSSProperties = {
  margin: 0,
  minWidth: 0,
  color: APK_CORE_UI.snackbarTextColor,
  fontSize: APK_CORE_UI.snackbarTextSize,
  lineHeight: APK_CORE_UI.snackbarTextLineHeight,
  fontWeight: NDJC_TEXT.weights.medium,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical'
}

export const apkSyncErrorBannerOuterStyle: React.CSSProperties = {
  width: '100%',
  padding: `${APK_CORE_UI.syncBannerOuterPaddingY}px ${APK_CORE_UI.syncBannerOuterPaddingX}px`
}

export const apkSyncErrorBannerSurfaceStyle: React.CSSProperties = {
  width: '100%',
  borderRadius: APK_CORE_UI.syncBannerRadius,
  padding: `${APK_CORE_UI.syncBannerInnerPaddingY}px ${APK_CORE_UI.syncBannerInnerPaddingX}px`,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  color: APK_CORE_UI.syncBannerTextColor,
  background: APK_CORE_UI.syncBannerBg,
  boxShadow: APK_CORE_UI.syncBannerElevation
}

export const apkSyncErrorBannerTextStyle: React.CSSProperties = {
  margin: 0,
  flex: '1 1 auto',
  minWidth: 0,
  color: APK_CORE_UI.syncBannerTextColor,
  fontSize: APK_CORE_UI.syncBannerTextSize,
  lineHeight: APK_CORE_UI.syncBannerTextLineHeight,
  fontWeight: NDJC_TEXT.weights.regular,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical'
}

export const apkSyncErrorBannerButtonStyle: React.CSSProperties = {
  minHeight: 36,
  border: 0,
  borderRadius: 999,
  padding: '0 8px',
  display: 'inline-grid',
  placeItems: 'center',
  color: APK_CORE_UI.syncBannerActionColor,
  background: 'transparent',
  boxShadow: 'none',
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.medium,
  whiteSpace: 'nowrap'
}

export function EmptyState({
  title,
  message,
  action
}: {
  title: string
  message: string
  action?: React.ReactNode
}) {
  return (
    <NdjcInlineEmptyState title={title} message={message} action={action} />
  )
}

export function NoMoreFooter({ text }: { text: string }) {
  return <NdjcNoMoreListFooter text={text} />
}

export type NdjcDialogActions = {
  confirmText?: string
  cancelText?: string
  onConfirm?: () => void
  onCancel?: () => void
  onDismissRequest?: () => void
  confirmEnabled?: boolean
  confirmLoading?: boolean
  destructiveConfirm?: boolean
}

export function NdjcInlineEmptyState({
  title,
  message,
  action,
  verticalPadding = APK_CORE_UI.emptyVerticalPadding,
  fillParentMaxSize = false
}: {
  title: string
  message: string
  action?: React.ReactNode
  verticalPadding?: number
  fillParentMaxSize?: boolean
}) {
  return (
    <section
      className="ndjc-inline-empty-state"
      style={{
        ...apkInlineEmptyStateRootStyle,
        minHeight: fillParentMaxSize ? 0 : undefined,
        height: fillParentMaxSize ? '100%' : undefined,
        flex: fillParentMaxSize ? '1 1 auto' : undefined,
        alignSelf: fillParentMaxSize ? 'stretch' : undefined,
        padding: `${verticalPadding}px 0`,
        boxSizing: 'border-box'
      }}
    >
      <div style={apkInlineEmptyStateColumnStyle}>
        <p style={apkInlineEmptyStateTitleStyle}>
          {title}
        </p>

        <p style={apkInlineEmptyStateMessageStyle}>
          {message}
        </p>

        {action ? (
          <div
            style={{
              marginTop: 8,
              display: 'grid',
              placeItems: 'center'
            }}
          >
            {action}
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function NdjcPaginationFooter({
  pagination,
  idleText = 'Load more',
  loadingText = 'Loading more...',
  endText = 'No more items',
  onLoadMore,
  style
}: {
  pagination: ShowcasePaginationUiState
  idleText?: string
  loadingText?: string
  endText?: string
  onLoadMore?: () => Promise<void> | void
  style?: React.CSSProperties
}) {
  const footerStyle: React.CSSProperties = {
    ...apkNoMoreListFooterStyle,
    ...style
  }

  if (pagination.isLoadingMore) {
    return (
      <footer className="ndjc-pagination-footer" role="status" style={{
        ...footerStyle, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
      }}>
        <NdjcSpinner size={16} />
        {loadingText}
      </footer>
    )
  }

  if (pagination.hasMore && idleText.trim()) {
    return (
      <footer className="ndjc-pagination-footer" style={footerStyle}>
        <button
          type="button"
          onClick={() => {
            if (onLoadMore) {
              void Promise.resolve(onLoadMore())
            }
          }}
          style={{
            margin: 0,
            padding: '8px 14px',
            border: 'none',
            borderRadius: 999,
            background: 'transparent',
            color: APK_CORE_UI.noMoreTextColor,
            font: 'inherit',
            cursor: onLoadMore ? 'pointer' : 'default',
            ...NDJC_TEXT_STYLES.button
          }}
        >
          {idleText}
        </button>
      </footer>
    )
  }

  if (!pagination.hasMore && endText.trim()) {
    return (
      <footer className="ndjc-pagination-footer" style={footerStyle}>
        — {endText} —
      </footer>
    )
  }

  return null
}

export function NdjcNoMoreListFooter({
  text = 'No more items'
}: {
  text?: string
}) {
  return (
    <NdjcPaginationFooter
      pagination={{
        hasMore: false,
        isLoadingMore: false
      }}
      endText={text}
    />
  )
}

export function ndjcShouldLoadMoreFromScroll(
  element: HTMLElement,
  thresholdPx = 120
): boolean {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= thresholdPx
}

export function ndjcShouldLoadOlderFromScroll(
  element: HTMLElement,
  thresholdPx = 80
): boolean {
  return element.scrollTop <= thresholdPx
}

export function ndjcHandleLoadMoreScroll(
  event: React.UIEvent<HTMLElement>,
  pagination: ShowcasePaginationUiState,
  onLoadMore: () => Promise<void> | void,
  thresholdPx = 120
): void {
  if (pagination.isLoadingMore || !pagination.hasMore) return

  const element = event.currentTarget

  if (!ndjcShouldLoadMoreFromScroll(element, thresholdPx)) return

  void Promise.resolve(onLoadMore())
}

export function ndjcHandleLoadOlderScroll(
  event: React.UIEvent<HTMLElement>,
  pagination: ShowcasePaginationUiState,
  onLoadOlder: () => Promise<void> | void,
  thresholdPx = 80
): void {
  if (pagination.isLoadingMore || !pagination.hasMore) return

  const element = event.currentTarget

  if (!ndjcShouldLoadOlderFromScroll(element, thresholdPx)) return

  void Promise.resolve(onLoadOlder())
}

export function NdjcSnackbarHost({
  message,
  onDismiss,
  durationMs = 3000
}: {
  message?: string | null
  onDismiss?: () => void
  durationMs?: number
}) {
  const normalizedMessage = String(message || '').trim()
  const [visible, setVisible] = React.useState(false)
  const onDismissRef = React.useRef(onDismiss)

  React.useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  React.useEffect(() => {
    if (!normalizedMessage) {
      setVisible(false)
      return
    }

    setVisible(true)

    const timer = window.setTimeout(() => {
      setVisible(false)
      onDismissRef.current?.()
    }, durationMs)

    return () => {
      window.clearTimeout(timer)
    }
  }, [normalizedMessage, durationMs])

  if (!normalizedMessage || !visible) return null

  return (
    <section className="ndjc-snackbar-host" style={apkSnackbarHostStyle} role="status">
      <div style={apkSnackbarSurfaceStyle}>
        <p style={apkSnackbarTextStyle}>
          {normalizedMessage}
        </p>
      </div>
    </section>
  )
}

export function NdjcSyncErrorBanner({
  message,
  onRetry,
  onDismiss
}: {
  message?: string | null
  onRetry?: () => void
  onDismiss?: () => void
}) {
  if (!message) return null

  return (
    <section className="ndjc-sync-error-banner" style={apkSyncErrorBannerOuterStyle}>
      <div style={apkSyncErrorBannerSurfaceStyle}>
        <p style={apkSyncErrorBannerTextStyle}>
          {message}
        </p>

        {onRetry ? (
          <button
            type="button"
            style={{ ...(apkSyncErrorBannerButtonStyle), ...NDJC_TEXT_STYLES.button }}
            onClick={onRetry}
          >
            Retry
          </button>
        ) : null}

        {onDismiss ? (
          <button
            type="button"
            style={{ ...(apkSyncErrorBannerButtonStyle), ...NDJC_TEXT_STYLES.button }}
            onClick={onDismiss}
          >
            Close
          </button>
        ) : null}
      </div>
    </section>
  )
}

export function normalizeStoreUnavailableLinkHref(value: string): string {
  const text = value.trim()

  if (!text) return '#'
  if (text.startsWith('https://') || text.startsWith('http://')) return text

  return `https://${text}`
}

export function renderStoreUnavailableMessageLine(line: string): React.ReactNode {
  const urlPattern = /(https?:\/\/[^\s]+|www\.[^\s]+)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = urlPattern.exec(line)) !== null) {
    const matchedText = match[0]
    const start = match.index
    const end = start + matchedText.length

    if (start > lastIndex) {
      parts.push(line.slice(lastIndex, start))
    }

    parts.push(
      <a
        key={`${matchedText}_${start}`}
        href={normalizeStoreUnavailableLinkHref(matchedText)}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: NDJC_UI_COLORS.titleText,
          fontWeight: NDJC_TEXT.weights.heavy,
          textDecoration: 'underline',
          textUnderlineOffset: 3
        }}
      >
        {matchedText}
      </a>
    )

    lastIndex = end
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex))
  }

  return parts.length > 0 ? parts : line
}

export function NdjcStoreUnavailableOverlay({
  state,
  children
}: {
  state: ShowcaseStoreUnavailableUiState
  children: React.ReactNode
}) {
  if (!state.visible) return <>{children}</>

  const messageLines = state.message
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)

  return (
    <section
      style={{
        position: 'relative',
        minHeight: '100dvh',
        width: '100%',
        overflow: 'hidden',
        background: APK_CORE_UI.softSurface
      }}
      aria-label={state.title}
    >
      <style>
        {`
          .ndjc-notification-opt-in-floating-button {
            display: none !important;
          }
        `}
      </style>

      <div
        aria-hidden="true"
        style={{
          minHeight: '100dvh',
          width: '100%',
          filter: 'blur(8px)',
          transform: 'scale(1.015)',
          transformOrigin: 'center',
          opacity: 0.56,
          pointerEvents: 'none',
          userSelect: 'none'
        }}
      >
        {children}
      </div>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ndjc-store-unavailable-title"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 2147483647,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: 'rgba(15, 23, 42, 0.34)',
          boxSizing: 'border-box',
          pointerEvents: 'auto'
        }}
      >
        <section
          style={{
            width: '100%',
            maxWidth: 360,
            minWidth: 0,
            borderRadius: 28,
            padding: '24px 22px 22px',
            background: NDJC_UI_COLORS.modalBackground,
            border: '1px solid rgba(17, 24, 39, 0.08)',
            boxShadow: '0 28px 80px rgba(15, 23, 42, 0.28)',
            boxSizing: 'border-box',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)'
          }}
        >
          <h1
            id="ndjc-store-unavailable-title"
            style={{
              margin: 0,
              color: NDJC_UI_COLORS.titleText,
              ...NDJC_TEXT_STYLES.pageTitle
            }}
          >
            {state.title}
          </h1>

          <section
            style={{
              marginTop: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            {messageLines.map((line, index) => (
              <p
                key={`${line}_${index}`}
                style={{
                  margin: 0,
                  color: 'rgba(17, 24, 39, 0.82)',
                  fontSize: NDJC_TEXT.sizes.body,
                  lineHeight: NDJC_TEXT.lineHeights.body,
                  fontWeight: NDJC_TEXT.weights.medium
                }}
              >
                {renderStoreUnavailableMessageLine(line)}
              </p>
            ))}
          </section>
        </section>
      </div>
    </section>
  )
}

export function NdjcOfflineStatusBanner({
  message
}: {
  message?: string | null
}) {
  const normalizedMessage = String(message || '').trim()

  if (!normalizedMessage) return null

  return (
    <section
      className="ndjc-offline-status-banner"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: '50%',
        top: 'calc(2px + env(safe-area-inset-top))',
        zIndex: 1000001,
        width: 'calc(100% - 24px)',
        maxWidth: 456,
        minWidth: 0,
        height: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        boxSizing: 'border-box',
        transform: 'translateX(-50%)'
      }}
    >
      <div
        style={{
          width: 'fit-content',
          maxWidth: '100%',
          height: 34,
          minHeight: 34,
          borderRadius: 999,
          padding: '0 13px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          background: 'rgba(17, 24, 39, 0.88)',
          color: '#ffffff',
          boxShadow: '0 12px 28px rgba(15, 23, 42, 0.22)',
          boxSizing: 'border-box',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)'
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 20,
            height: 34,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fbbf24',
            flexShrink: 0,
            lineHeight: NDJC_TEXT.lineHeights.label
          }}
        >
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            focusable="false"
            style={{
              display: 'block'
            }}
          >
            <path
              d="M3.75 8.7A14.5 14.5 0 0 1 12 6.1c2.05 0 4 .43 5.75 1.2"
              stroke="currentColor"
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M7.1 12.05A8.7 8.7 0 0 1 12 10.55c1.1 0 2.15.2 3.1.58"
              stroke="currentColor"
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.25 15.35A3.85 3.85 0 0 1 12 14.95c.38 0 .75.05 1.1.16"
              stroke="currentColor"
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 19.2h.01"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M4.8 4.8l14.4 14.4"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        <p
          style={{
            margin: 0,
            minWidth: 0,
            height: 34,
            color: '#ffffff',
            fontSize: NDJC_TEXT.sizes.small,
            lineHeight: NDJC_TEXT.lineHeights.small,
            fontWeight: NDJC_TEXT.weights.heavy,
            textAlign: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {normalizedMessage}
        </p>
      </div>
    </section>
  )
}

export function NdjcBaseDialog({
  title,
  message,
  children,
  textContent,
  confirmText = 'OK',
  cancelText = 'Cancel',
  dismissText,
  onConfirm,
  onConfirmClick,
  onCancel,
  onDismissClick,
  onDismissRequest,
  confirmEnabled = true,
  confirmLoading = false,
  destructiveConfirm = false
}: {
  title: string
  message?: string | null
  children?: React.ReactNode
  textContent?: React.ReactNode
  dismissText?: string | null
  onConfirmClick?: () => void
  onDismissClick?: () => void
} & NdjcDialogActions) {
  const resolvedConfirmText = confirmText
  const resolvedDismissText = dismissText ?? cancelText
  const handleDismissRequest = onDismissRequest || onDismissClick || onCancel
  const handleDismissClick = onDismissClick || onCancel
  const handleConfirmClick = onConfirmClick || onConfirm
  const confirmBlocked = !confirmEnabled || confirmLoading

  return (
    <section
      className="ndjc-dialog-backdrop"
      style={apkDialogBackdropStyle}
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          if (confirmLoading) return
          handleDismissRequest?.()
        }
      }}
    >
      <section
        className="ndjc-base-dialog"
        style={apkDialogSurfaceStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ndjc-base-dialog-title"
        onMouseDown={event => event.stopPropagation()}
      >
        <h2 id="ndjc-base-dialog-title" style={{ ...(apkDialogTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.titleText }}>
          {title}
        </h2>

        {textContent ? (
          <div className="ndjc-base-dialog-content" style={apkDialogContentStyle}>
            {textContent}
          </div>
        ) : children ? (
          <div className="ndjc-base-dialog-content" style={apkDialogContentStyle}>
            {children}
          </div>
        ) : message?.trim() ? (
          <p style={apkDialogMessageStyle}>
            {message}
          </p>
        ) : null}

        <footer style={apkDialogActionsStyle}>
          {resolvedDismissText && handleDismissClick ? (
            <button
              type="button"
              style={{ ...(apkDialogTextButtonStyle({
                disabled: confirmLoading
              })),
  ...NDJC_TEXT_STYLES.button
}}
              disabled={confirmLoading}
              onClick={() => {
                if (confirmLoading) return
                handleDismissClick()
              }}
            >
              {resolvedDismissText}
            </button>
          ) : null}

          {handleConfirmClick ? (
            <button
              type="button"
              style={{ ...(apkDialogTextButtonStyle({
                primary: !destructiveConfirm,
                destructive: destructiveConfirm,
                disabled: confirmBlocked
              })),
  ...NDJC_TEXT_STYLES.button
}}
              disabled={confirmBlocked}
              onClick={handleConfirmClick}
              aria-busy={confirmLoading || undefined}
            >
              {confirmLoading ? (
                <NdjcSpinner
                  className="ndjc-dialog-action-spinner"
                  size={16}
                  stroke={2}
                  tone={destructiveConfirm ? 'danger' : 'primary'}
                />
              ) : (
                resolvedConfirmText
              )}
            </button>
          ) : null}
        </footer>
      </section>
    </section>
  )
}

export function DeleteConfirmDialog({
  title = 'Confirm deletion',
  message = 'This action cannot be undone.',
  confirmText = 'Delete',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
  onDismissRequest,
  confirmEnabled = true
}: {
  title?: string
  message?: string
} & NdjcDialogActions) {
  const handleDismiss = onDismissRequest || onCancel

  return (
    <section
      className="ndjc-dialog-backdrop ndjc-delete-confirm-dialog-backdrop"
      style={apkDialogBackdropStyle}
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          handleDismiss?.()
        }
      }}
    >
      <section
        className="ndjc-base-dialog ndjc-delete-confirm-dialog"
        style={apkDialogSurfaceStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ndjc-delete-dialog-title"
        onMouseDown={event => event.stopPropagation()}
      >
        <h2 id="ndjc-delete-dialog-title" style={{ ...apkDialogTitleStyle,  ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.titleText }}>
          {title}
        </h2>

        <p style={apkDialogMessageStyle}>
          {message}
        </p>

        <footer style={apkDialogActionsStyle}>
          <button
            type="button"
            style={{ ...(apkDialogTextButtonStyle({ destructive: true, disabled: !confirmEnabled })), ...NDJC_TEXT_STYLES.button }}
            disabled={!confirmEnabled}
            onClick={onConfirm}
          >
            {confirmText}
          </button>

          <button
            type="button"
            style={{ ...(apkDialogTextButtonStyle()), ...NDJC_TEXT_STYLES.button }}
            onClick={onCancel || onDismissRequest}
          >
            {cancelText}
          </button>
        </footer>
      </section>
    </section>
  )
}

export function DeleteConfirmDialogPreview() {
  return (
    <DeleteConfirmDialog
      title="Confirm deletion"
      message="This action cannot be undone."
      onConfirm={() => {}}
      onCancel={() => {}}
    />
  )
}

export function SheetHeader({
  title,
  clearText = 'Clear',
  showAction = true,
  showDivider = true,
  headerPaddingX = APK_FILTER_UI.sheetHeaderPaddingX,
  onClear
}: {
  title: string
  clearText?: string
  showAction?: boolean
  showDivider?: boolean
  headerPaddingX?: number
  onClear?: () => void
}) {
  return (
    <header className="ndjc-sheet-header" style={apkSheetHeaderRootStyle}>
      <div
        className="ndjc-sheet-header-row"
        style={{
          ...apkSheetHeaderRowStyle,
          padding: `${APK_FILTER_UI.sheetHeaderPaddingTop}px ${headerPaddingX}px ${APK_FILTER_UI.sheetHeaderPaddingBottom}px`
        }}
      >
        <h2 id="ndjc-filter-bottom-sheet-title" style={{ ...(apkSheetHeaderTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.titleText }}>
          {title}
        </h2>

        {showAction && onClear ? (
          <NdjcControlPillButton
            tone="text"
            onClick={onClear}
          >
            {clearText}
          </NdjcControlPillButton>
        ) : null}
      </div>

      {showDivider ? (
        <div className="ndjc-sheet-header-divider" style={apkSheetDividerStyle} aria-hidden="true" />
      ) : null}
    </header>
  )
}

export function NdjcFilterBottomSheet({
  open,
  title = 'Filter',
  clearText = 'Clear',
  applyText = 'Apply',
  children,
  onClose,
  onApply,
  onClear,
  priceMinDraft = '',
  onPriceMinDraftChange,
  priceMaxDraft = '',
  onPriceMaxDraftChange,
  showPriceFields = false,
  showHeaderAction = true,
  showHeaderDivider = true,
  headerPaddingX,
  showApplyButton = true,
  applyLoading = false
}: {
  open: boolean
  title?: string
  clearText?: string
  applyText?: string
  children: React.ReactNode
  onClose: () => void
  onApply?: () => void
  onClear?: () => void
  priceMinDraft?: string
  onPriceMinDraftChange?: (value: string) => void
  priceMaxDraft?: string
  onPriceMaxDraftChange?: (value: string) => void
  showPriceFields?: boolean
  showHeaderAction?: boolean
  showHeaderDivider?: boolean
  headerPaddingX?: number
  showApplyButton?: boolean
  applyLoading?: boolean
}) {
  const sheetRef = React.useRef<HTMLElement | null>(null)
  const dragStartYRef = React.useRef<number | null>(null)
  const dragDeltaYRef = React.useRef(0)
  const closeTimerRef = React.useRef<number | null>(null)
  const openFrameRef = React.useRef<number | null>(null)
  const onCloseRef = React.useRef(onClose)
  const [dragOffsetY, setDragOffsetY] = React.useState(0)
  const [sheetVisible, setSheetVisible] = React.useState(false)

  React.useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  React.useEffect(() => {
    if (!open) {
      dragStartYRef.current = null
      dragDeltaYRef.current = 0
      setDragOffsetY(0)
      setSheetVisible(false)
      return
    }

    const previousBodyOverflow = document.body.style.overflow
    const previousHtmlOverflow = document.documentElement.style.overflow

    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    setSheetVisible(false)

    openFrameRef.current = window.requestAnimationFrame(() => {
      openFrameRef.current = null
      setSheetVisible(true)
    })

    function handleWindowKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault()
        requestClose()
      }
    }

    window.addEventListener('keydown', handleWindowKeyDown)

    return () => {
      window.removeEventListener('keydown', handleWindowKeyDown)
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousHtmlOverflow

      if (openFrameRef.current != null) {
        window.cancelAnimationFrame(openFrameRef.current)
        openFrameRef.current = null
      }

      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
    }
  }, [open])

  if (!open) return null

  function requestClose(): void {
    if (closeTimerRef.current != null) return

    dragStartYRef.current = null
    dragDeltaYRef.current = 0
    setDragOffsetY(0)
    setSheetVisible(false)

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      onCloseRef.current()
    }, 220)
  }

  function handleBackdropPointerDown(event: React.PointerEvent<HTMLElement>): void {
    if (event.target === event.currentTarget) {
      requestClose()
    }
  }

  function handleSheetPointerDown(event: React.PointerEvent<HTMLElement>): void {
    event.stopPropagation()
  }

  function handleDragHandlePointerDown(event: React.PointerEvent<HTMLElement>): void {
    dragStartYRef.current = event.clientY
    dragDeltaYRef.current = 0
    setDragOffsetY(0)
    event.currentTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
    event.stopPropagation()
  }

  function handleDragHandlePointerMove(event: React.PointerEvent<HTMLElement>): void {
    if (dragStartYRef.current == null) return

    const deltaY = Math.max(0, event.clientY - dragStartYRef.current)
    dragDeltaYRef.current = deltaY
    setDragOffsetY(deltaY)
    event.preventDefault()
    event.stopPropagation()
  }

  function finishDrag(): void {
    if (dragStartYRef.current == null) return

    const shouldDismiss = dragDeltaYRef.current >= APK_FILTER_UI.sheetDragDismissThreshold
    dragStartYRef.current = null
    dragDeltaYRef.current = 0

    if (shouldDismiss) {
      requestClose()
      return
    }

    setDragOffsetY(0)
  }

  function handleDragHandlePointerUp(event: React.PointerEvent<HTMLElement>): void {
    event.preventDefault()
    event.stopPropagation()
    finishDrag()
  }

  function handleDragHandlePointerCancel(event: React.PointerEvent<HTMLElement>): void {
    event.preventDefault()
    event.stopPropagation()
    finishDrag()
  }

  function handleClearClick(): void {
    onClear?.()
  }

  function handleApplyClick(): void {
    onApply?.()
  }

  return (
    <section
      className="ndjc-sheet-backdrop"
      style={{
        ...apkSheetBackdropStyle,
        opacity: sheetVisible ? 1 : 0,
        transition: 'opacity 180ms ease',
        pointerEvents: sheetVisible ? 'auto' : 'none'
      }}
      onPointerDown={handleBackdropPointerDown}
    >
      <section
        ref={sheetRef}
        className="ndjc-filter-bottom-sheet"
        style={{
          ...apkSheetSurfaceStyle,
          transform: sheetVisible
            ? `translateY(${dragOffsetY}px)`
            : 'translateY(calc(100% + 24px))',
          transition: dragStartYRef.current == null
            ? 'transform 220ms cubic-bezier(0.2, 0, 0, 1)'
            : 'none',
          willChange: 'transform'
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ndjc-filter-bottom-sheet-title"
        onPointerDown={handleSheetPointerDown}
      >
        <div
          className="ndjc-filter-bottom-sheet-drag-handle-wrap"
          style={apkSheetDragHandleWrapStyle}
          onPointerDown={handleDragHandlePointerDown}
          onPointerMove={handleDragHandlePointerMove}
          onPointerUp={handleDragHandlePointerUp}
          onPointerCancel={handleDragHandlePointerCancel}
          aria-hidden="true"
        >
          <div className="ndjc-filter-bottom-sheet-drag-handle" style={apkSheetDragHandleStyle} />
        </div>

        <SheetHeader
          title={title}
          clearText={clearText}
          showAction={showHeaderAction && Boolean(onClear)}
          showDivider={showHeaderDivider}
          headerPaddingX={headerPaddingX}
          onClear={handleClearClick}
        />

        <div className="ndjc-filter-bottom-sheet-content" style={apkSheetContentStyle}>
          {showPriceFields ? (
            <section
              className="ndjc-filter-bottom-sheet-price-row"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToHelper,
                alignItems: 'start',
                boxSizing: 'border-box'
              }}
            >
              <NdjcTextField
                label="Min price"
                value={priceMinDraft}
                onChange={onPriceMinDraftChange || (() => {})}
                placeholder="0"
                type="number"
                inputMode="decimal"
                singleLine
                fieldHeightOverride={36}
              />

              <NdjcTextField
                label="Max price"
                value={priceMaxDraft}
                onChange={onPriceMaxDraftChange || (() => {})}
                placeholder="999"
                type="number"
                inputMode="decimal"
                singleLine
                fieldHeightOverride={36}
              />
            </section>
          ) : null}

          {children}

          {showApplyButton && onApply ? (
            <>
              <div style={{ height: 4 }} aria-hidden="true" />

              <NdjcControlPillButton
                disabled={applyLoading}
                active
                tone="adminAction"
                fullWidth
                onClick={() => {
                  if (applyLoading) return
                  handleApplyClick()
                }}
              >
                {applyLoading ? 'Applying...' : applyText}
              </NdjcControlPillButton>
            </>
          ) : null}
        </div>
      </section>
    </section>
  )
}
