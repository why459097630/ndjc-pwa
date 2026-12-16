'use client'

import React from 'react'
import {
  APK_CORE_UI,
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'
import { NdjcSpinner } from './showcaseLayout'

export function sortLabel(value: string): string {
  if (value === 'PriceAsc') return 'Low–High'
  if (value === 'PriceDesc') return 'High–Low'
  return 'Default'
}

export const APK_FILTER_UI = {
  chipHeight: 26,
  chipRadius: 999,
  chipPaddingX: 12,
  chipPaddingY: 4,
  chipGap: 14,
  chipBorderWidth: 0,
  chipBorderColor: 'transparent',
  chipSelectedBg: 'rgba(0, 0, 0, 0.08)',
  chipUnselectedBg: 'transparent',
  chipTextColor: 'rgba(0, 0, 0, 0.44)',
  chipSelectedTextColor: '#111111',
  chipRemoveColor: 'rgba(0, 0, 0, 0.80)',
  chipPressedScale: 0.985,
  chipFontSize: 12,
  chipLineHeight: 1,
  chipTextWeight: 600,

  sortItemHeight: 26,
  sortItemRadius: 999,
  sortItemOuterPaddingX: 2,
  sortItemPaddingX: 12,
  sortItemPaddingY: 5,
  sortSelectedColor: '#111111',
  sortUnselectedColor: 'rgba(0, 0, 0, 0.44)',
  sortTextSize: 12,
  sortTextLineHeight: 1,
  sortTextWeight: 600,
  sortPressedScale: 0.985,

  rowEqualColumns: 4,
  rowHorizontalPadding: 0,
  activeRowPaddingY: 0,

  sheetBackdropColor: 'rgba(0, 0, 0, 0.32)',
  sheetMaxHeight: '86dvh',
  sheetRadius: '24px 24px 0 0',
  sheetDragHandleWrapHeight: 24,
  sheetDragHandleWidth: 36,
  sheetDragHandleHeight: 4,
  sheetDragHandleRadius: 999,
  sheetDragHandleColor: 'rgba(0, 0, 0, 0.18)',
  sheetDragDismissThreshold: 72,
  sheetHeaderPaddingX: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  sheetHeaderPaddingTop: NDJC_GLOBAL_UI_TOKENS.admin.spacer8,
  sheetHeaderPaddingBottom: NDJC_GLOBAL_UI_TOKENS.admin.spacer8,
  sheetTitleSize: NDJC_GLOBAL_UI_TOKENS.typography.titleMedium.fontSize,
  sheetTitleLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.titleMedium.lineHeight,
  sheetTitleWeight: 700,
  sheetSubtitleSize: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontSize,
  sheetSubtitleLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.lineHeight,
  sheetSubtitleWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontWeight,
  sheetDividerColor: 'transparent',
  sheetContentPaddingX: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  sheetContentPaddingTop: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToHelper,
  sheetContentPaddingBottom: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,
  sheetActionPaddingX: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  sheetActionPaddingBottom: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,

  pagePaddingX: 16,
  expandedCategoryGap: 8,
  moreChipRadius: 24,
  appointmentFilterLabelWidth: 48,
  appointmentFilterGap: 6
} as const

export const apkFilterLazyRowStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  display: 'flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  gap: APK_FILTER_UI.chipGap,
  overflowX: 'auto',
  overflowY: 'hidden',
  scrollbarWidth: 'none',
  WebkitOverflowScrolling: 'touch',
  boxSizing: 'border-box'
}

export const apkFilterChipBaseStyle: React.CSSProperties = {
  minHeight: APK_FILTER_UI.chipHeight,
  border: `${APK_FILTER_UI.chipBorderWidth}px solid ${APK_FILTER_UI.chipBorderColor}`,
  borderRadius: APK_FILTER_UI.chipRadius,
  padding: `${APK_FILTER_UI.chipPaddingY}px ${APK_FILTER_UI.chipPaddingX}px`,
  display: 'inline-flex',
  flex: '0 0 auto',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  boxShadow: 'none',
  fontSize: APK_FILTER_UI.chipFontSize,
  lineHeight: APK_FILTER_UI.chipLineHeight,
  fontWeight: APK_FILTER_UI.chipTextWeight,
  whiteSpace: 'nowrap',
  transform: 'scale(1)',
  transition: 'transform 120ms ease, background 120ms ease, color 120ms ease, border-color 120ms ease',
  cursor: 'pointer',
  WebkitTapHighlightColor: 'transparent',
  touchAction: 'manipulation'
}

