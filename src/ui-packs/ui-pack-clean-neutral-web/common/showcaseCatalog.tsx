'use client'

import { NDJC_TEXT } from './showcaseTextConfig'
import React from 'react'
import {
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'
import type { ShowcaseCatalogItem, ShowcaseHomeDish } from '@/contracts/showcase-ui'
export { categoryForDish, dishImage, titleForDish } from '@/features/feature-showcase-web/catalog/showcaseCatalogDomain'
import { apkFilterChipStyle, NdjcSelectionCheckbox } from './showcaseControls'
import {
  APK_MEDIA_UI,
  NdjcShimmerImage
} from './showcaseMedia'

export function priceText(value: number): string {
  if (!Number.isFinite(value)) return '$0'
  return `$${value.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}`
}

export const APK_SHOWCASE_ITEM_UI = {
  black: '#000000',
  white: '#ffffff',
  ink: '#111827',
  ink2: '#374151',
  muted: '#4b5563',
  brand: APK_SHOWCASE_COLOR_TOKENS.accent,
  green: APK_SHOWCASE_COLOR_TOKENS.primary,
  card: '#ffffff',
  transparent: 'transparent',
  chipBg: '#e4e5f0',
  imageAreaBg: 'rgba(255, 255, 255, 0.92)',
  disabledAlpha: 0.72,

  homeImageHeightRatio: 0.64,
  homeCardHeight: 265,
  homeCardBottomMinHeight: 72,
  homeCardRadius: 10,
  homeCardPadding: 0,
  homeCardGap: 0,
  homeImageRadius: 0,
  homeImageAspectRatio: '1 / 1',
  homeImageBg: 'rgba(255, 255, 255, 0.92)',
  homeBottomBg: '#ffffff',
  homeContentPaddingStart: 12,
  homeContentPaddingEnd: 12,
  homeContentPaddingTop: 10,
  homeContentPaddingBottom: 12,
  homeTitleSize: NDJC_TEXT.sizes.body,
  homeTitleLineHeight: NDJC_TEXT.lineHeights.body,
  homeTitleWeight: NDJC_TEXT.weights.medium,
  homePriceSize: NDJC_TEXT.sizes.section,
  homePriceLineHeight: NDJC_TEXT.lineHeights.body,
  homePriceWeight: NDJC_TEXT.weights.medium,
  homeOriginalSize: NDJC_TEXT.sizes.small,
  homeOriginalLineHeight: NDJC_TEXT.lineHeights.small,
  homeOriginalWeight: NDJC_TEXT.weights.medium,
  homeOriginalAlpha: 0.72,
  homePriceGap: 6,
  homeFavoriteSize: 34,
  homeFavoriteIconSize: 18,
  homeFavoriteTop: 6,
  homeFavoriteRight: 6,
  homeBadgeText: 'Pick',
  homeBadgeRadius: 999,
  homeBadgePaddingX: 8,
  homeBadgePaddingY: 3,
  homeBadgeBorderWidth: 1,
  homeBadgeIconSize: 14,
  homeBadgeFontSize: NDJC_TEXT.sizes.small,
  homeBadgeGap: 4,
  homeBadgeWeight: NDJC_TEXT.weights.medium,
  homePressedScale: 0.965,
  homePressedShadow: '0 2px 2px rgba(0, 0, 0, 0.10)',
  homeShadow: 'none',
  homeImageContentScale: 'cover',

  catalogCardRadius: 14,
  catalogItemCardRadius: 16,
  catalogItemCardPadding: 8,
  catalogItemImageSize: 92,
  catalogCardPadding: 12,
  catalogGap: 12,
  catalogImageSize: 84,
  catalogImageRadius: 12,
  catalogTitleSize: NDJC_TEXT.sizes.section,
  catalogTitleLineHeight: NDJC_TEXT.lineHeights.body,
  catalogTitleWeight: NDJC_TEXT.weights.bold,
  catalogCategorySize: NDJC_TEXT.sizes.small,
  catalogCategoryLineHeight: NDJC_TEXT.lineHeights.small,
  catalogCategoryWeight: NDJC_TEXT.weights.medium,
  catalogPriceSize: NDJC_TEXT.sizes.section,
  catalogPriceLineHeight: NDJC_TEXT.lineHeights.body,
  catalogPriceWeight: NDJC_TEXT.weights.bold,
  catalogOriginalSize: NDJC_TEXT.sizes.small,
  catalogOriginalLineHeight: NDJC_TEXT.lineHeights.small,
  catalogOriginalWeight: NDJC_TEXT.weights.medium,
  catalogPriceGap: 6,
  catalogChipPaddingX: 10,
  catalogChipPaddingY: 6,
  catalogPressedScale: 0.965,
  catalogPressedShadow: 'none',
  catalogTransitionMs: 120,
  adminItemsListGap: 6,
  adminItemsHeaderToListGap: 38,

  shadow: 'none',
  selectedOutline: `1.5px solid rgba(${APK_SHOWCASE_COLOR_TOKENS.accentRgb}, 0.62)`
} as const


export const apkPickBadgeStyle: React.CSSProperties = {
  border: 0,
  borderRadius: 999,
  padding: '3px 8px',
  minHeight: 22,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  background: NDJC_GLOBAL_UI_TOKENS.colors.surfaceSoft,
  boxSizing: 'border-box',
  lineHeight: NDJC_TEXT.lineHeights.label,
  whiteSpace: 'nowrap',
  verticalAlign: 'middle',
  flex: '0 0 auto'
}

export const apkPickBadgeIconStyle: React.CSSProperties = {
  width: 15,
  height: 15,
  display: 'block',
  flex: '0 0 15px'
}

export const apkPickBadgeTextStyle: React.CSSProperties = {
  height: 12,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: NDJC_TEXT.sizes.small,
  lineHeight: NDJC_TEXT.lineHeights.small,
  fontWeight: NDJC_TEXT.weights.medium,
  whiteSpace: 'nowrap',
  minWidth: 0
}

export function ApkPickBadgeIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      style={apkPickBadgeIconStyle}
    >
      <path
        fill="currentColor"
        d="M12 2.75l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 16.94l-5.56 2.93 1.06-6.2L3 9.28l6.22-.9L12 2.75z"
      />
    </svg>
  )
}

