'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import {
  APK_EDIT_ITEM_UI
} from './showcaseTokens'
export {
  APK_EDIT_ITEM_UI
} from './showcaseTokens'

import React from 'react'
import { createPortal } from 'react-dom'
import {
  APK_CORE_UI,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'
import { NdjcSpinner } from './showcaseLayout'

export function sortLabel(value: string): string {
  if (value === 'PriceAsc') return 'Low–High'
  if (value === 'PriceDesc') return 'High–Low'
  return 'Default'
}

const sheetHorizontalPaddingX = 50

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
  chipFontSize: NDJC_TEXT.sizes.small,
  chipLineHeight: NDJC_TEXT.lineHeights.small,
  chipTextWeight: NDJC_TEXT.weights.medium,

  sortItemHeight: 26,
  sortItemRadius: 999,
  sortItemOuterPaddingX: 2,
  sortItemPaddingX: 12,
  sortItemPaddingY: 5,
  sortSelectedColor: '#111111',
  sortUnselectedColor: 'rgba(0, 0, 0, 0.44)',
  sortTextSize: NDJC_TEXT.sizes.small,
  sortTextLineHeight: NDJC_TEXT.lineHeights.small,
  sortTextWeight: NDJC_TEXT.weights.medium,
  sortPressedScale: 0.985,

  rowEqualColumns: 4,
  rowHorizontalPadding: 0,
  activeRowPaddingY: 0,

  sheetBackdropColor: NDJC_UI_COLORS.sheetBackdrop,
  sheetMaxHeight: '86dvh',
  sheetRadius: '24px 24px 0 0',
  sheetDragHandleWrapHeight: 24,
  sheetDragHandleWidth: 36,
  sheetDragHandleHeight: 4,
  sheetDragHandleRadius: 999,
  sheetDragHandleColor: NDJC_UI_COLORS.sheetHandle,
  sheetDragDismissThreshold: 72,
  // Bottom sheets retain their own inset independently of page gutters.
  sheetHeaderPaddingX: sheetHorizontalPaddingX,
  sheetHeaderPaddingTop: NDJC_GLOBAL_UI_TOKENS.admin.spacer8,
  sheetHeaderPaddingBottom: NDJC_GLOBAL_UI_TOKENS.admin.spacer8,
  sheetTitleSize: NDJC_GLOBAL_UI_TOKENS.typography.titleMedium.fontSize,
  sheetTitleLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.titleMedium.lineHeight,
  sheetTitleWeight: NDJC_TEXT.weights.bold,
  sheetSubtitleSize: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontSize,
  sheetSubtitleLineHeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.lineHeight,
  sheetSubtitleWeight: NDJC_GLOBAL_UI_TOKENS.typography.bodySmall.fontWeight,
  sheetDividerColor: 'transparent',
  sheetContentPaddingX: sheetHorizontalPaddingX,
  sheetContentPaddingTop: NDJC_GLOBAL_UI_TOKENS.rhythm.fieldToHelper,
  sheetContentPaddingBottom: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,
  sheetActionPaddingX: sheetHorizontalPaddingX,
  sheetActionPaddingBottom: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom,

  pagePaddingX: NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX,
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
    fontWeight: selected ? NDJC_TEXT.weights.bold : APK_FILTER_UI.sortTextWeight,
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
  background: NDJC_UI_COLORS.sheetBackground,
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
  letterSpacing: NDJC_TEXT.letterSpacing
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
  color: NDJC_UI_COLORS.titleText,
  background: 'transparent',
  boxShadow: 'none',
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.medium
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

function ndjcActionButtonPressStyle(pressed: boolean, darken = true): React.CSSProperties {
  return {
    transform: pressed ? `scale(${NDJC_GLOBAL_UI_TOKENS.motion.pressScale})` : 'scale(1)',
    transformOrigin: 'center center',
    ...(pressed ? {
      boxShadow: 'none',
      filter: darken ? 'brightness(0.94)' : undefined
    } : {}),
    transition: `transform ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, filter ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`
  }
}

const NDJC_PRIMARY_ACTION_GRADIENT = 'linear-gradient(90deg, #ad46ff 0%, #e12afb 50%, #f6339a 100%)'

function ndjcDisabledActionStyle(): React.CSSProperties {
  return {
    background: APK_EDIT_ITEM_UI.submitButtonDisabledBg,
    color: APK_EDIT_ITEM_UI.submitButtonDisabledText,
    border: 0,
    boxShadow: 'none',
    opacity: 1,
    filter: 'none',
    transform: 'scale(1)',
    transition: 'none',
    cursor: 'not-allowed'
  }
}

export function NdjcPrimaryActionButton({
  children,
  onClick,
  disabled,
  isLoading = false,
  type = 'button',
  className,
  gradient = false
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  isLoading?: boolean
  type?: 'button' | 'submit'
  className?: string
  gradient?: boolean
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
      onKeyDown={event => {
        if (!blocked && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
      }}
      onKeyUp={releasePressState}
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
          ? gradient
            ? NDJC_PRIMARY_ACTION_GRADIENT
            : isPressed
              ? NDJC_GLOBAL_UI_TOKENS.colors.brandStrongPressed
              : NDJC_GLOBAL_UI_TOKENS.colors.brandStrong
          : APK_EDIT_ITEM_UI.submitButtonDisabledBg,
        boxShadow: enabled && !isPressed ? APK_EDIT_ITEM_UI.submitButtonShadow : 'none',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        outline: 'none',
        appearance: 'none',
        WebkitAppearance: 'none',
        ...ndjcActionButtonPressStyle(isPressed, gradient),
        opacity: 1,
        cursor: enabled ? 'pointer' : 'not-allowed',
        WebkitTapHighlightColor: 'transparent',
        userSelect: 'none',
        touchAction: 'manipulation',
        ...NDJC_TEXT_STYLES.button,
        ...(!enabled ? ndjcDisabledActionStyle() : {})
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
              lineHeight: APK_EDIT_ITEM_UI.submitButtonLineHeight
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
            lineHeight: APK_EDIT_ITEM_UI.submitButtonLineHeight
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
    lineHeight: NDJC_TEXT.lineHeights.small,
    fontWeight: selected ? NDJC_TEXT.weights.bold : NDJC_TEXT.weights.medium,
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
    fontSize: NDJC_TEXT.sizes.label,
    lineHeight: NDJC_TEXT.lineHeights.label,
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
      onClick={onClick} style={{ ...NDJC_TEXT_STYLES.button }}
    >
      {children}
    </button>
  )
}

export function ndjcFieldControlStyle(isFocused: boolean, isError: boolean, disabled: boolean): React.CSSProperties {
  const borderColor = isError ? APK_EDIT_ITEM_UI.fieldErrorBorderColor : isFocused
    ? APK_EDIT_ITEM_UI.fieldFocusBorderColor : disabled ? NDJC_GLOBAL_UI_TOKENS.colors.divider : APK_EDIT_ITEM_UI.fieldBorderColor
  return {
    width: '100%', maxWidth: '100%', minWidth: 0, minHeight: APK_EDIT_ITEM_UI.fieldMinHeight,
    boxSizing: 'border-box', borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
    border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${borderColor}`,
    background: isFocused ? APK_EDIT_ITEM_UI.fieldFocusedBackground : APK_EDIT_ITEM_UI.fieldBackground,
    padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
    display: 'grid', alignItems: 'center', overflow: 'hidden',
    transition: `border-color ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, box-shadow ${NDJC_GLOBAL_UI_TOKENS.motion.fast}, background ${NDJC_GLOBAL_UI_TOKENS.motion.fast}`,
    boxShadow: isError ? APK_EDIT_ITEM_UI.fieldErrorShadow : isFocused ? APK_EDIT_ITEM_UI.fieldFocusShadow : 'none'
  }
}

export function NdjcTextField({
  value,
  onChange,
  placeholder,
  label,
  hideLabel = false,
  type = 'text',
  multiline = false,
  disabled = false,
  isError = false,
  required = false,
  className,
  leadingIcon,
  trailingIcon,
  singleLine,
  minLines = 1,
  fillContentWidth = true,
  fieldMinHeightOverride,
  fieldHeightOverride,
  inputMode,
  autoComplete,
  maxLength, min, max, step, textareaRef, nativeClassName, compactMultiline = false
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
  hideLabel?: boolean
  type?: string
  multiline?: boolean
  disabled?: boolean
  isError?: boolean
  required?: boolean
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
  maxLength?: number
  min?: number | string
  max?: number | string
  step?: number | string
  textareaRef?: React.Ref<HTMLTextAreaElement>
  nativeClassName?: string
  compactMultiline?: boolean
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
    ? Math.max(24, fieldHeightOverride)
    : isMultiline ? null : APK_EDIT_ITEM_UI.fieldSingleLineHeight

  const shellStyle: React.CSSProperties = {
    width: fillContentWidth ? '100%' : 'auto',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    display: 'grid',
    gap: hasLabel && !hideLabel ? 7 : 0,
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
    ...ndjcFieldControlStyle(isFocused, isError, disabled),
    width: fillContentWidth ? '100%' : 'auto',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: fieldFixedHeight ?? fieldMinHeight,
    height: fieldFixedHeight ?? undefined,
    maxHeight: fieldFixedHeight ?? undefined,
    ...(isMultiline && compactMultiline
      ? { padding: `${APK_EDIT_ITEM_UI.fieldCompactMultilinePaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px` }
      : fieldFixedHeight !== null && fieldFixedHeight < APK_EDIT_ITEM_UI.fieldMinHeight
        ? { padding: '0 14px' }
        : {}),
    boxSizing: 'border-box',
    display: 'grid',
    gridTemplateColumns: inputShellColumns,
    columnGap: leadingIcon || trailingIcon ? 8 : 0,
    alignItems: isMultiline ? 'start' : 'center',
  }

  const nativeFieldFixedHeight = fieldFixedHeight && isMultiline
    ? Math.max(24, fieldFixedHeight - APK_EDIT_ITEM_UI.fieldPaddingY * 2)
    : null

  const nativeFieldStyle: React.CSSProperties = {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    minHeight: isMultiline && !compactMultiline ? Math.max(72, fieldMinHeight - APK_EDIT_ITEM_UI.fieldPaddingY * 2) : 24,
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
    ...NDJC_TEXT_STYLES.input,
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
    lineHeight: NDJC_TEXT.lineHeights.label
  }

  return (
    <label
      className={cx('ndjc-field-shell', 'ndjc-modern-field-shell', disabled && 'is-disabled', isError && 'is-error', className)}
      style={{ ...(shellStyle), ...NDJC_TEXT_STYLES.fieldLabel }}
    >
      {hasLabel ? (
        <span className="ndjc-field-label ndjc-modern-field-label" style={hideLabel ? {
          position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
          overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap'
        } : labelStyle}>
          {cleanLabel}{required && <span aria-hidden="true"> *</span>}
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
            ref={textareaRef}
            className={cx('ndjc-text-field ndjc-textarea ndjc-modern-textarea', nativeClassName)}
            style={{ ...(nativeFieldStyle), ...NDJC_TEXT_STYLES.input }}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            required={required}
            aria-invalid={isError}
            autoComplete={autoComplete}
            maxLength={maxLength}
            rows={Math.max(1, minLines)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={event => onChange(event.target.value)}
          />
        ) : (
          <input
            className={cx('ndjc-text-field ndjc-modern-input', nativeClassName)}
            style={nativeFieldStyle}
            value={value}
            type={type}
            inputMode={inputMode}
            placeholder={placeholder}
            disabled={disabled}
            required={required}
            aria-invalid={isError}
            autoComplete={autoComplete}
            maxLength={maxLength}
            min={min}
            max={max}
            step={step}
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

export function NdjcSelectField({ label, hideLabel = false, value, onChange, disabled = false, compact = false, fieldHeightOverride, isError = false, required = false, children }: {
  label: string
  hideLabel?: boolean
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  compact?: boolean
  fieldHeightOverride?: number
  isError?: boolean
  required?: boolean
  children: React.ReactNode
}) {
  const options: { value: string; disabled: boolean; content: React.ReactNode }[] = []
  function collect(nodes: React.ReactNode) {
    React.Children.forEach(nodes, node => {
      if (!React.isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(node)) return
      if (node.type === React.Fragment) { collect(node.props.children); return }
      if (node.type === 'option') options.push({
        value: String(node.props.value ?? node.props.children ?? ''),
        disabled: Boolean(node.props.disabled), content: node.props.children
      })
    })
  }
  collect(children)
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(0)
  const [position, setPosition] = React.useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const direction = React.useRef<'above' | 'below' | null>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const id = React.useId()
  const selected = options.findIndex(option => option.value === value)
  const close = () => { setOpen(false); setPosition(null) }
  function show() {
    if (disabled || !trigger.current) return
    direction.current = null
    setActive(selected >= 0 && !options[selected].disabled ? selected : Math.max(0, options.findIndex(option => !option.disabled)))
    setOpen(true)
  }
  function choose(index: number) {
    const option = options[index]
    if (!option || option.disabled) return
    onChange(option.value)
    close()
    trigger.current?.focus({ preventScroll: true })
  }
  React.useLayoutEffect(() => {
    if (!open) return
    let frame = 0
    function align() {
      frame = 0
      const field = trigger.current
      if (!field) return
      const rect = field.getBoundingClientRect()
      const margin = 8
      const gap = 6
      const viewportHeight = window.innerHeight
      let visibleTop = 0
      let visibleBottom = viewportHeight
      for (let parent = field.parentElement; parent; parent = parent.parentElement) {
        if (!/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowY)) continue
        const bounds = parent.getBoundingClientRect()
        visibleTop = Math.max(visibleTop, bounds.top)
        visibleBottom = Math.min(visibleBottom, bounds.bottom)
      }
      if (rect.bottom <= visibleTop || rect.top >= visibleBottom) {
        setOpen(false)
        setPosition(null)
        return
      }
      const width = Math.min(rect.width, Math.max(0, window.innerWidth - margin * 2))
      const desired = Math.min(260, Math.max(40, options.length * 40 + 8))
      const below = viewportHeight - rect.bottom - margin - gap
      const above = rect.top - margin - gap
      if (!direction.current) direction.current = below < desired && above > below ? 'above' : 'below'
      const isAbove = direction.current === 'above'
      const available = isAbove ? above : below
      if (available < 30) {
        setOpen(false)
        setPosition(null)
        return
      }
      const next: { left: number; top?: number; bottom?: number; width: number; maxHeight: number } = {
        left: Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin)),
        ...(isAbove ? { bottom: viewportHeight - rect.top + gap } : { top: rect.bottom + gap }),
        width, maxHeight: Math.min(desired, available)
      }
      setPosition(previous => previous && previous.left === next.left && previous.top === next.top &&
        previous.bottom === next.bottom && previous.width === next.width && previous.maxHeight === next.maxHeight
        ? previous : next)
    }
    function schedule(event: Event) {
      if (event.target instanceof Node && panel.current?.contains(event.target)) return
      if (!frame) frame = window.requestAnimationFrame(align)
    }
    align()
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
    }
  }, [open, options.length])
  React.useEffect(() => { if (disabled && open) { setOpen(false); setPosition(null) } }, [disabled, open])
  React.useEffect(() => {
    if (!open) return
    function handleOutside(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && !trigger.current?.contains(target) && !panel.current?.contains(target)) {
        setOpen(false)
        setPosition(null)
      }
    }
    document.addEventListener('pointerdown', handleOutside, true)
    return () => document.removeEventListener('pointerdown', handleOutside, true)
  }, [open])
  React.useEffect(() => {
    if (!open || !position) return
    const list = panel.current?.querySelector<HTMLElement>('[role=\"listbox\"]')
    const item = list?.querySelectorAll<HTMLElement>('[role="option"]')[active]
    if (!list || !item) return
    const bounds = list.getBoundingClientRect()
    const itemBounds = item.getBoundingClientRect()
    if (itemBounds.top < bounds.top) list.scrollTop -= bounds.top - itemBounds.top
    else if (itemBounds.bottom > bounds.bottom) list.scrollTop += itemBounds.bottom - bounds.bottom
  }, [open, active, Boolean(position)])
  function move(direction: number, from = active) {
    for (let step = 1; step <= options.length; step++) {
      const next = (from + direction * step + options.length * 2) % options.length
      if (!options[next].disabled) { setActive(next); return }
    }
  }
  return <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: hideLabel ? 0 : 7 }}>
    {!hideLabel && <label htmlFor={id} style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
  ...NDJC_TEXT_STYLES.fieldLabel
}}>{label}{required && <span aria-hidden="true"> *</span>}</label>}
    <button id={id} ref={trigger} type="button" role="combobox" aria-label={label} aria-expanded={open}
      data-value={value} aria-invalid={isError || undefined} aria-required={required || undefined} aria-controls={open ? id + '-list' : undefined} aria-haspopup="listbox"
      aria-activedescendant={open ? id + '-option-' + active : undefined} disabled={disabled}
      onClick={() => open ? close() : show()}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close() }
        else if (event.key === 'Tab') close()
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          if (!open) show()
          else move(event.key === 'ArrowDown' ? 1 : -1)
        } else if (event.key === 'Home' || event.key === 'End') {
          if (!open) return
          event.preventDefault()
          const available = options.map((option, index) => option.disabled ? -1 : index).filter(index => index >= 0)
          setActive(event.key === 'Home' ? available[0] ?? 0 : available[available.length - 1] ?? 0)
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (open) choose(active)
          else show()
        }
      }}
      style={{ ...ndjcFieldControlStyle(open, isError, disabled), display: 'flex', justifyContent: 'space-between',
        height: fieldHeightOverride ?? APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        minHeight: fieldHeightOverride ?? APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        padding: compact || fieldHeightOverride !== undefined ? '0 12px' : '0 14px',
        ...(!isError && !disabled ? { borderColor: NDJC_UI_COLORS.border } : {}),
        gap: 12, textAlign: 'left', fontFamily: 'inherit', ...NDJC_TEXT_STYLES.input,
        color: disabled ? NDJC_UI_COLORS.disabledText : NDJC_UI_COLORS.titleText, cursor: disabled ? 'default' : 'pointer' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{options[selected]?.content ?? 'Select'}</span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
        style={{ flexShrink: 0, color: disabled ? NDJC_UI_COLORS.disabledText : NDJC_UI_COLORS.mutedControlText }}>
        <path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} />
      </svg>
    </button>
    {open && position && createPortal(<div ref={panel}
      style={{ position: 'fixed', left: position.left, top: position.top, bottom: position.bottom, width: position.width,
        maxHeight: position.maxHeight, boxSizing: 'border-box', padding: 4, zIndex: 1000010,
        overflow: 'hidden', background: NDJC_UI_COLORS.sheetBackground,
        borderRadius: APK_EDIT_ITEM_UI.fieldRadius, border: `1px solid ${NDJC_UI_COLORS.border}`,
        boxShadow: '0 8px 24px rgba(0,0,0,0.14)' }}>
      <div id={id + '-list'} role="listbox" aria-label={label} onMouseDown={event => event.preventDefault()}
        style={{ maxHeight: Math.max(30, position.maxHeight - 10), overflowY: 'auto', borderRadius: 10 }}>
        {options.map((option, index) => <div key={option.value} id={id + '-option-' + index}
          role="option" aria-selected={index === selected} aria-disabled={option.disabled || undefined}
          data-value={option.value} data-index={index}
          onMouseEnter={() => { if (!option.disabled) setActive(index) }}
          onClick={() => choose(index)}
          style={{ height: APK_EDIT_ITEM_UI.fieldSingleLineHeight, minHeight: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
            padding: '0 12px', boxSizing: 'border-box', display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', gap: 8, borderRadius: APK_EDIT_ITEM_UI.fieldRadius, fontSize: NDJC_TEXT.sizes.body,
            color: index === selected ? NDJC_UI_COLORS.cardBackground
              : option.disabled ? NDJC_UI_COLORS.disabledText : NDJC_UI_COLORS.titleText,
            background: index === selected ? NDJC_UI_COLORS.accent
              : index === active && !option.disabled ? NDJC_UI_COLORS.pageBackground : 'transparent',
            opacity: option.disabled && index === selected ? 0.65 : 1,
            fontWeight: index === selected ? NDJC_TEXT.weights.medium : NDJC_TEXT.weights.regular, cursor: option.disabled ? 'default' : 'pointer' }}>
          {option.content}{index === selected && <span aria-hidden="true"
            style={{ color: NDJC_UI_COLORS.cardBackground }}>✓</span>}
        </div>)}
      </div>
    </div>, document.body)}
  </div>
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
  variant = 'default',
  height
}: {
  children: React.ReactNode
  selected?: boolean
  onClick?: () => void
  disabled?: boolean
  className?: string
  variant?: 'default' | 'date'
  height?: number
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
          : null),
        ...(height !== undefined ? { height, minHeight: height } : {})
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
  allowOverflow = false,
  tone,
  style
}: {
  children: React.ReactNode
  selected?: boolean
  disabled?: boolean
  className?: string
  allowOverflow?: boolean
  tone?: 'positive' | 'outline'
  style?: React.CSSProperties
}) {
  return (
    <span
      className={cx('ndjc-pill-badge', selected && 'is-selected', tone && `ndjc-pill-badge--${tone}`, className)}
      style={{
        ...apkPillButtonStyle(selected, disabled),
        ...(tone ? {
          color: tone === 'positive' ? NDJC_GLOBAL_UI_TOKENS.colors.success : NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
          background: tone === 'positive' ? NDJC_GLOBAL_UI_TOKENS.colors.successSoft : 'transparent',
          border: `1px solid ${tone === 'positive' ? 'transparent' : NDJC_GLOBAL_UI_TOKENS.colors.textMuted}`,
          minWidth: 0, flex: '0 1 auto'
        } : {}),
        maxWidth: tone || allowOverflow ? '100%' : 'none',
        overflow: allowOverflow ? 'visible' : 'hidden',
        textOverflow: allowOverflow ? 'clip' : 'ellipsis',
        cursor: 'default',
        pointerEvents: 'none',
        ...style
      }}
      aria-hidden={tone || style ? undefined : true}
      title={tone && typeof children === 'string' ? children : undefined}
    >
      <span
        style={{
          minWidth: 0,
          display: tone ? 'block' : 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: tone ? 'auto' : '100%',
          maxWidth: '100%',
          lineHeight: NDJC_TEXT.lineHeights.label,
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
  wrapLabel = false,
  labelColor
}: {
  label: string
  labelNode?: React.ReactNode
  description?: string
  checked: boolean
  onChange?: (value: boolean) => void
  onCheckedChange?: (value: boolean) => void
  enabled?: boolean
  wrapLabel?: boolean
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
        WebkitTapHighlightColor: 'transparent',
        WebkitUserSelect: 'none',
        userSelect: 'none',
        touchAction: 'manipulation',
        cursor: enabled ? 'pointer' : 'not-allowed',
        ...NDJC_TEXT_STYLES.fieldLabel
      }}
    >
      <span
        style={{
          minWidth: 0,
          display: 'grid',
          opacity: enabled ? 1 : APK_CORE_UI.toggleDisabledOpacity,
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
              fontWeight: NDJC_TEXT.weights.medium,
              overflow: wrapLabel ? 'visible' : 'hidden',
              textOverflow: wrapLabel ? 'clip' : 'ellipsis',
              whiteSpace: wrapLabel ? 'normal' : 'nowrap',
              overflowWrap: wrapLabel ? 'anywhere' : undefined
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
          flexShrink: wrapLabel ? 0 : undefined,
          height: APK_CORE_UI.toggleHeight,
          border: 0,
          borderRadius: 999,
          padding: 0,
          background: !enabled ? APK_CORE_UI.toggleDisabledTrackColor
            : checked ? APK_CORE_UI.toggleCheckedTrackColor : APK_CORE_UI.toggleUncheckedTrackColor,
          boxShadow: enabled && !checked ? `inset 0 0 0 1px ${APK_CORE_UI.toggleUncheckedBorderColor}` : 'none',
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

export const NDJC_ADMIN_TOOL_UI = {
  emphasis: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
  actionGradient: NDJC_PRIMARY_ACTION_GRADIENT,
  weakText: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
  disabledBg: NDJC_GLOBAL_UI_TOKENS.colors.controlDisabledSurface,
  white: NDJC_GLOBAL_UI_TOKENS.colors.surface,
  segmentedOuterRadius: APK_EDIT_ITEM_UI.fieldRadius,
  segmentedInnerRadius: 14,
  segmentedInnerHeight: 28,
  bulkActionHeight: 40,
  bulkActionRadius: 20,
  actionButtonRadius: 20,
  actionButtonHeight: 40
} as const

export function apkAdminActionButtonStyle(
  active?: boolean,
  disabled?: boolean,
  fullWidth?: boolean,
  pressed = false
): React.CSSProperties {
  const enabled = Boolean(active) && !disabled

  return {
    width: fullWidth ? '100%' : undefined,
    minWidth: 0,
    height: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
    minHeight: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
    border: 0,
    borderRadius: NDJC_ADMIN_TOOL_UI.actionButtonRadius,
    padding: '0 14px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: enabled ? NDJC_ADMIN_TOOL_UI.white : NDJC_ADMIN_TOOL_UI.weakText,
    background: enabled ? NDJC_ADMIN_TOOL_UI.emphasis : NDJC_ADMIN_TOOL_UI.disabledBg,
    boxShadow: 'none',
    filter: enabled && pressed ? 'brightness(0.94)' : undefined,
    fontSize: NDJC_TEXT.sizes.label,
    lineHeight: NDJC_TEXT.lineHeights.label,
    fontWeight: NDJC_TEXT.weights.medium,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    opacity: 1,
    cursor: enabled ? 'pointer' : 'not-allowed',
    boxSizing: 'border-box',
    appearance: 'none',
    WebkitAppearance: 'none',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
    transform: enabled && pressed ? 'scale(0.98)' : 'scale(1)',
    transition: 'background 140ms ease, color 140ms ease, transform 120ms ease'
  }
}

export function apkControlPillButtonStyle(
  active?: boolean,
  disabled?: boolean,
  tone: 'normal' | 'accent' | 'subtle' | 'adminAction' | 'adminSecondary' | 'brandAction' | 'text' = 'normal',
  fullWidth = false,
  pressed = false
): React.CSSProperties {
  const selected = Boolean(active)

  if (tone === 'brandAction') {
    return {
      ...apkAdminActionButtonStyle(true, disabled, fullWidth, pressed),
      ...(!disabled ? { background: NDJC_UI_COLORS.accent } : {})
    }
  }

  if (tone === 'adminAction') {
    return {
      ...apkAdminActionButtonStyle(selected, disabled, fullWidth, pressed),
      ...(selected && !disabled ? {
        background: NDJC_ADMIN_TOOL_UI.actionGradient,
        boxShadow: 'none'
      } : {})
    }
  }

  if (tone === 'adminSecondary') {
    return {
      ...apkAdminActionButtonStyle(true, disabled, fullWidth, pressed),
      height: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
      minHeight: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
      borderRadius: NDJC_ADMIN_TOOL_UI.actionButtonRadius,
      border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${disabled ? '#E2E8F0' : APK_EDIT_ITEM_UI.fieldBorderColor}`,
      background: disabled || pressed ? '#E2E8F0' : APK_EDIT_ITEM_UI.fieldBackground,
      color: disabled ? NDJC_GLOBAL_UI_TOKENS.colors.disabledText : NDJC_GLOBAL_UI_TOKENS.colors.bodyText,
      filter: undefined
    }
  }

  const normal = {
    bg: selected ? APK_CORE_UI.brand : APK_CORE_UI.chipUnselectedBg,
    border: selected ? APK_CORE_UI.brand : APK_CORE_UI.border,
    text: selected ? APK_CORE_UI.white : APK_CORE_UI.black,
    borderWidth: selected ? 0 : APK_CORE_UI.controlPillBorderWidth
  }

  const accent = {
    bg: selected ? APK_CORE_UI.brand : APK_CORE_UI.transparent,
    border: selected ? APK_CORE_UI.brand : APK_CORE_UI.chipAccentBorder,
    text: selected ? APK_CORE_UI.white : APK_CORE_UI.brand,
    borderWidth: selected ? 0 : APK_CORE_UI.controlPillBorderWidth
  }

  const subtle = {
    bg: selected ? APK_CORE_UI.brand : APK_CORE_UI.transparent,
    border: selected ? APK_CORE_UI.brand : APK_CORE_UI.chipSubtleBorder,
    text: selected ? APK_CORE_UI.white : APK_CORE_UI.chipSubtleText,
    borderWidth: selected ? 0 : APK_CORE_UI.controlPillBorderWidth
  }

  const palette = tone === 'text' ? { ...subtle, borderWidth: 0 }
    : tone === 'accent' ? accent : tone === 'subtle' ? subtle : normal

  return {
    width: fullWidth ? '100%' : undefined,
    minHeight: APK_CORE_UI.pillHeight,
    border: `${palette.borderWidth}px solid ${palette.border}`,
    borderRadius: APK_CORE_UI.pillRadius,
    padding: `${APK_CORE_UI.controlPillPaddingY}px ${APK_CORE_UI.controlPillPaddingX}px`,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: palette.text,
    background: palette.bg,
    boxShadow: 'none',
    fontSize: APK_CORE_UI.pillFontSize,
    lineHeight: NDJC_TEXT.lineHeights.small,
    fontWeight: NDJC_TEXT.weights.medium,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer'
  }
}

export function NdjcControlPillButton({
  children,
  className,
  selected,
  active,
  onClick,
  disabled,
  isLoading = false,
  tone = 'normal',
  fullWidth = false,
  shape
}: {
  children: React.ReactNode
  className?: string
  selected?: boolean
  active?: boolean
  onClick?: () => void
  disabled?: boolean
  isLoading?: boolean
  tone?: 'normal' | 'accent' | 'subtle' | 'adminAction' | 'adminSecondary' | 'brandAction' | 'text'
  fullWidth?: boolean
  shape?: 'adminAction' | 'bulkAction' | 'compact' | 'submit'
}) {
  const isActive = active ?? selected ?? false
  const blocked = Boolean(disabled || isLoading)
  const [pressed, setPressed] = React.useState(false)

  return (
    <button
      type="button"
      className={cx('ndjc-control-pill-button', isActive && 'is-selected', className)}
      style={{
        ...apkControlPillButtonStyle(isActive, blocked, tone, fullWidth),
        ...(shape === 'submit' ? {
          height: APK_EDIT_ITEM_UI.submitButtonHeight,
          minHeight: APK_EDIT_ITEM_UI.submitButtonHeight,
          borderRadius: APK_EDIT_ITEM_UI.submitButtonRadius,
          boxSizing: 'border-box'
        } : shape === 'adminAction' ? {
          height: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
          minHeight: NDJC_ADMIN_TOOL_UI.actionButtonHeight,
          borderRadius: NDJC_ADMIN_TOOL_UI.actionButtonRadius,
          boxSizing: 'border-box'
        } : shape === 'bulkAction' ? {
          height: NDJC_ADMIN_TOOL_UI.bulkActionHeight,
          minHeight: NDJC_ADMIN_TOOL_UI.bulkActionHeight,
          borderRadius: NDJC_ADMIN_TOOL_UI.bulkActionRadius,
          boxSizing: 'border-box'
        } : shape === 'compact' ? {
          height: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
          minHeight: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
          borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
          boxSizing: 'border-box'
        } : {}),
        ...ndjcActionButtonPressStyle(pressed && !blocked),
        ...NDJC_TEXT_STYLES.button,
        ...(blocked && (tone === 'adminAction' || tone === 'adminSecondary' || tone === 'brandAction' ||
          shape === 'adminAction' || shape === 'bulkAction' || shape === 'submit') ? ndjcDisabledActionStyle() : {})
      }}
      disabled={blocked}
      aria-busy={isLoading || undefined}
      onClick={() => { if (!blocked) onClick?.() }}
      onPointerDown={() => {
        if (!blocked) {
          setPressed(true)
        }
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onKeyDown={event => {
        if (!blocked && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
      }}
      onKeyUp={() => setPressed(false)}
      onBlur={() => setPressed(false)}
      aria-pressed={tone === 'adminAction' || tone === 'adminSecondary' || tone === 'brandAction' ? undefined : isActive}
    >
      {isLoading && <NdjcSpinner size={16} stroke={2}
        tone={isActive && tone !== 'adminAction' && tone !== 'adminSecondary' && tone !== 'brandAction' ? 'light' : 'primary'} />}
      <span
        style={{
          minWidth: 0,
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

export function NdjcTertiaryButton({
  children, fullWidth = false, isLoading = false, disabled = false, className,
  onPointerDown, onPointerUp, onPointerCancel, onPointerLeave, onKeyDown, onKeyUp, onBlur, ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> & {
  fullWidth?: boolean
  isLoading?: boolean
  disabled?: boolean
}) {
  const blocked = disabled || isLoading
  const [pressed, setPressed] = React.useState(false)
  React.useEffect(() => {
    if (blocked) setPressed(false)
  }, [blocked])
  const isPressed = pressed && !blocked
  return (
    <button
      {...props}
      type={props.type || 'button'}
      className={cx('ndjc-tertiary-button', className)}
      disabled={blocked}
      aria-busy={isLoading || undefined}
      onPointerDown={event => {
        if (!blocked && event.button === 0) setPressed(true)
        onPointerDown?.(event)
      }}
      onPointerUp={event => { setPressed(false); onPointerUp?.(event) }}
      onPointerCancel={event => { setPressed(false); onPointerCancel?.(event) }}
      onPointerLeave={event => { setPressed(false); onPointerLeave?.(event) }}
      onKeyDown={event => {
        if (!blocked && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
        onKeyDown?.(event)
      }}
      onKeyUp={event => { setPressed(false); onKeyUp?.(event) }}
      onBlur={event => { setPressed(false); onBlur?.(event) }}
      style={{
        width: fullWidth ? '100%' : undefined,
        height: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        minHeight: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
        border: `1px solid ${NDJC_UI_COLORS.border}`,
        background: NDJC_UI_COLORS.inputBackground,
        color: blocked ? NDJC_UI_COLORS.disabledText : NDJC_UI_COLORS.titleText,
        padding: '0 10px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        boxSizing: 'border-box',
        whiteSpace: 'nowrap',
        cursor: blocked ? 'not-allowed' : 'pointer',
        ...ndjcActionButtonPressStyle(isPressed),
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
        ...NDJC_TEXT_STYLES.button
      }}
    >
      {isLoading && <NdjcSpinner size={16} />}
      {children}
    </button>
  )
}

export function NdjcSecondaryButton({ tone = 'adminSecondary', ...props }: {
  tone?: 'normal' | 'adminSecondary'
  shape?: 'adminAction' | 'bulkAction' | 'compact' | 'submit'
  children: React.ReactNode
  className?: string
  onClick?: () => void
  disabled?: boolean
  isLoading?: boolean
  fullWidth?: boolean
}) {
  return <NdjcControlPillButton {...props} tone={tone} />
}

export function NdjcSelectionCheckbox({
  id,
  role,
  selected,
  checked,
  onClick,
  onCheckedChange,
  disabled = false,
  tone = 'neutral',
  label = 'Select'
}: {
  id?: string
  role?: 'checkbox'
  selected?: boolean
  checked?: boolean
  tone?: 'neutral' | 'brand'
  onClick?: () => void
  onCheckedChange?: (value: boolean) => void
  disabled?: boolean
  label?: string
}) {
  const isChecked = checked ?? selected ?? false
  const checkedColor = tone === 'brand' ? APK_CORE_UI.checkboxBrandCheckedColor : APK_CORE_UI.checkboxCheckedColor
  const uncheckedColor = tone === 'brand' ? APK_CORE_UI.checkboxBrandUncheckedColor : APK_CORE_UI.checkboxUncheckedColor
  const [pressed, setPressed] = React.useState(false)

  function handleClick(event: React.MouseEvent<HTMLButtonElement>): void {
    event.preventDefault()
    event.stopPropagation()
    onCheckedChange?.(!isChecked)
    onClick?.()
  }

  return (
    <button
      id={id}
      type="button"
      role={role}
      disabled={disabled}
      className={cx('ndjc-selection-checkbox', isChecked && 'is-selected')}
      style={{
        width: APK_CORE_UI.checkboxSize,
        height: APK_CORE_UI.checkboxSize,
        alignSelf: 'start',
        border: `${tone === 'brand' ? 1 : 1.5}px solid ${isChecked ? checkedColor : uncheckedColor}`,
        borderRadius: APK_CORE_UI.checkboxRadius,
        padding: 0,
        display: 'grid',
        placeItems: 'center',
        color: APK_CORE_UI.checkboxCheckmarkColor,
        background: isChecked ? checkedColor : APK_CORE_UI.transparent,
        boxShadow: 'none',
        transform: pressed ? `scale(${APK_CORE_UI.checkboxPressedScale})` : 'scale(1)',
        transition: 'transform 120ms ease',
        cursor: disabled ? 'default' : 'pointer',
        WebkitTapHighlightColor: 'transparent',
        touchAction: 'manipulation',
        ...NDJC_TEXT_STYLES.button
      }}
      onPointerDown={event => {
        event.stopPropagation()
        setPressed(true)
      }}
      onPointerUp={event => {
        event.stopPropagation()
        setPressed(false)
      }}
      onPointerCancel={event => {
        event.stopPropagation()
        setPressed(false)
      }}
      onPointerLeave={event => {
        event.stopPropagation()
        setPressed(false)
      }}
      onClick={handleClick}
      aria-label={label}
      aria-checked={role === 'checkbox' ? isChecked : undefined}
      aria-pressed={role === 'checkbox' ? undefined : isChecked}
    >
      {isChecked ? '✓' : ''}
    </button>
  )
}

export function NdjcIconButton({ type = 'button', style, ...props }: React.ComponentPropsWithoutRef<'button'>) {
  return <button {...props} type={type} style={{
    width: 40, height: 40, border: 0, borderRadius: 999, padding: 0,
    display: 'grid', placeItems: 'center', color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
    background: 'transparent', boxShadow: 'none', cursor: 'pointer', ...style
  }} />
}