export function apkFilterChipStyle(selected?: boolean): React.CSSProperties {
  return {
    ...apkFilterChipBaseStyle,
    borderColor: selected ? 'transparent' : APK_FILTER_UI.chipBorderColor,
    color: selected ? APK_FILTER_UI.chipSelectedTextColor : APK_FILTER_UI.chipTextColor,
    background: selected ? APK_FILTER_UI.chipSelectedBg : APK_FILTER_UI.chipUnselectedBg
  }
}

export function apkSortNavOuterItemStyle(): React.CSSProperties {
  return {
    minWidth: 0,
    padding: `0 ${APK_FILTER_UI.sortItemOuterPaddingX}px`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  }
}

export function apkSortNavItemStyle(selected: boolean, pressed = false): React.CSSProperties {
  return {
    width: 'auto',
    minWidth: 0,
    minHeight: APK_FILTER_UI.sortItemHeight,
    border: 0,
    borderRadius: APK_FILTER_UI.sortItemRadius,
    padding: `${APK_FILTER_UI.sortItemPaddingY}px ${APK_FILTER_UI.sortItemPaddingX}px`,
    display: 'inline-grid',
    placeItems: 'center',
    color: selected ? APK_FILTER_UI.sortSelectedColor : APK_FILTER_UI.sortUnselectedColor,
    background: selected ? APK_FILTER_UI.chipSelectedBg : 'transparent',
    boxShadow: 'none',
    fontSize: APK_FILTER_UI.sortTextSize,
    lineHeight: APK_FILTER_UI.sortTextLineHeight,
    fontWeight: selected ? 700 : APK_FILTER_UI.sortTextWeight,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    transform: pressed ? `scale(${APK_FILTER_UI.sortPressedScale})` : 'scale(1)',
    transition: 'transform 120ms ease, color 120ms ease, background 120ms ease',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation'
  }
}

export const apkSortNavTextStyle: React.CSSProperties = {
  maxWidth: '100%',
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}

export const apkSmallActiveChipTextStyle: React.CSSProperties = {
  maxWidth: 140,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}

export const apkSheetBackdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000001,
  display: 'grid',
  alignItems: 'end',
  justifyItems: 'center',
  background: APK_FILTER_UI.sheetBackdropColor,
  boxSizing: 'border-box',
  overflow: 'hidden'
}

export const apkSheetSurfaceStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  maxWidth: '480px',
  maxHeight: APK_FILTER_UI.sheetMaxHeight,
  borderRadius: APK_FILTER_UI.sheetRadius,
  padding: 0,
  display: 'grid',
  gridTemplateRows: 'auto minmax(0, 1fr)',
  gap: 0,
  overflow: 'hidden',
  background: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  boxShadow: 'none',
  boxSizing: 'border-box'
}

export const apkSheetHeaderRootStyle: React.CSSProperties = {
  width: '100%',
  display: 'grid',
  gap: 0
}

export const apkSheetHeaderRowStyle: React.CSSProperties = {
  width: '100%',
  padding: `${APK_FILTER_UI.sheetHeaderPaddingTop}px ${APK_FILTER_UI.sheetHeaderPaddingX}px ${APK_FILTER_UI.sheetHeaderPaddingBottom}px`,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 12,
  boxSizing: 'border-box'
}

export const apkSheetHeaderCopyStyle: React.CSSProperties = {
  minWidth: 0,
  flex: '1 1 auto'
}

export const apkSheetHeaderTitleStyle: React.CSSProperties = {
  margin: 0,
  color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  fontSize: APK_FILTER_UI.sheetTitleSize,
  lineHeight: APK_FILTER_UI.sheetTitleLineHeight,
  fontWeight: APK_FILTER_UI.sheetTitleWeight,
  letterSpacing: '-0.2px'
}

export const apkSheetHeaderSubtitleStyle: React.CSSProperties = {
  margin: '2px 0 0',
  color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
  fontSize: APK_FILTER_UI.sheetSubtitleSize,
  lineHeight: APK_FILTER_UI.sheetSubtitleLineHeight,
  fontWeight: APK_FILTER_UI.sheetSubtitleWeight
}