export function ApkHiddenBadgeIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      style={apkPickBadgeIconStyle}
    >
      <path
        fill="currentColor"
        d="M2.1 3.51 1 4.61l4.03 4.03C3.21 10.12 1.78 11.92 1 12c2.73 4.35 6.8 7 11 7 1.91 0 3.75-.55 5.4-1.53l4.99 4.99 1.1-1.1Zm9.9 4.49a4 4 0 0 1 4 4c0 .73-.2 1.41-.55 2l-5.45-5.45c.59-.35 1.27-.55 2-.55Zm0-3c-4.2 0-8.27 2.65-11 7 .91 1.45 2.02 2.7 3.27 3.71l2.17-2.17A4 4 0 0 1 10.46 8.3l1.67 1.67a4 4 0 0 1 3.57 3.57l2.87 2.87c1.64-1.16 3.08-2.69 4.43-4.41-2.73-4.35-6.8-7-11-7Z"
      />
    </svg>
  )
}

export function NdjcItemStatusBadge({
  text,
  variant = 'pick',
  highlightPick = false
}: {
  text: string
  variant?: 'pick' | 'hidden' | 'deposit'
  highlightPick?: boolean
}) {
  const isHidden = variant === 'hidden'
  const isDeposit = variant === 'deposit'
  const isHighlightedPick = variant === 'pick' && highlightPick
  const textColor = isDeposit ? NDJC_GLOBAL_UI_TOKENS.colors.depositBadgeText
    : isHidden ? NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText
      : isHighlightedPick ? NDJC_GLOBAL_UI_TOKENS.optionChip.tagText : NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis

  return (
    <span
      style={{
        ...apkHomeBadgeStyle,
        background: isDeposit ? NDJC_GLOBAL_UI_TOKENS.colors.depositBadgeBackground
          : isHighlightedPick ? NDJC_GLOBAL_UI_TOKENS.optionChip.tagBackground : NDJC_GLOBAL_UI_TOKENS.colors.surfaceSoft,
        color: textColor
      }}
    >
      {!isDeposit && (isHidden ? <ApkHiddenBadgeIcon /> : <ApkPickBadgeIcon />)}

      <span
        style={{
          ...apkHomeBadgeTextStyle,
          color: textColor
        }}
      >
        {text}
      </span>
    </span>
  )
}

export function NdjcItemStatusBadgeRow({
  recommended,
  hidden,
  depositText,
  highlightPick = false
}: {
  recommended?: boolean
  hidden?: boolean
  depositText?: string
  highlightPick?: boolean
}) {
  if (!recommended && !hidden && !depositText) return null

  return (
    <span
      className="ndjc-item-status-badge-row"
      style={{
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        flexWrap: 'wrap'
      }}
    >
      {recommended ? (
        <NdjcItemStatusBadge text={APK_SHOWCASE_ITEM_UI.homeBadgeText} highlightPick={highlightPick} />
      ) : null}
      {depositText && <NdjcItemStatusBadge text={depositText} variant="deposit" />}

      {hidden ? (
        <NdjcItemStatusBadge
          text="Hidden"
          variant="hidden"
        />
      ) : null}
    </span>
  )
}

export const apkDetailPickBadgeStyle: React.CSSProperties = {
  ...apkPickBadgeStyle,
  width: 'fit-content',
  maxWidth: '100%',
  justifySelf: 'start',
  alignSelf: 'start'
}

export const apkDetailPickBadgeTextStyle: React.CSSProperties = apkPickBadgeTextStyle

export function apkHomeMediaCardStyle(pressed = false): React.CSSProperties {
  return {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: APK_SHOWCASE_ITEM_UI.homeCardHeight,
    borderRadius: APK_SHOWCASE_ITEM_UI.homeCardRadius,
    padding: APK_SHOWCASE_ITEM_UI.homeCardPadding,
    display: 'block',
    background: APK_SHOWCASE_ITEM_UI.transparent,
    boxShadow: pressed ? APK_SHOWCASE_ITEM_UI.homePressedShadow : APK_SHOWCASE_ITEM_UI.homeShadow,
    overflow: 'hidden',
    boxSizing: 'border-box',
    transform: pressed ? `scale(${APK_SHOWCASE_ITEM_UI.homePressedScale})` : 'scale(1)',
    transformOrigin: 'center center',
    transition: 'transform 120ms ease, box-shadow 120ms ease'
  }
}

