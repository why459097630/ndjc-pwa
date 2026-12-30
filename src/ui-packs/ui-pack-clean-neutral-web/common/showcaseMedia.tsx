'use client'

import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import { NDJC_UI_COLORS } from './showcaseColorConfig'
import React from 'react'
import {
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'
import { apkVisuallyHiddenStyle } from './showcaseControls'

export const APK_MEDIA_UI = {
  imageRadius: 16,
  imageEditRadius: NDJC_GLOBAL_UI_TOKENS.components.input.radius,
  imageEditSize: 96,
  imageGridColumns: 3,
  imageGridGap: 10,
  imageRemoveSize: 22,
  imageRemovePadding: 6,
  imageRemoveIconSize: 14,
  uploadIconSize: 34,
  uploadBg: NDJC_UI_COLORS.inputBackground,
  uploadPressedBg: NDJC_GLOBAL_UI_TOKENS.optionChip.tagBackground,
  uploadBorder: NDJC_UI_COLORS.border,
  uploadPressedBorder: NDJC_UI_COLORS.accent,
  uploadIconColor: NDJC_UI_COLORS.accent,
  imageTileBg: '#E5E8F4',
  imagePlaceholderBg: '#E5E8F4',
  imageShimmerLight: '#F3F5FF',
  imageShimmerDark: '#E0E4F2',
  imageFailureBg: '#E8EAF0',
  imageShimmerStart: -300,
  imageShimmerEnd: 900,
  imageShimmerBrushSize: 300,
  imageShimmerBackgroundSize: '220% 220%',
  removeBg: '#e53935',
  dangerBg: '#e53935',
  white: '#ffffff',
  black: '#000000',
  fullscreenBg: '#000000',
  fullscreenZ: 1000003,
  fullscreenCloseSize: 34,
  fullscreenClosePadding: 14,
  fullscreenCloseBg: 'rgba(0, 0, 0, 0.55)',
  fullscreenCloseIconSize: 24,
  fullscreenTopActionGap: 10,
  fullscreenDownloadPaddingX: 4,
  fullscreenDownloadPaddingY: 2,
  fullscreenDownloadRadius: 8,
  fullscreenDownloadTextSize: NDJC_TEXT.sizes.small,
  fullscreenDownloadTextWeight: NDJC_TEXT.weights.medium,
  fullscreenDownloadLineHeight: NDJC_TEXT.lineHeights.label,
  fullscreenLongPressDelayMs: 520,
  fullscreenSingleClickDelayMs: 280,
  fullscreenClickSuppressMs: 360,
  fullscreenImageMaxWidth: '100%',
  fullscreenImageMaxHeight: '100%',
  fullscreenPagerButtonSize: 44,
  fullscreenSaveBottom: 20,
  fullscreenPageIndicatorEnd: 14,
  fullscreenPageIndicatorBottom: 18,
  fullscreenPageIndicatorRadius: 10,
  fullscreenPageIndicatorPaddingX: 10,
  fullscreenPageIndicatorPaddingY: 6,
  fullscreenPageIndicatorBg: 'rgba(0, 0, 0, 0.35)',
  fullscreenPageIndicatorTextColor: 'rgba(255, 255, 255, 0.85)',
  fullscreenPageIndicatorFontSize: NDJC_TEXT.sizes.small,
  fullscreenPageIndicatorFontWeight: NDJC_TEXT.weights.medium,
  fullscreenPageIndicatorLineHeight: NDJC_TEXT.lineHeights.small,
  pressedScale: 0.965,
  shadow2: '0 2px 6px rgba(0, 0, 0, 0.10)',
  dragOverlayShadow: '0 14px 28px rgba(0, 0, 0, 0.26)',
  dragOverlayScale: 1.04,
  dragLongPressMs: 360,
  dragPreviewTransitionMs: 140,
  imageFailureTimeoutMs: 8000,
  imageFailureIconSize: 28,
  imageFailureTextSize: NDJC_TEXT.sizes.small,
  imageFailureTextWeight: NDJC_TEXT.weights.medium,
  imageFailureTextColor: '#64748B',
  imageFailureIconColor: '#64748B',
  imageFailureGap: 6,
  imageFailurePadding: 10,
  shimmerDurationMs: 1100,
  imageFadeMs: 180,
  zoomMax: 4,
  zoomDoubleTap: 2,
  fullscreenTapSlopPx: 16,
  fullscreenSwipeThreshold: 56,
  fullscreenSwipeVerticalTolerance: 48
} as const

export const apkImageRootStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  height: '100%',
  minHeight: 0,
  display: 'block',
  overflow: 'hidden',
  background: APK_MEDIA_UI.imagePlaceholderBg,
  boxSizing: 'border-box',
  flexShrink: 0
}