export const apkSheetDividerStyle: React.CSSProperties = {
  width: `calc(100% - ${APK_FILTER_UI.sheetHeaderPaddingX * 2}px)`,
  height: 1,
  margin: `0 ${APK_FILTER_UI.sheetHeaderPaddingX}px`,
  background: APK_FILTER_UI.sheetDividerColor
}

export const apkSheetCloseButtonStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  border: 0,
  borderRadius: APK_FILTER_UI.chipRadius,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  color: '#000000',
  background: 'transparent',
  boxShadow: 'none',
  fontSize: 22,
  lineHeight: 1,
  fontWeight: 500
}

export const apkSheetContentStyle: React.CSSProperties = {
  minHeight: 0,
  padding: `${APK_FILTER_UI.sheetContentPaddingTop}px ${APK_FILTER_UI.sheetContentPaddingX}px calc(${APK_FILTER_UI.sheetContentPaddingBottom}px + env(safe-area-inset-bottom))`,
  display: 'grid',
  gap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField,
  overflowY: 'auto',
  overflowX: 'hidden',
  WebkitOverflowScrolling: 'touch',
  boxSizing: 'border-box'
}

export const apkSheetDragHandleWrapStyle: React.CSSProperties = {
  width: '100%',
  height: APK_FILTER_UI.sheetDragHandleWrapHeight,
  display: 'grid',
  placeItems: 'center',
  touchAction: 'none',
  cursor: 'grab'
}

export const apkSheetDragHandleStyle: React.CSSProperties = {
  width: APK_FILTER_UI.sheetDragHandleWidth,
  height: APK_FILTER_UI.sheetDragHandleHeight,
  borderRadius: APK_FILTER_UI.sheetDragHandleRadius,
  background: APK_FILTER_UI.sheetDragHandleColor
}

export const apkSheetFooterStyle: React.CSSProperties = {
  width: '100%',
  padding: `0 ${APK_FILTER_UI.sheetActionPaddingX}px calc(${APK_FILTER_UI.sheetActionPaddingBottom}px + env(safe-area-inset-bottom))`,
  display: 'grid',
  gap: 10,
  boxSizing: 'border-box'
}

export const apkVisuallyHiddenStyle: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  border: 0,
  padding: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  clipPath: 'inset(50%)'
}

export const APK_EDIT_ITEM_UI = {
  topContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop,
  screenPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
  bottomContentPadding: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,
  sectionTop: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionToSection,
  titleToHint: NDJC_GLOBAL_UI_TOKENS.spacing.xs,
  hintToContent: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent,
  fieldGap: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToField,
  sectionBottom: NDJC_GLOBAL_UI_TOKENS.rhythm.titleToFirstSection,
  spacer8: NDJC_GLOBAL_UI_TOKENS.spacing.sm,
  chipGap: NDJC_GLOBAL_UI_TOKENS.spacing.sm,
  mediaGridTop: NDJC_GLOBAL_UI_TOKENS.rhythm.mediaTop,
  labelGap: NDJC_GLOBAL_UI_TOKENS.spacing.xs,
  smallGap: NDJC_GLOBAL_UI_TOKENS.spacing.xxs,
  midGap: NDJC_GLOBAL_UI_TOKENS.rhythm.helperToNextField,
  saveHintTop: NDJC_GLOBAL_UI_TOKENS.rhythm.bottomActionTop,
  saveButtonTop: NDJC_GLOBAL_UI_TOKENS.spacing.md,

  titleFontSize: 30,
  titleLineHeight: 1.08,
  titleFontWeight: 760,
  titleLetterSpacing: '-0.85px',

  sectionTitleFontSize: 16,
  sectionTitleLineHeight: 1.3,
  sectionTitleFontWeight: 700,

  labelFontSize: 12,
  labelLineHeight: 1.25,
  labelFontWeight: 650,

  bodySmallFontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontSize,
  bodySmallLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.lineHeight,
  bodySmallFontWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontWeight,

  bodyMediumFontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.fontSize,
  bodyMediumLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.lineHeight,
  bodyMediumFontWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.fontWeight,

  sectionCardRadius: NDJC_GLOBAL_UI_TOKENS.components.card.radius,
  sectionCardPaddingTop: 18,
  sectionCardPaddingX: 18,
  sectionCardPaddingBottom: 18,
  sectionCardGap: NDJC_GLOBAL_UI_TOKENS.rhythm.sectionTitleToContent,

  fieldMinHeight: 48,
  fieldRadius: NDJC_GLOBAL_UI_TOKENS.components.input.radius,
  fieldPaddingX: 14,
  fieldPaddingY: 11,
  fieldBorderWidth: 1,
  fieldBorderColor: 'rgba(15, 23, 42, 0.06)',
  fieldFocusBorderColor: 'rgba(15, 23, 42, 0.22)',
  fieldErrorBorderColor: `rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.72)`,
  fieldFocusShadow: '0 0 0 3px rgba(15, 23, 42, 0.045)',
  fieldErrorShadow: `0 0 0 3px rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.08)`,
  fieldBackground: 'rgba(255, 255, 255, 0.72)',
  fieldFocusedBackground: 'rgba(255, 255, 255, 0.88)',
  fieldPlaceholderColor: 'rgba(71, 84, 103, 0.68)',
  fieldPlaceholderOpacity: 1,
  fieldPlaceholderFontWeight: 500,

  submitButtonHeight: 52,
  submitButtonTopGap: 22,
  submitButtonBottomGap: 18,
  submitButtonRadius: 18,
  submitButtonFontSize: 15,
  submitButtonFontWeight: 800,
  submitButtonLineHeight: 20,
  submitButtonShadow: '0 12px 24px rgba(180, 35, 42, 0.18)',
  submitButtonPressedShadow: '0 8px 18px rgba(180, 35, 42, 0.14)',
  submitButtonDisabledBg: 'rgba(15, 23, 42, 0.08)',
  submitButtonDisabledText: 'rgba(15, 23, 42, 0.32)',

  black: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
  sectionLabelColor: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
  body70: NDJC_GLOBAL_UI_TOKENS.colors.textSecondary,
  body55: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
  error80: NDJC_GLOBAL_UI_TOKENS.colors.danger
} as const