export function apkHomeMediaCardButtonStyle(disabled = false): React.CSSProperties {
  return {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: APK_SHOWCASE_ITEM_UI.homeCardHeight,
    border: 0,
    borderRadius: APK_SHOWCASE_ITEM_UI.homeCardRadius,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    textAlign: 'left',
    color: APK_SHOWCASE_ITEM_UI.black,
    background: APK_SHOWCASE_ITEM_UI.transparent,
    boxShadow: 'none',
    overflow: 'hidden',
    boxSizing: 'border-box',
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? APK_SHOWCASE_ITEM_UI.disabledAlpha : 1,
    appearance: 'none',
    WebkitAppearance: 'none',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation'
  }
}

export const apkHomeMediaImageWrapStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  aspectRatio: APK_SHOWCASE_ITEM_UI.homeImageAspectRatio,
  borderRadius: 0,
  overflow: 'hidden',
  background: APK_SHOWCASE_ITEM_UI.homeImageBg,
  flex: '0 0 auto',
  flexShrink: 0,
  boxSizing: 'border-box'
}

export const apkHomeMediaBodyStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  minHeight: APK_SHOWCASE_ITEM_UI.homeCardBottomMinHeight,
  flex: '0 0 auto',
  flexShrink: 0,
  boxSizing: 'border-box',
  padding: `${APK_SHOWCASE_ITEM_UI.homeContentPaddingTop}px ${APK_SHOWCASE_ITEM_UI.homeContentPaddingEnd}px ${APK_SHOWCASE_ITEM_UI.homeContentPaddingBottom}px ${APK_SHOWCASE_ITEM_UI.homeContentPaddingStart}px`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignContent: 'start',
  gap: 8,
  overflow: 'hidden',
  background: APK_SHOWCASE_ITEM_UI.homeBottomBg
}

export const apkHomeMediaTitleStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  margin: 0,
  color: APK_SHOWCASE_ITEM_UI.black,
  fontSize: APK_SHOWCASE_ITEM_UI.homeTitleSize,
  lineHeight: APK_SHOWCASE_ITEM_UI.homeTitleLineHeight,
  fontWeight: APK_SHOWCASE_ITEM_UI.homeTitleWeight,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  display: 'block'
}

export const apkHomePriceRowStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  display: 'flex',
  alignItems: 'baseline',
  gap: APK_SHOWCASE_ITEM_UI.homePriceGap,
  overflow: 'hidden'
}

export function apkHomePrimaryPriceStyle(style?: React.CSSProperties): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: '100%',
    color: APK_SHOWCASE_ITEM_UI.black,
    fontSize: APK_SHOWCASE_ITEM_UI.homePriceSize,
    lineHeight: APK_SHOWCASE_ITEM_UI.homePriceLineHeight,
    fontWeight: APK_SHOWCASE_ITEM_UI.homePriceWeight,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: 'block',
    ...style
  }
}

export const apkHomeSecondaryPriceStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  color: `rgba(0, 0, 0, ${APK_SHOWCASE_ITEM_UI.homeOriginalAlpha})`,
  fontSize: APK_SHOWCASE_ITEM_UI.homeOriginalSize,
  lineHeight: APK_SHOWCASE_ITEM_UI.homeOriginalLineHeight,
  fontWeight: APK_SHOWCASE_ITEM_UI.homeOriginalWeight,
  textDecoration: 'line-through',
  textDecorationThickness: 1.5,
  textDecorationColor: `rgba(0, 0, 0, ${APK_SHOWCASE_ITEM_UI.homeOriginalAlpha})`,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: 'block'
}

export const apkHomeBadgeStyle: React.CSSProperties = {
  ...apkPickBadgeStyle,
  width: 'fit-content',
  maxWidth: '100%',
  justifySelf: 'start',
  alignSelf: 'start'
}

export const apkHomeBadgeSlotStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  minHeight: 22,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  overflow: 'hidden',
  boxSizing: 'border-box'
}

export const apkHomeBadgeTextStyle: React.CSSProperties = apkPickBadgeTextStyle
export const apkHomeFavoriteOverlayStyle: React.CSSProperties = {
  position: 'absolute',
  top: APK_SHOWCASE_ITEM_UI.homeFavoriteTop,
  right: APK_SHOWCASE_ITEM_UI.homeFavoriteRight,
  width: APK_SHOWCASE_ITEM_UI.homeFavoriteSize,
  height: APK_SHOWCASE_ITEM_UI.homeFavoriteSize,
  borderRadius: '50%',
  background: APK_SHOWCASE_ITEM_UI.imageAreaBg,
  pointerEvents: 'none',
  display: 'grid',
  placeItems: 'center'
}

export const apkHomeFavoriteIconStyle: React.CSSProperties = {
  width: APK_SHOWCASE_ITEM_UI.homeFavoriteIconSize,
  height: APK_SHOWCASE_ITEM_UI.homeFavoriteIconSize,
  display: 'block',
  color: NDJC_GLOBAL_UI_TOKENS.colors.sectionTitleText,
  background: APK_SHOWCASE_ITEM_UI.transparent,
  lineHeight: NDJC_TEXT.lineHeights.label,
  flex: '0 0 auto'
}

