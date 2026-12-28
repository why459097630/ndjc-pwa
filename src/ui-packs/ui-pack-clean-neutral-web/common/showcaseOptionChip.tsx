'use client'

import React from 'react'
import { NDJC_TEXT } from './showcaseTextConfig'
import { cx, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'

const option = NDJC_GLOBAL_UI_TOKENS.optionChip

const labelStyle: React.CSSProperties = {
  minWidth: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  height: '100%',
  lineHeight: NDJC_TEXT.lineHeights.label,
  transform: 'translateY(1px)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
}

function optionChipStyle(selected: boolean, disabled: boolean, height: number, textColor?: string, selectedBackground?: string, fontWeight?: number): React.CSSProperties {
  const text = selected ? option.selectedText : textColor ?? option.unselectedText
  const background = selected ? selectedBackground ?? option.selectedBackground : option.unselectedBackground

  return {
    height,
    minHeight: height,
    flex: '0 0 auto',
    maxWidth: 'none',
    border: 0,
    borderRadius: option.radius,
    padding: '0 ' + option.paddingX + 'px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--ndjc-option-pressed-text, ' + text + ')',
    background: 'var(--ndjc-option-pressed-background, ' + background + ')',
    boxShadow: 'none',
    fontSize: NDJC_TEXT.sizes.small,
    lineHeight: NDJC_TEXT.lineHeights.small,
    fontWeight: fontWeight ?? (selected ? NDJC_TEXT.weights.medium : NDJC_TEXT.weights.regular),
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    opacity: disabled ? 0.55 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    boxSizing: 'border-box',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
    '--ndjc-pill-pressed-scale': String(option.pressedScale),
    '--ndjc-option-active-selected-background': selected && selectedBackground ? selectedBackground : undefined
  } as React.CSSProperties
}

export function NdjcOptionChip({
  children, selected = false, disabled = false, onClick, className, height = option.height, textColor, selectedBackground, fontWeight
}: {
  children: React.ReactNode
  selected?: boolean
  disabled?: boolean
  onClick?: () => void
  className?: string
  height?: number
  textColor?: string
  selectedBackground?: string
  fontWeight?: number
}) {
  return (
    <button
      type="button"
      className={cx('ndjc-pill-button', 'ndjc-option-chip', selected && 'is-selected', className)}
      style={optionChipStyle(selected, disabled, height, textColor, selectedBackground, fontWeight)}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span style={labelStyle}>{children}</span>
    </button>
  )
}

export function NdjcCategoryChip(props: React.ComponentProps<typeof NdjcOptionChip>) {
  return <NdjcOptionChip {...props} fontWeight={NDJC_TEXT.weights.medium} />
}

export function NdjcOptionTag({ children }: { children: React.ReactNode }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minHeight: option.height, padding: '0 ' + option.paddingX + 'px',
      borderRadius: option.radius, background: option.tagBackground, color: option.tagText,
      fontSize: NDJC_TEXT.sizes.small, lineHeight: NDJC_TEXT.lineHeights.small,
      fontWeight: NDJC_TEXT.weights.medium, boxSizing: 'border-box'
    }}>{children}</span>
  )
}