export function NdjcPrimaryActionButton({
  children,
  onClick,
  disabled,
  isLoading = false,
  type = 'button',
  className
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  isLoading?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  const blocked = Boolean(disabled || isLoading)
  const [pressed, setPressed] = React.useState(false)
  const enabled = !blocked
  const isPressed = Boolean(pressed && enabled)

  function releasePressState(): void {
    setPressed(false)
  }

  return (
    <button
      type={type}
      className={cx('ndjc-primary-action-button', className)}
      disabled={blocked}
      aria-busy={isLoading || undefined}
      onPointerDown={() => {
        if (blocked) return
        setPressed(true)
      }}
      onPointerUp={releasePressState}
      onPointerCancel={releasePressState}
      onPointerLeave={releasePressState}
      onBlur={releasePressState}
      onClick={() => {
        if (blocked) return
        onClick?.()
      }}
      style={{
        width: '100%',
        minHeight: APK_EDIT_ITEM_UI.submitButtonHeight,
        border: 0,
        borderRadius: APK_EDIT_ITEM_UI.submitButtonRadius,
        padding: '0 18px',
        boxSizing: 'border-box',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        color: enabled ? '#FFFFFF' : APK_EDIT_ITEM_UI.submitButtonDisabledText,
        background: enabled
          ? isPressed
            ? NDJC_GLOBAL_UI_TOKENS.colors.brandStrongPressed
            : NDJC_GLOBAL_UI_TOKENS.colors.brandStrong
          : APK_EDIT_ITEM_UI.submitButtonDisabledBg,
        boxShadow: enabled
          ? isPressed
            ? APK_EDIT_ITEM_UI.submitButtonPressedShadow
            : APK_EDIT_ITEM_UI.submitButtonShadow
          : 'none',
        fontSize: APK_EDIT_ITEM_UI.submitButtonFontSize,
        lineHeight: `${APK_EDIT_ITEM_UI.submitButtonLineHeight}px`,
        fontWeight: APK_EDIT_ITEM_UI.submitButtonFontWeight,
        letterSpacing: 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        outline: 'none',
        appearance: 'none',
        WebkitAppearance: 'none',
        transform: isPressed
          ? `scale(${NDJC_GLOBAL_UI_TOKENS.motion.pressScale})`
          : 'scale(1)',
        transformOrigin: 'center center',
        transition: `transform ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, box-shadow ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`,
        opacity: isLoading ? 0.9 : 1,
        cursor: enabled ? 'pointer' : 'not-allowed',
        WebkitTapHighlightColor: 'transparent',
        userSelect: 'none',
        touchAction: 'manipulation'
      }}
    >
      {isLoading ? (
        <>
          <NdjcSpinner
            className="ndjc-primary-action-spinner"
            size={18}
            stroke={2}
            tone="light"
          />
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: APK_EDIT_ITEM_UI.submitButtonLineHeight,
              lineHeight: `${APK_EDIT_ITEM_UI.submitButtonLineHeight}px`
            }}
          >
            Saving...
          </span>
        </>
      ) : (
        <span
          style={{
            minWidth: 0,
            minHeight: APK_EDIT_ITEM_UI.submitButtonLineHeight,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: `${APK_EDIT_ITEM_UI.submitButtonLineHeight}px`
          }}
        >
          {children}
        </span>
      )}
    </button>
  )
}