export function apkCatalogCardStyle(pressed = false): React.CSSProperties {
  return {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: APK_SHOWCASE_ITEM_UI.catalogImageSize + APK_SHOWCASE_ITEM_UI.catalogCardPadding * 2,
    border: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
    borderRadius: APK_SHOWCASE_ITEM_UI.catalogCardRadius,
    padding: APK_SHOWCASE_ITEM_UI.catalogCardPadding,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto auto',
    gap: APK_SHOWCASE_ITEM_UI.catalogGap,
    alignItems: 'center',
    background: NDJC_GLOBAL_UI_TOKENS.colors.surface,
    boxShadow: 'none',
    overflow: 'hidden',
    boxSizing: 'border-box',
    transform: pressed ? `scale(${APK_SHOWCASE_ITEM_UI.catalogPressedScale})` : 'scale(1)',
    transformOrigin: 'center center',
    transition: `transform ${APK_SHOWCASE_ITEM_UI.catalogTransitionMs}ms ease`
  }
}

export const apkCatalogMainButtonStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  width: '100%',
  minHeight: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  border: 0,
  borderRadius: APK_SHOWCASE_ITEM_UI.catalogCardRadius,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: `${APK_SHOWCASE_ITEM_UI.catalogImageSize}px minmax(0, 1fr)`,
  gap: APK_SHOWCASE_ITEM_UI.catalogGap,
  alignItems: 'center',
  textAlign: 'left',
  background: 'transparent',
  boxShadow: 'none',
  overflow: 'hidden',
  boxSizing: 'border-box',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation'
}

export const apkCatalogMediaStyle: React.CSSProperties = {
  width: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  height: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  minWidth: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  minHeight: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  maxWidth: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  maxHeight: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  borderRadius: APK_SHOWCASE_ITEM_UI.catalogImageRadius,
  display: 'block',
  overflow: 'hidden',
  background: APK_MEDIA_UI.imagePlaceholderBg,
  flex: '0 0 auto',
  flexShrink: 0,
  boxSizing: 'border-box'
}

function apkCatalogItemCardStyle(pressed = false): React.CSSProperties {
  return {
    ...apkCatalogCardStyle(pressed),
    borderRadius: APK_SHOWCASE_ITEM_UI.catalogItemCardRadius,
    padding: APK_SHOWCASE_ITEM_UI.catalogItemCardPadding,
    minHeight: APK_SHOWCASE_ITEM_UI.catalogItemImageSize + APK_SHOWCASE_ITEM_UI.catalogItemCardPadding * 2
  }
}

const apkCatalogItemMediaStyle: React.CSSProperties = {
  ...apkCatalogMediaStyle,
  width: APK_SHOWCASE_ITEM_UI.catalogItemImageSize,
  height: APK_SHOWCASE_ITEM_UI.catalogItemImageSize,
  minWidth: APK_SHOWCASE_ITEM_UI.catalogItemImageSize,
  minHeight: APK_SHOWCASE_ITEM_UI.catalogItemImageSize,
  maxWidth: APK_SHOWCASE_ITEM_UI.catalogItemImageSize,
  maxHeight: APK_SHOWCASE_ITEM_UI.catalogItemImageSize
}

export const apkCatalogBodyStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  minHeight: APK_SHOWCASE_ITEM_UI.catalogImageSize,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  justifyContent: 'flex-start',
  gap: 0,
  overflow: 'hidden',
  boxSizing: 'border-box'
}

export const apkCatalogTitleStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  margin: 0,
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  fontSize: APK_SHOWCASE_ITEM_UI.catalogTitleSize,
  lineHeight: APK_SHOWCASE_ITEM_UI.catalogTitleLineHeight,
  fontWeight: APK_SHOWCASE_ITEM_UI.catalogTitleWeight,
  letterSpacing: NDJC_TEXT.letterSpacing,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  display: 'block'
}

export const apkCatalogSpacerStyle: React.CSSProperties = {
  flex: '1 1 auto',
  minHeight: 0
}

export const apkCatalogPriceStackStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 6,
  alignItems: 'end',
  overflow: 'hidden'
}

export const apkCatalogPriceRowStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '100%',
  minWidth: 0,
  display: 'flex',
  alignItems: 'baseline',
  gap: APK_SHOWCASE_ITEM_UI.catalogPriceGap,
  overflow: 'hidden'
}

export const apkCatalogPriceStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  fontSize: APK_SHOWCASE_ITEM_UI.catalogPriceSize,
  lineHeight: APK_SHOWCASE_ITEM_UI.catalogPriceLineHeight,
  fontWeight: APK_SHOWCASE_ITEM_UI.catalogPriceWeight,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: 'block'
}

export const apkCatalogOriginalPriceStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  fontSize: APK_SHOWCASE_ITEM_UI.catalogOriginalSize,
  lineHeight: APK_SHOWCASE_ITEM_UI.catalogOriginalLineHeight,
  fontStyle: 'normal',
  fontWeight: APK_SHOWCASE_ITEM_UI.catalogOriginalWeight,
  textDecoration: 'line-through',
  textDecorationThickness: 1.5,
  textDecorationColor: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: 'block'
}

export const apkCatalogMetaTextStyle: React.CSSProperties = {
  marginLeft: 'auto',
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  fontSize: NDJC_TEXT.sizes.small,
  lineHeight: NDJC_TEXT.lineHeights.small,
  fontWeight: NDJC_TEXT.weights.medium,
  minWidth: 48,
  maxWidth: 84,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  textAlign: 'right',
  flex: '0 1 auto'
}

