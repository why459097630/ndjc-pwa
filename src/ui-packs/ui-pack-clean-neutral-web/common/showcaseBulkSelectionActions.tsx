'use client'

import React from 'react'
import { NdjcTwoColumnGrid } from './showcaseLayout'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NDJC_TEXT_STYLES } from './showcaseTextConfig'

const colors = NDJC_GLOBAL_UI_TOKENS.colors
const buttonColors = {
  pressed: '#E2E8F0'
} as const

function BulkActionButton({ children, disabled, onClick }: {
  children: React.ReactNode
  disabled: boolean
  onClick: () => void
}) {
  const [pressed, setPressed] = React.useState(false)
  const down = pressed && !disabled
  return <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    onPointerDown={() => { if (!disabled) setPressed(true) }}
    onPointerUp={() => setPressed(false)}
    onPointerCancel={() => setPressed(false)}
    onPointerLeave={() => setPressed(false)}
    onKeyDown={event => { if (!disabled && (event.key === ' ' || event.key === 'Enter')) setPressed(true) }}
    onKeyUp={() => setPressed(false)}
    onBlur={() => setPressed(false)}
    style={{
      ...NDJC_TEXT_STYLES.button,
      width: '100%', height: 36, minWidth: 0, borderRadius: 10,
      border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${disabled ? buttonColors.pressed : APK_EDIT_ITEM_UI.fieldBorderColor}`,
      boxSizing: 'border-box', boxShadow: 'none',
      background: disabled ? buttonColors.pressed : down ? buttonColors.pressed : APK_EDIT_ITEM_UI.fieldBackground,
      color: disabled ? colors.disabledText : colors.bodyText,
      cursor: disabled ? 'not-allowed' : 'pointer',
      touchAction: 'manipulation',
      transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease'
    }}
  >{children}</button>
}

export function NdjcBulkSelectionActions({ selectedCount, onClear, onDelete, className }: {
  selectedCount: number
  onClear: () => void
  onDelete: () => void
  className?: string
}) {
  const disabled = selectedCount <= 0
  return <NdjcTwoColumnGrid className={className}>
    <BulkActionButton disabled={disabled} onClick={onClear}>Clear</BulkActionButton>
    <BulkActionButton disabled={disabled} onClick={onDelete}>Delete {selectedCount}</BulkActionButton>
  </NdjcTwoColumnGrid>
}