export function apkPillButtonStyle(selected?: boolean, disabled?: boolean): React.CSSProperties {
  return {
    height: APK_CORE_UI.pillHeight,
    minHeight: APK_CORE_UI.pillHeight,
    flex: '0 0 auto',
    maxWidth: 'none',
    border: 0,
    borderRadius: APK_CORE_UI.pillRadius,
    padding: `0 ${APK_CORE_UI.pillPaddingX}px`,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: selected ? '#111111' : 'rgba(0, 0, 0, 0.44)',
    background: selected ? 'rgba(0, 0, 0, 0.08)' : 'transparent',
    boxShadow: 'none',
    fontSize: APK_CORE_UI.pillFontSize,
    lineHeight: 1,
    fontWeight: selected ? 700 : 600,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    boxSizing: 'border-box',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
    ['--ndjc-pill-pressed-scale' as string]: String(APK_FILTER_UI.chipPressedScale)
  } as React.CSSProperties
}

export function apkInlineTabStyle(selected?: boolean): React.CSSProperties {
  return {
    minHeight: APK_CORE_UI.inlineTabHeight,
    border: 0,
    borderRadius: APK_CORE_UI.inlineTabRadius,
    padding: `${APK_CORE_UI.inlineTabPaddingY}px ${APK_CORE_UI.inlineTabPaddingX}px`,
    display: 'inline-grid',
    placeItems: 'center',
    color: selected ? APK_CORE_UI.inlineTabSelectedColor : APK_CORE_UI.inlineTabUnselectedColor,
    background: 'transparent',
    boxShadow: 'none',
    fontSize: 14,
    lineHeight: 1,
    fontWeight: selected ? APK_CORE_UI.inlineTabSelectedWeight : APK_CORE_UI.inlineTabUnselectedWeight,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    cursor: 'pointer'
  }
}

export function NdjcCard({
  children,
  className
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cx('ndjc-card', className)}>
      {children}
    </section>
  )
}