export const apkCatalogCategoryChipStyle: React.CSSProperties = {
  width: 'fit-content',
  maxWidth: '100%',
  borderRadius: 999,
  padding: `${APK_SHOWCASE_ITEM_UI.catalogChipPaddingY}px ${APK_SHOWCASE_ITEM_UI.catalogChipPaddingX}px`,
  display: 'inline-block',
  color: APK_SHOWCASE_ITEM_UI.ink2,
  background: APK_SHOWCASE_ITEM_UI.chipBg,
  fontSize: APK_SHOWCASE_ITEM_UI.catalogCategorySize,
  lineHeight: APK_SHOWCASE_ITEM_UI.catalogCategoryLineHeight,
  fontWeight: APK_SHOWCASE_ITEM_UI.catalogCategoryWeight,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}
export const apkAdminCatalogBottomStackStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  width: '100%',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 6,
  overflow: 'hidden'
}

export const apkAdminCatalogPriceMetaRowStyle: React.CSSProperties = {
  minWidth: 0,
  maxWidth: '100%',
  width: '100%',
  display: 'flex',
  alignItems: 'baseline',
  gap: APK_SHOWCASE_ITEM_UI.catalogPriceGap,
  overflow: 'hidden'
}

export const apkAdminCatalogViewsStyle: React.CSSProperties = {
  marginLeft: 'auto',
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.medium,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  flex: '0 1 auto'
}


export function NdjcHomeStyleMediaCard({
  title,
  imageUrl,
  primaryText,
  secondaryText,
  badgeText,
  onClick,
  showTitleInBottom = true,
  primaryTextStyle,
  trailingOverlay,
  bottomTrailingContent,
  bottomContentOverride,
  disabled = false,
  priorityImage = false,
  imageBlurDataUrl = null
}: {
  title: string
  imageUrl?: string | null
  primaryText: string
  secondaryText?: string | null
  badgeText?: string | null
  onClick: () => void
  showTitleInBottom?: boolean
  primaryTextStyle?: React.CSSProperties
  trailingOverlay?: React.ReactNode
  bottomTrailingContent?: React.ReactNode
  bottomContentOverride?: React.ReactNode
  disabled?: boolean
  priorityImage?: boolean
  imageBlurDataUrl?: string | null
}) {
  const [pressed, setPressed] = React.useState(false)
  const cleanImageUrl = imageUrl?.trim() || ''
  const cleanSecondaryText = secondaryText?.trim() || ''
  const cleanBadgeText = badgeText?.trim() || ''
  const canClick = !disabled

  return (
    <article className="ndjc-home-style-media-card" style={apkHomeMediaCardStyle(pressed)}>
      <button
        type="button"
        style={apkHomeMediaCardButtonStyle(disabled)}
        disabled={disabled}
        onPointerDown={() => {
          if (canClick) setPressed(true)
        }}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onClick={() => {
          if (canClick) onClick()
        }}
      >
        <div className="ndjc-home-style-media-card-image" style={apkHomeMediaImageWrapStyle}>
          {cleanImageUrl ? (
            <NdjcShimmerImage
              src={cleanImageUrl}
              retainPrevious
              alt={title}
              placeholderCornerRadius={APK_SHOWCASE_ITEM_UI.homeImageRadius}
              contentScale={APK_SHOWCASE_ITEM_UI.homeImageContentScale}
              loading={priorityImage ? 'eager' : 'lazy'}
              fetchPriority={priorityImage ? 'high' : 'low'}
              decoding="async"
              imageWidth={600}
              imageHeight={600}
              sizes="(max-width: 720px) 50vw, 320px"
              blurDataUrl={imageBlurDataUrl}
            />
          ) : (
            <span
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                borderRadius: APK_SHOWCASE_ITEM_UI.homeImageRadius,
                background: APK_SHOWCASE_ITEM_UI.homeImageBg
              }}
              aria-hidden="true"
            />
          )}

          {trailingOverlay ? (
            <div className="ndjc-home-style-media-card-trailing" style={apkHomeFavoriteOverlayStyle}>
              {trailingOverlay}
            </div>
          ) : null}
        </div>

        <div className="ndjc-home-style-media-card-body" style={apkHomeMediaBodyStyle}>
          {bottomContentOverride ? (
            bottomContentOverride
          ) : (
            <>
              {showTitleInBottom ? (
                <strong style={apkHomeMediaTitleStyle}>{title}</strong>
              ) : (
                <span style={{ height: 0 }} aria-hidden="true" />
              )}

              <div style={apkHomeBadgeSlotStyle}>
                {cleanBadgeText ? (
                  <NdjcItemStatusBadge text={cleanBadgeText} highlightPick />
                ) : (
                  <span style={{ height: 22 }} aria-hidden="true" />
                )}
              </div>

              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  minWidth: 0
                }}
              >
                <div style={{ ...apkHomePriceRowStyle, flex: '1 1 auto', minWidth: 0 }}>
                  <span style={apkHomePrimaryPriceStyle(primaryTextStyle)}>{primaryText}</span>

                  {cleanSecondaryText ? (
                    <span style={apkHomeSecondaryPriceStyle}>{cleanSecondaryText}</span>
                  ) : null}
                </div>

                {bottomTrailingContent ? (
                  <>
                    <span style={{ width: 8, flex: '0 0 8px' }} aria-hidden="true" />
                    {bottomTrailingContent}
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>
      </button>
    </article>
  )
}