export const apkImageFillStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  height: '100%',
  minHeight: 0,
  display: 'block',
  objectFit: 'cover',
  background: APK_MEDIA_UI.imagePlaceholderBg,
  transition: `opacity ${APK_MEDIA_UI.imageFadeMs}ms ease`,
  boxSizing: 'border-box'
}

export const apkImagePlaceholderStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  display: 'block',
  overflow: 'hidden',
  background: APK_MEDIA_UI.imagePlaceholderBg
}

export const apkImageFailurePlaceholderStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: APK_MEDIA_UI.imageFailureGap,
  padding: APK_MEDIA_UI.imageFailurePadding,
  boxSizing: 'border-box',
  overflow: 'hidden',
  background: APK_MEDIA_UI.imageFailureBg,
  color: APK_MEDIA_UI.imageFailureTextColor,
  textAlign: 'center'
}

export const apkImageFailureIconStyle: React.CSSProperties = {
  width: APK_MEDIA_UI.imageFailureIconSize,
  height: APK_MEDIA_UI.imageFailureIconSize,
  display: 'block',
  color: APK_MEDIA_UI.imageFailureIconColor,
  flex: '0 0 auto'
}

export const apkImageFailureTextStyle: React.CSSProperties = {
  display: 'block',
  maxWidth: '100%',
  color: APK_MEDIA_UI.imageFailureTextColor,
  fontSize: APK_MEDIA_UI.imageFailureTextSize,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: APK_MEDIA_UI.imageFailureTextWeight,
  textAlign: 'center',
  wordBreak: 'break-word'
}

export const apkImageShimmerLayerStyle: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  height: '100%',
  minHeight: 0,
  display: 'block',
  backgroundImage: `linear-gradient(135deg, ${APK_MEDIA_UI.imageShimmerDark} 0%, ${APK_MEDIA_UI.imageShimmerLight} 50%, ${APK_MEDIA_UI.imageShimmerDark} 100%)`,
  backgroundSize: APK_MEDIA_UI.imageShimmerBackgroundSize,
  backgroundRepeat: 'no-repeat',
  animation: `ndjc-image-shimmer-translate ${APK_MEDIA_UI.shimmerDurationMs}ms cubic-bezier(0, 0, 0.2, 1) infinite`,
  boxSizing: 'border-box'
}

export const apkImageShimmerKeyframes = `
@keyframes ndjc-image-shimmer-translate {
  0% {
    background-position: 120% 120%;
  }

  100% {
    background-position: -120% -120%;
  }
}
`

export const apkEditableImageTileStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  aspectRatio: '1 / 1',
  border: 0,
  borderRadius: APK_MEDIA_UI.imageEditRadius,
  padding: 0,
  overflow: 'hidden',
  background: APK_MEDIA_UI.imageTileBg,
  boxShadow: APK_MEDIA_UI.shadow2
}

export const apkUploadTileStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  aspectRatio: '1 / 1',
  border: `1px dashed ${APK_MEDIA_UI.uploadBorder}`,
  borderRadius: APK_MEDIA_UI.imageEditRadius,
  padding: 12,
  overflow: 'hidden',
  background: APK_MEDIA_UI.uploadBg,
  boxShadow: 'none',
  display: 'grid',
  placeItems: 'center',
  color: APK_MEDIA_UI.uploadIconColor,
  cursor: 'pointer',
  boxSizing: 'border-box',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation',
  transition: `transform ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, border-color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, box-shadow ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`
}

export const apkRemoveCornerButtonStyle: React.CSSProperties = {
  position: 'absolute',
  top: APK_MEDIA_UI.imageRemovePadding,
  right: APK_MEDIA_UI.imageRemovePadding,
  width: APK_MEDIA_UI.imageRemoveSize,
  height: APK_MEDIA_UI.imageRemoveSize,
  border: 0,
  borderRadius: 999,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  color: APK_MEDIA_UI.white,
  background: APK_MEDIA_UI.dangerBg,
  boxShadow: APK_MEDIA_UI.shadow2,
  fontSize: APK_MEDIA_UI.imageRemoveIconSize,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.heavy,
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation'
}