export function NdjcButton({
  children,
  onClick,
  disabled,
  variant = 'primary',
  type = 'button'
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      className={cx('ndjc-button', `ndjc-button-${variant}`)}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function NdjcTextField({
  value,
  onChange,
  placeholder,
  label,
  type = 'text',
  multiline = false,
  disabled = false,
  isError = false,
  className,
  leadingIcon,
  trailingIcon,
  singleLine,
  minLines = 1,
  fillContentWidth = true,
  fieldMinHeightOverride,
  fieldHeightOverride,
  inputMode,
  autoComplete
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
  type?: string
  multiline?: boolean
  disabled?: boolean
  isError?: boolean
  className?: string
  leadingIcon?: React.ReactNode
  trailingIcon?: React.ReactNode
  singleLine?: boolean
  minLines?: number
  fillContentWidth?: boolean
  fieldMinHeightOverride?: number
  fieldHeightOverride?: number
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  autoComplete?: string
}) {
  const [isFocused, setIsFocused] = React.useState(false)
  const isMultiline = multiline || singleLine === false
  const cleanLabel = label?.trim() || ''
  const hasLabel = Boolean(cleanLabel)

  const calculatedFieldMinHeight = isMultiline
    ? Math.max(APK_EDIT_ITEM_UI.fieldMinHeight, APK_EDIT_ITEM_UI.fieldMinHeight + Math.max(0, minLines - 1) * 28)
    : APK_EDIT_ITEM_UI.fieldMinHeight

  const fieldMinHeight = fieldMinHeightOverride ?? calculatedFieldMinHeight
  const fieldFixedHeight = typeof fieldHeightOverride === 'number' && Number.isFinite(fieldHeightOverride)
    ? Math.max(APK_EDIT_ITEM_UI.fieldMinHeight, fieldHeightOverride)
    : null

  const borderColor = isError
    ? APK_EDIT_ITEM_UI.fieldErrorBorderColor
    : isFocused
      ? APK_EDIT_ITEM_UI.fieldFocusBorderColor
      : disabled
        ? NDJC_GLOBAL_UI_TOKENS.colors.divider
        : APK_EDIT_ITEM_UI.fieldBorderColor

  const shellStyle: React.CSSProperties = {
    width: fillContentWidth ? '100%' : 'auto',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    display: 'grid',
    gap: hasLabel ? 7 : 0,
    opacity: disabled ? 0.72 : 1
  }

  const inputShellColumns = leadingIcon && trailingIcon
    ? `${APK_CORE_UI.fieldIconSize}px minmax(0, 1fr) ${APK_CORE_UI.fieldIconSize}px`
    : leadingIcon
      ? `${APK_CORE_UI.fieldIconSize}px minmax(0, 1fr)`
      : trailingIcon
        ? `minmax(0, 1fr) ${APK_CORE_UI.fieldIconSize}px`
        : 'minmax(0, 1fr)'

  const fieldShellStyle: React.CSSProperties = {
    width: fillContentWidth ? '100%' : 'auto',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: fieldFixedHeight ?? fieldMinHeight,
    height: fieldFixedHeight ?? undefined,
    maxHeight: fieldFixedHeight ?? undefined,
    boxSizing: 'border-box',
    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
    border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${borderColor}`,
    background: isFocused
      ? APK_EDIT_ITEM_UI.fieldFocusedBackground
      : APK_EDIT_ITEM_UI.fieldBackground,
    padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
    display: 'grid',
    gridTemplateColumns: inputShellColumns,
    columnGap: leadingIcon || trailingIcon ? 8 : 0,
    alignItems: isMultiline ? 'start' : 'center',
    transition: `border-color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, box-shadow ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`,
    boxShadow: isError
      ? APK_EDIT_ITEM_UI.fieldErrorShadow
      : isFocused
        ? APK_EDIT_ITEM_UI.fieldFocusShadow
        : 'none',
    overflow: 'hidden'
  }

  const nativeFieldFixedHeight = fieldFixedHeight && isMultiline
    ? Math.max(24, fieldFixedHeight - APK_EDIT_ITEM_UI.fieldPaddingY * 2)
    : null

  const nativeFieldStyle: React.CSSProperties = {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: isMultiline ? Math.max(72, fieldMinHeight - APK_EDIT_ITEM_UI.fieldPaddingY * 2) : 24,
    height: nativeFieldFixedHeight ?? (isMultiline ? 'auto' : 24),
    maxHeight: nativeFieldFixedHeight ?? undefined,
    boxSizing: 'border-box',
    border: 0,
    outline: 0,
    padding: 0,
    color: disabled ? NDJC_GLOBAL_UI_TOKENS.colors.textDisabled : NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
    caretColor: 'rgba(15, 23, 42, 0.82)',
    background: 'transparent',
    boxShadow: 'none',
    fontFamily: 'inherit',
    fontSize: 16,
    lineHeight: isMultiline ? 1.45 : '24px',
    fontWeight: 500,
    letterSpacing: 0,
    resize: 'none',
    overflowY: isMultiline ? 'auto' : undefined,
    WebkitOverflowScrolling: isMultiline ? 'touch' : undefined,
    appearance: 'none',
    WebkitAppearance: 'none'
  }

  const labelStyle: React.CSSProperties = {
    color: isError ? APK_EDIT_ITEM_UI.error80 : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
    fontSize: APK_EDIT_ITEM_UI.labelFontSize,
    lineHeight: APK_EDIT_ITEM_UI.labelLineHeight,
    fontWeight: APK_EDIT_ITEM_UI.labelFontWeight
  }

  const iconSlotStyle: React.CSSProperties = {
    width: APK_CORE_UI.fieldIconSize,
    height: APK_CORE_UI.fieldIconSize,
    display: 'grid',
    placeItems: 'center',
    color: isError ? APK_EDIT_ITEM_UI.error80 : NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
    fontSize: APK_CORE_UI.fieldIconSize,
    lineHeight: 1
  }

  return (
    <label
      className={cx('ndjc-field-shell', 'ndjc-modern-field-shell', disabled && 'is-disabled', isError && 'is-error', className)}
      style={shellStyle}
    >
      {hasLabel ? (
        <span className="ndjc-field-label ndjc-modern-field-label" style={labelStyle}>
          {cleanLabel}
        </span>
      ) : null}

      <span className="ndjc-text-field-shell ndjc-modern-field-control" style={fieldShellStyle}>
        {leadingIcon ? (
          <span className="ndjc-text-field-leading-icon" style={iconSlotStyle}>
            {leadingIcon}
          </span>
        ) : null}

        {isMultiline ? (
          <textarea
            className="ndjc-text-field ndjc-textarea ndjc-modern-textarea"
            style={nativeFieldStyle}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            aria-invalid={isError}
            autoComplete={autoComplete}
            rows={Math.max(1, minLines)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={event => onChange(event.target.value)}
          />
        ) : (
          <input
            className="ndjc-text-field ndjc-modern-input"
            style={nativeFieldStyle}
            value={value}
            type={type}
            inputMode={inputMode}
            placeholder={placeholder}
            disabled={disabled}
            aria-invalid={isError}
            autoComplete={autoComplete}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={event => onChange(event.target.value)}
          />
        )}

        {trailingIcon ? (
          <span className="ndjc-text-field-trailing-icon" style={iconSlotStyle}>
            {trailingIcon}
          </span>
        ) : null}
      </span>
    </label>
  )
}

export function NdjcPasswordVisibilityToggle({
  visible,
  onToggle,
  disabled = false
}: {
  visible: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  const handleMouseDown = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
  }

  return (
    <button
      type="button"
      className="ndjc-password-visibility-toggle"
      aria-label={visible ? 'Hide password' : 'Show password'}
      aria-pressed={visible}
      disabled={disabled}
      onMouseDown={handleMouseDown}
      onClick={onToggle}
      style={{
        width: APK_CORE_UI.fieldIconSize,
        height: APK_CORE_UI.fieldIconSize,
        minWidth: APK_CORE_UI.fieldIconSize,
        minHeight: APK_CORE_UI.fieldIconSize,
        border: 0,
        borderRadius: 999,
        padding: 0,
        margin: 0,
        display: 'grid',
        placeItems: 'center',
        color: 'inherit',
        background: 'transparent',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.45 : 1,
        WebkitTapHighlightColor: 'transparent'
      }}
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M2.75 12C4.7 7.9 7.85 5.85 12 5.85C16.15 5.85 19.3 7.9 21.25 12C19.3 16.1 16.15 18.15 12 18.15C7.85 18.15 4.7 16.1 2.75 12Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 14.65C13.4636 14.65 14.65 13.4636 14.65 12C14.65 10.5364 13.4636 9.35 12 9.35C10.5364 9.35 9.35 10.5364 9.35 12C9.35 13.4636 10.5364 14.65 12 14.65Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {!visible ? (
          <path
            d="M4.5 19.5L19.5 4.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        ) : null}
      </svg>
    </button>
  )
}

export function NdjcPillButton({
  children,
  selected,
  onClick,
  disabled,
  className,
  variant = 'default'
}: {
  children: React.ReactNode
  selected?: boolean
  onClick?: () => void
  disabled?: boolean
  className?: string
  variant?: 'default' | 'date'
}) {
  const dateVariant = variant === 'date'

  return (
    <button
      type="button"
      className={cx('ndjc-pill-button', selected && 'is-selected', dateVariant && 'is-date-pill', className)}
      style={{
        ...apkPillButtonStyle(selected, disabled),
        ...(dateVariant
          ? {
              minWidth: 76,
              height: 48,
              minHeight: 48,
              padding: '0 14px',
              borderRadius: 16,
              opacity: disabled ? 0.42 : 1
            }
          : null)
      }}
      disabled={disabled}
      onClick={() => {
        if (disabled) return
        onClick?.()
      }}
      aria-pressed={selected}
    >
      <span
        style={{
          minWidth: 0,
          display: dateVariant ? 'grid' : 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          justifyItems: dateVariant ? 'center' : undefined,
          gap: dateVariant ? 2 : undefined,
          height: '100%',
          lineHeight: dateVariant ? undefined : 1,
          transform: dateVariant ? 'none' : 'translateY(1px)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {children}
      </span>
    </button>
  )
}

export function NdjcPillBadge({
  children,
  selected,
  disabled,
  className,
  allowOverflow = false
}: {
  children: React.ReactNode
  selected?: boolean
  disabled?: boolean
  className?: string
  allowOverflow?: boolean
}) {
  return (
    <span
      className={cx('ndjc-pill-badge', selected && 'is-selected', className)}
      style={{
        ...apkPillButtonStyle(selected, disabled),
        maxWidth: allowOverflow ? '100%' : 'none',
        overflow: allowOverflow ? 'visible' : 'hidden',
        textOverflow: allowOverflow ? 'clip' : 'ellipsis',
        cursor: 'default',
        pointerEvents: 'none'
      }}
      aria-hidden="true"
    >
      <span
        style={{
          minWidth: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          lineHeight: 1,
          transform: 'translateY(1px)',
          overflow: allowOverflow ? 'visible' : 'hidden',
          textOverflow: allowOverflow ? 'clip' : 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {children}
      </span>
    </span>
  )
}

export function NdjcInlineTextTab({
  children,
  text,
  selected,
  onClick
}: {
  children?: React.ReactNode
  text?: string
  selected?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-inline-text-tab', selected && 'is-selected')}
      style={apkInlineTabStyle(selected)}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span
        style={{
          minWidth: 0,
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {text ?? children}
      </span>
    </button>
  )
}

export function NdjcToggleRow({
  label,
  labelNode,
  description,
  checked,
  onChange,
  onCheckedChange,
  enabled = true,
  labelColor
}: {
  label: string
  labelNode?: React.ReactNode
  description?: string
  checked: boolean
  onChange?: (value: boolean) => void
  onCheckedChange?: (value: boolean) => void
  enabled?: boolean
  labelColor?: string
}) {
  const nextChecked = !checked
  const handleChange = () => {
    if (!enabled) return
    onCheckedChange?.(nextChecked)
    onChange?.(nextChecked)
  }

  return (
    <label
      className={cx('ndjc-toggle-row', !enabled && 'is-disabled')}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        color: labelColor || APK_CORE_UI.toggleLabelColor,
        background: 'transparent',
        opacity: enabled ? 1 : APK_CORE_UI.toggleDisabledOpacity,
        cursor: enabled ? 'pointer' : 'not-allowed'
      }}
    >
      <span
        style={{
          minWidth: 0,
          display: 'grid',
          gap: description ? 3 : 0
        }}
      >
        {labelNode ? (
          labelNode
        ) : (
          <strong
            style={{
              color: labelColor || NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
              fontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.fontSize,
              lineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodyMedium.lineHeight,
              fontWeight: 500,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {label}
          </strong>
        )}

        {description ? (
          <em
            style={{
              color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
              fontSize: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontSize,
              lineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.lineHeight,
              fontStyle: 'normal',
              fontWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontWeight,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {description}
          </em>
        ) : null}
      </span>

      <button
        type="button"
        className={cx('ndjc-toggle-switch', checked && 'is-checked')}
        style={{
          position: 'relative',
          width: APK_CORE_UI.toggleWidth,
          minWidth: APK_CORE_UI.toggleWidth,
          height: APK_CORE_UI.toggleHeight,
          border: 0,
          borderRadius: 999,
          padding: 0,
          background: checked ? APK_CORE_UI.toggleCheckedTrackColor : APK_CORE_UI.toggleUncheckedTrackColor,
          boxShadow: 'none',
          transition: 'background 120ms ease',
          cursor: enabled ? 'pointer' : 'not-allowed'
        }}
        disabled={!enabled}
        onClick={handleChange}
        aria-pressed={checked}
        aria-label={label}
      >
        <span
          style={{
            position: 'absolute',
            top: APK_CORE_UI.toggleThumbInset,
            left: checked
              ? APK_CORE_UI.toggleWidth - APK_CORE_UI.toggleThumbSize - APK_CORE_UI.toggleThumbInset
              : APK_CORE_UI.toggleThumbInset,
            width: APK_CORE_UI.toggleThumbSize,
            height: APK_CORE_UI.toggleThumbSize,
            borderRadius: 999,
            background: checked ? APK_CORE_UI.toggleCheckedThumbColor : APK_CORE_UI.toggleUncheckedThumbColor,
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.22)',
            transition: 'left 120ms ease, background 120ms ease'
          }}
          aria-hidden="true"
        />
      </button>

      <input
        type="checkbox"
        checked={checked}
        disabled={!enabled}
        onChange={event => {
          onCheckedChange?.(event.target.checked)
          onChange?.(event.target.checked)
        }}
        style={apkVisuallyHiddenStyle}
      />
    </label>
  )
}