function CatalogProductCard({
  dish,
  selected,
  onOpen,
  onToggleSelect,
  trailing,
  bottom,
  bottomContent,
  metaText,
  showCategory = true,
  depositText
}: {
  dish: ShowcaseCatalogItem
  selected?: boolean
  onOpen?: (id: string) => void
  onToggleSelect?: (id: string) => void
  trailing?: React.ReactNode
  bottom?: React.ReactNode
  bottomContent?: React.ReactNode
  metaText?: string | null
  showCategory?: boolean
  depositText?: string
}) {
  const title = dish.cardDisplay?.title ?? dish.title ?? dish.name
  const salePrice = dish.cardDisplay?.price ?? dish.originalPrice
  const categoryLabel = dish.cardDisplay?.category ?? dish.category ?? ''
  const imageUrl = dish.cardDisplay ? dish.cardDisplay.imageUrl : dish.imageUri ?? dish.imageUrls[0] ?? null
  const originalPrice = dish.cardDisplay?.originalPrice ?? null
  const resolvedBottomContent = bottomContent ?? bottom ?? null
  const resolvedMetaText = String(metaText || '').trim()
  const [pressed, setPressed] = React.useState(false)

  function handleOpenClick(): void {
    if (!onOpen) return
    onOpen(dish.id)
  }

  function handleOpenKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
    if (!onOpen) return
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    onOpen(dish.id)
  }

  function clearPressed(): void {
    setPressed(false)
  }

  return (
    <article
      className={cx('ndjc-catalog-item-card', selected && 'is-selected', dish.isSoldOut && 'is-disabled')}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      style={{
        ...apkCatalogItemCardStyle(pressed),
        gridTemplateColumns: `${APK_SHOWCASE_ITEM_UI.catalogItemImageSize}px minmax(0, 1fr)`,
        alignItems: 'stretch',
        cursor: onOpen ? 'pointer' : 'default',
        opacity: dish.isSoldOut ? APK_SHOWCASE_ITEM_UI.disabledAlpha : 1,
        outline: '0 solid transparent'
      }}
      onPointerDown={() => {
        if (!onOpen) return
        setPressed(true)
      }}
      onPointerUp={clearPressed}
      onPointerCancel={clearPressed}
      onPointerLeave={clearPressed}
      onClick={handleOpenClick}
      onKeyDown={handleOpenKeyDown}
    >
      <span className="ndjc-catalog-item-media" style={apkCatalogItemMediaStyle}>
        <NdjcShimmerImage
          src={imageUrl}
          retainPrevious
          alt={title}
          placeholderCornerRadius={APK_SHOWCASE_ITEM_UI.catalogImageRadius}
          contentScale="cover"
        />
      </span>

      <span className="ndjc-catalog-item-body" style={{ ...apkCatalogBodyStyle, minHeight: APK_SHOWCASE_ITEM_UI.catalogItemImageSize }}>
        <strong className="ndjc-catalog-item-title" style={apkCatalogTitleStyle}>
          {title}
        </strong>

        <span className="ndjc-catalog-item-spacer" style={apkCatalogSpacerStyle} aria-hidden="true" />

        <span
          className="ndjc-catalog-status-action-row"
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            minHeight: 24,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            alignItems: 'center',
            gap: 8,
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          <span
            className="ndjc-catalog-status-row-main"
            style={{
              minWidth: 0,
              maxWidth: '100%',
              display: 'flex',
              alignItems: 'center',
              overflow: 'hidden'
            }}
          >
            <NdjcItemStatusBadgeRow
              recommended={dish.isRecommended}
              hidden={dish.isHidden}
              depositText={depositText}
              highlightPick
            />
          </span>

          {trailing ? (
            <span
              className="ndjc-catalog-status-row-action"
              style={{
                display: 'grid',
                placeItems: 'center',
                flex: '0 0 auto'
              }}
              onPointerDown={event => event.stopPropagation()}
              onClick={event => event.stopPropagation()}
            >
              {trailing}
            </span>
          ) : null}
        </span>

        <span className="ndjc-catalog-item-spacer" style={apkCatalogSpacerStyle} aria-hidden="true" />

        <span className="ndjc-catalog-price-stack" style={apkCatalogPriceStackStyle}>
          {resolvedBottomContent ? (
            <span
              className="ndjc-catalog-price-meta-row"
              style={{
                ...apkCatalogPriceRowStyle,
                width: '100%',
                alignItems: 'center'
              }}
            >
              <span
                className="ndjc-catalog-item-bottom-content"
                style={{
                  minWidth: 0,
                  width: '100%',
                  display: 'block',
                  overflow: 'visible'
                }}
              >
                {resolvedBottomContent}
              </span>

              {resolvedMetaText ? (
                <span
                  style={{
                    ...apkCatalogMetaTextStyle,
                    minWidth: 'max-content',
                    maxWidth: 'none',
                    flexShrink: 0,
                    overflow: 'visible',
                    textOverflow: 'clip',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {resolvedMetaText}
                </span>
              ) : null}
            </span>
          ) : (
            <span
              className="ndjc-catalog-price-meta-row"
              style={{
                ...apkCatalogPriceRowStyle,
                width: '100%',
                alignItems: 'center'
              }}
            >
              <span
                className="ndjc-catalog-price-row-main"
                style={apkCatalogPriceRowStyle}
              >
                <b style={apkCatalogPriceStyle}>{priceText(salePrice)}</b>
                {originalPrice != null ? (
                  <em style={apkCatalogOriginalPriceStyle}>
                    {priceText(originalPrice)}
                  </em>
                ) : null}
              </span>

              {resolvedMetaText ? (
                <span
                  style={{
                    ...apkCatalogMetaTextStyle,
                    minWidth: 'max-content',
                    maxWidth: 'none',
                    flexShrink: 0,
                    overflow: 'visible',
                    textOverflow: 'clip',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {resolvedMetaText}
                </span>
              ) : null}
            </span>
          )}

          {showCategory && categoryLabel ? (
            <span className="ndjc-catalog-category-chip" style={apkCatalogCategoryChipStyle}>
              {categoryLabel}
            </span>
          ) : null}
        </span>
      </span>

      {onToggleSelect ? (
        <span
          onPointerDown={event => event.stopPropagation()}
          onClick={event => event.stopPropagation()}
        >
          <NdjcSelectionCheckbox
            selected={Boolean(selected)}
            onClick={() => onToggleSelect(dish.id)}
          />
        </span>
      ) : null}
    </article>
  )
}

export function NdjcLinkedCatalogItemCard({
  title,
  imageUrl,
  mediaContent,
  subtitle,
  price,
  originalPrice,
  discountPrice,
  selected,
  available = true,
  allowClickWhenUnavailable = false,
  imageUnavailableText,
  showSelectedOutline = true,
  onOpen,
  onToggleSelect,
  trailing,
  middle,
  bottom,
  titleStyle,
  appearance = 'linked'
}: {
  title: string
  imageUrl?: string | null
  mediaContent?: React.ReactNode
  subtitle?: string
  price?: string
  originalPrice?: string | null
  discountPrice?: string | null
  selected?: boolean
  available?: boolean
  allowClickWhenUnavailable?: boolean
  imageUnavailableText?: string | null
  showSelectedOutline?: boolean
  onOpen?: () => void
  onToggleSelect?: () => void
  trailing?: React.ReactNode
  middle?: React.ReactNode
  bottom?: React.ReactNode
  titleStyle?: React.CSSProperties
  appearance?: 'linked' | 'catalog'
}) {
  const catalogAppearance = appearance === 'catalog'
  const imageSize = catalogAppearance ? APK_SHOWCASE_ITEM_UI.catalogItemImageSize : APK_SHOWCASE_ITEM_UI.catalogImageSize
  const cleanTitle = title || 'Untitled item'
  const cleanPrice = String(price || '').trim()
  const cleanOriginalPrice = String(originalPrice || '').trim()
  const cleanDiscountPrice = String(discountPrice || '').trim()
  const visiblePrice = cleanDiscountPrice || cleanPrice
  const visibleOriginalPrice = cleanDiscountPrice && cleanOriginalPrice && cleanOriginalPrice !== cleanDiscountPrice
    ? cleanOriginalPrice
    : null
  const cleanImageUnavailableText = String(imageUnavailableText || 'Item no longer available').trim()
  const clickEnabled = available || allowClickWhenUnavailable
  const cardPressEnabled = Boolean(clickEnabled && onOpen)
  const resolvedImageUrl = available ? imageUrl : null
  const selectedOutline = selected && showSelectedOutline
    ? APK_SHOWCASE_ITEM_UI.selectedOutline
    : '0 solid transparent'
  const hasTrailingColumn = Boolean(trailing)
  const catalogGridTemplateColumns = hasTrailingColumn
    ? 'minmax(0, 1fr) auto'
    : 'minmax(0, 1fr)'
  const [pressed, setPressed] = React.useState(false)

  function clearPressed(): void {
    setPressed(false)
  }

  function handleOpenClick(): void {
    if (!cardPressEnabled) return
    onOpen?.()
  }

  function handleOpenKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
    if (!cardPressEnabled) return
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    onOpen?.()
  }

  return (
    <article
      className={cx('ndjc-linked-catalog-item-card', selected && 'is-selected', !available && 'is-disabled')}
      role={cardPressEnabled ? 'button' : undefined}
      tabIndex={cardPressEnabled ? 0 : undefined}
      style={{
        ...(catalogAppearance ? apkCatalogItemCardStyle(pressed) : apkCatalogCardStyle(pressed)),
        gridTemplateColumns: catalogGridTemplateColumns,
        cursor: cardPressEnabled ? 'pointer' : 'default',
        opacity: available ? 1 : APK_SHOWCASE_ITEM_UI.disabledAlpha,
        outline: selectedOutline
      }}
      onPointerDown={() => {
        if (cardPressEnabled) {
          setPressed(true)
        }
      }}
      onPointerUp={clearPressed}
      onPointerCancel={clearPressed}
      onPointerLeave={clearPressed}
      onClick={handleOpenClick}
      onKeyDown={handleOpenKeyDown}
    >
      <span
        className="ndjc-linked-catalog-item-main"
        style={{
          ...apkCatalogMainButtonStyle,
          minHeight: imageSize,
          gridTemplateColumns: `${imageSize}px minmax(0, 1fr)`,
          cursor: cardPressEnabled ? 'pointer' : 'default'
        }}
      >
        <span
          className="ndjc-catalog-item-media"
          style={{
            ...(catalogAppearance ? apkCatalogItemMediaStyle : apkCatalogMediaStyle),
            display: 'grid',
            placeItems: 'center',
            background: !available ? APK_SHOWCASE_ITEM_UI.chipBg : apkCatalogMediaStyle.background,
            padding: !available ? 6 : apkCatalogMediaStyle.padding,
            boxSizing: 'border-box'
          }}
        >
          {mediaContent != null ? mediaContent : available ? (
            <NdjcShimmerImage
              src={resolvedImageUrl}
              retainPrevious
              alt={cleanTitle}
              placeholderCornerRadius={APK_SHOWCASE_ITEM_UI.catalogImageRadius}
              contentScale="cover"
            />
          ) : (
            <span
              style={{
                maxWidth: '100%',
                color: 'rgba(0, 0, 0, 0.55)',
                fontSize: APK_SHOWCASE_ITEM_UI.catalogCategorySize,
                lineHeight: NDJC_TEXT.lineHeights.label,
                fontWeight: NDJC_TEXT.weights.medium,
                textAlign: 'center',
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              {cleanImageUnavailableText}
            </span>
          )}
        </span>

        <span className="ndjc-catalog-item-body" style={{ ...apkCatalogBodyStyle, minHeight: imageSize }}>
          <strong
            className="ndjc-catalog-item-title"
            style={{
              ...apkCatalogTitleStyle,
              ...titleStyle
            }}
          >
            {cleanTitle}
          </strong>

          <span className="ndjc-catalog-item-spacer" style={apkCatalogSpacerStyle} aria-hidden="true" />

          {middle || onToggleSelect ? (
            <span
              className="ndjc-linked-catalog-status-action-row"
              style={{
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                minHeight: 24,
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                alignItems: 'center',
                gap: 8,
                overflow: 'hidden',
                boxSizing: 'border-box'
              }}
            >
              <span
                className="ndjc-linked-catalog-status-row-main"
                style={{
                  minWidth: 0,
                  maxWidth: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  overflow: 'hidden'
                }}
              >
                {middle}
              </span>

              {onToggleSelect ? (
                <span
                  className="ndjc-linked-catalog-status-row-action"
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    flex: '0 0 auto'
                  }}
                  onPointerDown={event => event.stopPropagation()}
                  onClick={event => event.stopPropagation()}
                >
                  <NdjcSelectionCheckbox selected={Boolean(selected)} onClick={onToggleSelect} />
                </span>
              ) : null}
            </span>
          ) : null}

          <span className="ndjc-catalog-item-spacer" style={apkCatalogSpacerStyle} aria-hidden="true" />

          <span className="ndjc-catalog-price-stack" style={apkCatalogPriceStackStyle}>
            {bottom ? (
              <span className="ndjc-catalog-item-bottom" style={{ minWidth: 0, display: 'block' }}>
                {bottom}
              </span>
            ) : (
              <span className="ndjc-catalog-price-row" style={apkCatalogPriceRowStyle}>
                {visiblePrice ? <b style={apkCatalogPriceStyle}>{visiblePrice}</b> : null}
                {visibleOriginalPrice ? (
                  <em style={apkCatalogOriginalPriceStyle}>
                    {visibleOriginalPrice}
                  </em>
                ) : null}
              </span>
            )}

            {subtitle ? (
              <span className="ndjc-catalog-category-chip" style={apkCatalogCategoryChipStyle}>
                {subtitle}
              </span>
            ) : null}
          </span>
        </span>
      </span>

      {trailing ? (
        <div
          className="ndjc-linked-catalog-trailing"
          style={{
            minWidth: 0,
            display: 'grid',
            placeItems: 'center'
          }}
          onPointerDown={event => event.stopPropagation()}
          onClick={event => event.stopPropagation()}
        >
          {trailing}
        </div>
      ) : null}
    </article>
  )
}

export type CatalogItemCardProps =
  | React.ComponentProps<typeof CatalogProductCard>
  | Omit<React.ComponentProps<typeof NdjcLinkedCatalogItemCard>, 'appearance'>

export function NdjcCatalogItemCard(props: CatalogItemCardProps) {
  if ('dish' in props) return <CatalogProductCard {...props} />
  return <NdjcLinkedCatalogItemCard {...props} appearance="catalog" />
}

export function DishListCard({
  dish,
  onOpen,
  priorityImage = false
}: {
  dish: ShowcaseHomeDish
  onOpen: (id: string) => void
  priorityImage?: boolean
}) {
  const primaryText = priceText(dish.cardDisplay?.price ?? dish.price)
  const secondaryText = dish.cardDisplay?.originalPrice != null
    ? priceText(dish.cardDisplay.originalPrice)
    : null

  return (
    <NdjcHomeStyleMediaCard
      title={dish.title}
      imageUrl={dish.cardDisplay ? dish.cardDisplay.imageUrl : dish.imagePreviewUrl}
      imageBlurDataUrl={dish.cardDisplay?.imageBlurDataUrl ?? null}
      primaryText={primaryText}
      secondaryText={secondaryText}
      badgeText={dish.isRecommended ? APK_SHOWCASE_ITEM_UI.homeBadgeText : null}
      onClick={() => onOpen(dish.id)}
      priorityImage={priorityImage}
trailingOverlay={
  dish.isFavorite ? (
    <svg
      className="ndjc-apk-dish-fav is-active"
      style={apkHomeFavoriteIconStyle}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      />
    </svg>
  ) : null
}
    />
  )
}

export function FavSortChip({
  text,
  selected,
  onClick
}: {
  text: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-fav-sort-chip', selected && 'is-selected')}
      style={apkFilterChipStyle(selected)}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span>{text}</span>
    </button>
  )
}

export function FavoritesSortChip({
  text,
  selected,
  onClick
}: {
  text: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-favorites-sort-chip', selected && 'is-selected')}
      style={apkFilterChipStyle(selected)}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span>{text}</span>
    </button>
  )
}