export const apkEditableGridStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  display: 'grid',
  gridTemplateColumns: `repeat(${APK_MEDIA_UI.imageGridColumns}, minmax(0, 1fr))`,
  gap: APK_MEDIA_UI.imageGridGap
}

export const apkFullscreenBackdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: APK_MEDIA_UI.fullscreenZ,
  display: 'grid',
  placeItems: 'center',
  background: APK_MEDIA_UI.fullscreenBg
}

export const apkFullscreenTopActionsStyle: React.CSSProperties = {
  position: 'absolute',
  top: `calc(${APK_MEDIA_UI.fullscreenClosePadding}px + env(safe-area-inset-top))`,
  right: `calc(${APK_MEDIA_UI.fullscreenClosePadding}px + env(safe-area-inset-right))`,
  zIndex: 3,
  display: 'flex',
  alignItems: 'center',
  gap: APK_MEDIA_UI.fullscreenTopActionGap
}

export const apkFullscreenDownloadButtonStyle: React.CSSProperties = {
  minWidth: 0,
  minHeight: 0,
  border: 0,
  borderRadius: APK_MEDIA_UI.fullscreenDownloadRadius,
  padding: `${APK_MEDIA_UI.fullscreenDownloadPaddingY}px ${APK_MEDIA_UI.fullscreenDownloadPaddingX}px`,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: APK_MEDIA_UI.white,
  background: 'transparent',
  boxShadow: 'none',
  fontSize: APK_MEDIA_UI.fullscreenDownloadTextSize,
  lineHeight: APK_MEDIA_UI.fullscreenDownloadLineHeight,
  fontWeight: APK_MEDIA_UI.fullscreenDownloadTextWeight,
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation'
}

export const apkFullscreenCloseButtonStyle: React.CSSProperties = {
  width: APK_MEDIA_UI.fullscreenCloseSize,
  height: APK_MEDIA_UI.fullscreenCloseSize,
  minWidth: APK_MEDIA_UI.fullscreenCloseSize,
  minHeight: APK_MEDIA_UI.fullscreenCloseSize,
  border: 0,
  borderRadius: 999,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  color: APK_MEDIA_UI.white,
  background: APK_MEDIA_UI.fullscreenCloseBg,
  boxShadow: 'none',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation'
}
export const apkFullscreenCloseIconStyle: React.CSSProperties = {
  width: APK_MEDIA_UI.fullscreenCloseIconSize,
  height: APK_MEDIA_UI.fullscreenCloseIconSize,
  display: 'block',
  color: APK_MEDIA_UI.white,
  pointerEvents: 'none'
}

export const apkFullscreenImageStyle: React.CSSProperties = {
  width: APK_MEDIA_UI.fullscreenImageMaxWidth,
  height: APK_MEDIA_UI.fullscreenImageMaxHeight,
  objectFit: 'contain',
  userSelect: 'none',
  touchAction: 'none'
}

export const apkFullscreenPagerButtonStyle: React.CSSProperties = {
  width: APK_MEDIA_UI.fullscreenPagerButtonSize,
  height: APK_MEDIA_UI.fullscreenPagerButtonSize,
  border: 0,
  borderRadius: 999,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  color: APK_MEDIA_UI.white,
  background: 'rgba(0, 0, 0, 0.32)',
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.medium
}

export const apkFullscreenPageIndicatorStyle: React.CSSProperties = {
  position: 'absolute',
  right: `calc(${APK_MEDIA_UI.fullscreenPageIndicatorEnd}px + env(safe-area-inset-right))`,
  bottom: `calc(${APK_MEDIA_UI.fullscreenPageIndicatorBottom}px + env(safe-area-inset-bottom))`,
  zIndex: 3,
  borderRadius: APK_MEDIA_UI.fullscreenPageIndicatorRadius,
  padding: `${APK_MEDIA_UI.fullscreenPageIndicatorPaddingY}px ${APK_MEDIA_UI.fullscreenPageIndicatorPaddingX}px`,
  color: APK_MEDIA_UI.fullscreenPageIndicatorTextColor,
  background: APK_MEDIA_UI.fullscreenPageIndicatorBg,
  fontSize: APK_MEDIA_UI.fullscreenPageIndicatorFontSize,
  lineHeight: APK_MEDIA_UI.fullscreenPageIndicatorLineHeight,
  fontWeight: APK_MEDIA_UI.fullscreenPageIndicatorFontWeight,
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  pointerEvents: 'none'
}


function isInlineBlurDataUrl(value?: string | null): value is string {
  const cleanValue = value?.trim() || ''

  return cleanValue.startsWith('data:image/')
}


function sameSignedImage(previous: string, next: string): boolean {
  try {
    const a = new URL(previous)
    const b = new URL(next)
    return a.origin === b.origin && a.pathname === b.pathname &&
      /^\/storage\/v1\/object\/sign\/(dish|chat|announcement)-images\//.test(a.pathname)
  } catch { return false }
}

export function NdjcShimmerImage({
  src,
  alt,
  className,
  placeholderCornerRadius = APK_MEDIA_UI.imageRadius,
  contentScale = 'cover',
  loading = 'lazy',
  fetchPriority = 'low',
  decoding = 'async',
  imageWidth,
  imageHeight,
  sizes,
  blurDataUrl,
  backgroundColor = APK_MEDIA_UI.imagePlaceholderBg,
  showShimmer = true,
  retainPrevious = false
}: {
  src?: string | null
  alt: string
  className?: string
  placeholderCornerRadius?: number
  contentScale?: React.CSSProperties['objectFit']
  loading?: 'eager' | 'lazy'
  fetchPriority?: 'high' | 'low' | 'auto'
  decoding?: 'async' | 'sync' | 'auto'
  imageWidth?: number
  imageHeight?: number
  sizes?: string
  blurDataUrl?: string | null
  backgroundColor?: string
  showShimmer?: boolean
  retainPrevious?: boolean
}) {
  const cleanSrc = src?.trim() || ''
  const cleanBlurDataUrl = isInlineBlurDataUrl(blurDataUrl) ? blurDataUrl.trim() : ''
  const imageRef = React.useRef<HTMLImageElement | null>(null)
  const [loaded, setLoaded] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [lastLoadedSrc, setLastLoadedSrc] = React.useState('')
  const retainedSrc = retainPrevious && cleanSrc && lastLoadedSrc !== cleanSrc &&
    sameSignedImage(lastLoadedSrc, cleanSrc) ? lastLoadedSrc : ''

  React.useEffect(() => {
    let cancelled = false

    if (!cleanSrc) {
      setLoaded(false)
      setFailed(true)
      setLastLoadedSrc('')
      return () => {
        cancelled = true
      }
    }

    setLoaded(false)
    setFailed(false)

    const currentImage = imageRef.current

    if (currentImage?.complete && currentImage.naturalWidth > 0) {
      setLoaded(true)
      setFailed(false)
      if (retainPrevious) setLastLoadedSrc(cleanSrc)
      return () => {
        cancelled = true
      }
    }

    const failureTimer = window.setTimeout(() => {
      if (cancelled) return
      setLoaded(false)
      setFailed(true)
    }, APK_MEDIA_UI.imageFailureTimeoutMs)

    const probeImage = new Image()

    probeImage.onload = () => {
      if (cancelled) return
      window.clearTimeout(failureTimer)
      setLoaded(true)
      setFailed(false)
      if (retainPrevious) setLastLoadedSrc(cleanSrc)
    }

    probeImage.onerror = () => {
      if (cancelled) return
      window.clearTimeout(failureTimer)
      setLoaded(false)
      setFailed(true)
    }

    probeImage.src = cleanSrc

    return () => {
      cancelled = true
      window.clearTimeout(failureTimer)
      probeImage.onload = null
      probeImage.onerror = null
    }
  }, [cleanSrc, retainPrevious])

  return (
    <span
      className={cx('ndjc-shimmer-image-root', !loaded && !failed && 'is-loading', failed && 'is-failed', className)}
      style={{
        ...apkImageRootStyle,
        borderRadius: placeholderCornerRadius,
        background: backgroundColor
      }}
      aria-label={alt}
    >
      <style>{apkImageShimmerKeyframes}</style>

      {retainedSrc ? (
        <img key={retainedSrc} src={retainedSrc} alt="" aria-hidden="true" draggable={false}
          style={{ ...apkImageFillStyle, objectFit: contentScale, background: backgroundColor }} />
      ) : null}
      {!loaded && !failed && !retainedSrc ? (
        <span
          className="ndjc-shimmer-image-placeholder"
          style={{
            ...apkImagePlaceholderStyle,
            borderRadius: placeholderCornerRadius,
            background: backgroundColor,
            backgroundImage: cleanBlurDataUrl ? `url(${cleanBlurDataUrl})` : apkImagePlaceholderStyle.backgroundImage,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
          aria-hidden="true"
        >
          {showShimmer ? (
            <span
              className="ndjc-shimmer-image-placeholder-layer"
              style={apkImageShimmerLayerStyle}
              aria-hidden="true"
            />
          ) : null}
        </span>
      ) : null}

      {failed && !retainedSrc ? (
        <span
          className="ndjc-shimmer-image-failed"
          style={{
            ...apkImageFailurePlaceholderStyle,
            borderRadius: placeholderCornerRadius,
            background: backgroundColor === APK_MEDIA_UI.imagePlaceholderBg
              ? APK_MEDIA_UI.imageFailureBg
              : backgroundColor
          }}
          aria-hidden="true"
        >
          <span style={apkImageFailureIconStyle} aria-hidden="true">
            <svg
              width={APK_MEDIA_UI.imageFailureIconSize}
              height={APK_MEDIA_UI.imageFailureIconSize}
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              focusable="false"
            >
              <rect
                x="3"
                y="5"
                width="18"
                height="14"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M7 15l3.2-3.2a1.1 1.1 0 0 1 1.6 0L15 15l1.2-1.2a1.1 1.1 0 0 1 1.6 0L21 17"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="8"
                cy="9"
                r="1.2"
                fill="currentColor"
              />
            </svg>
          </span>

          <span style={apkImageFailureTextStyle}>
            Image unavailable
          </span>
        </span>
      ) : null}

      {cleanSrc && !failed ? (
        <img
          key={cleanSrc}
          ref={imageRef}
          className="ndjc-shimmer-image"
          draggable={false}
          style={{
            ...apkImageFillStyle,
            objectFit: contentScale,
            background: backgroundColor,
            opacity: loaded && (!retainPrevious || lastLoadedSrc === cleanSrc) ? 1 : 0,
            userSelect: 'none',
            WebkitUserSelect: 'none',
            WebkitTouchCallout: 'none'
          }}
          src={cleanSrc}
          alt={alt}
          loading={loading}
          fetchPriority={fetchPriority}
          decoding={decoding}
          width={imageWidth}
          height={imageHeight}
          sizes={sizes}
          onLoad={() => {
            setLoaded(true)
            setFailed(false)
            if (retainPrevious) setLastLoadedSrc(cleanSrc)
          }}
          onError={() => {
            setLoaded(false)
            setFailed(true)
          }}
        />
      ) : null}
    </span>
  )
}


export function UploadTile({
  label = 'Upload',
  onClick,
  disabled,
  enabled,
  hasImage
}: {
  label?: string
  onClick?: () => void
  disabled?: boolean
  enabled?: boolean
  hasImage?: boolean
}) {
  const canClick = enabled ?? !disabled
  const [pressed, setPressed] = React.useState(false)
  const isPressed = Boolean(pressed && canClick)

  function releasePressState(): void {
    setPressed(false)
  }

  return (
    <button
      type="button"
      className={cx('ndjc-upload-tile', !canClick && 'is-disabled', hasImage && 'has-image')}
      style={{
        ...apkUploadTileStyle,
        borderColor: isPressed ? APK_MEDIA_UI.uploadPressedBorder : APK_MEDIA_UI.uploadBorder,
        background: isPressed ? APK_MEDIA_UI.uploadPressedBg : APK_MEDIA_UI.uploadBg,
        boxShadow: isPressed ? '0 8px 18px rgba(15, 23, 42, 0.08)' : 'none',
        transform: isPressed ? `scale(${NDJC_GLOBAL_UI_TOKENS.motion.pressScale})` : 'scale(1)',
        opacity: canClick ? 1 : 0.55,
        cursor: canClick ? 'pointer' : 'not-allowed'
      }}
      disabled={!canClick}
      onPointerDown={() => {
        if (!canClick) return
        setPressed(true)
      }}
      onPointerUp={releasePressState}
      onPointerCancel={releasePressState}
      onPointerLeave={releasePressState}
      onBlur={releasePressState}
      onClick={onClick}
      aria-label={label}
    >
      <span
        aria-hidden="true"
        style={{
          display: 'grid',
          placeItems: 'center',
          color: APK_MEDIA_UI.uploadIconColor
        }}
      >
        <span
          style={{
            color: APK_MEDIA_UI.uploadIconColor,
            fontSize: APK_MEDIA_UI.uploadIconSize,
            lineHeight: NDJC_TEXT.lineHeights.label,
            fontWeight: NDJC_TEXT.weights.regular
          }}
        >
          ＋
        </span>
      </span>

      <strong className="ndjc-upload-tile-label" style={apkVisuallyHiddenStyle}>
        {label}
      </strong>
    </button>
  )
}

export function ImageTile({
  src,
  uriString,
  label = 'Image',
  enabled = true,
  onClick,
  onPreview,
  onRemove,
  onPreviewPointerDown,
  onPreviewPointerMove,
  onPreviewPointerUp,
  onPreviewPointerCancel,
  onPreviewPointerLeave,
  onPreviewClickCapture
}: {
  src?: string | null
  uriString?: string | null
  label?: string
  enabled?: boolean
  onClick?: () => void
  onPreview?: () => void
  onRemove?: () => void
  onPreviewPointerDown?: React.PointerEventHandler<HTMLButtonElement>
  onPreviewPointerMove?: React.PointerEventHandler<HTMLButtonElement>
  onPreviewPointerUp?: React.PointerEventHandler<HTMLButtonElement>
  onPreviewPointerCancel?: React.PointerEventHandler<HTMLButtonElement>
  onPreviewPointerLeave?: React.PointerEventHandler<HTMLButtonElement>
  onPreviewClickCapture?: React.MouseEventHandler<HTMLButtonElement>
}) {
  const cleanSrc = src?.trim() || uriString?.trim() || ''

  return (
    <section className="ndjc-image-tile" style={apkEditableImageTileStyle}>
      <button
        type="button"
        className="ndjc-image-tile-preview"
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          border: 0,
          padding: 0,
          display: 'block',
          background: 'transparent',
          cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none'
        }}
        onDragStart={event => {
          event.preventDefault()
          event.stopPropagation()
        }}
        onPointerDown={onPreviewPointerDown}
        onPointerMove={onPreviewPointerMove}
        onPointerUp={onPreviewPointerUp}
        onPointerCancel={onPreviewPointerCancel}
        onPointerLeave={onPreviewPointerLeave}
        onClickCapture={onPreviewClickCapture}
        onClick={onPreview || onClick}
        onContextMenu={event => {
          event.preventDefault()
          event.stopPropagation()
        }}
        aria-label={label}
      >
        <NdjcShimmerImage
          src={cleanSrc}
          retainPrevious
          alt={label}
          placeholderCornerRadius={APK_MEDIA_UI.imageEditRadius}
          contentScale="cover"
        />
      </button>

      {enabled && onRemove ? (
        <button
          type="button"
          className="ndjc-image-tile-remove"
          style={{ ...(apkRemoveCornerButtonStyle), ...NDJC_TEXT_STYLES.button }}
          onPointerDown={event => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onPointerMove={event => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onPointerUp={event => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onPointerCancel={event => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onClick={event => {
            event.preventDefault()
            event.stopPropagation()
            onRemove()
          }}
          aria-label="Remove image"
        >
          ×
        </button>
      ) : null}
    </section>
  )
}

export function NdjcSingleEditableImage({
  src,
  onPick,
  onRemove,
  label = 'Image',
  enabled = true,
  onPreview
}: {
  src?: string | null
  onPick?: () => void
  onRemove?: () => void
  label?: string
  enabled?: boolean
  onPreview?: () => void
}) {
  const cleanSrc = src?.trim() || ''

  return (
    <section
      className="ndjc-single-editable-image"
      style={{
        width: '100%',
        aspectRatio: '1 / 1'
      }}
    >
      {cleanSrc ? (
        <ImageTile
          src={cleanSrc}
          label={label}
          enabled={enabled}
          onClick={onPick}
          onPreview={onPreview || onPick}
          onRemove={onRemove}
        />
      ) : (
        <UploadTile label={label} onClick={onPick} enabled={enabled && Boolean(onPick)} hasImage={false} />
      )}
    </section>
  )
}

