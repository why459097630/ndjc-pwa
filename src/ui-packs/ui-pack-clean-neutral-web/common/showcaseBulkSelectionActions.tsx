'use client'

import React from 'react'
import { NdjcTwoColumnGrid } from './showcaseLayout'
import { NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NDJC_TEXT_STYLES } from './showcaseTextConfig'

const colors = NDJC_GLOBAL_UI_TOKENS.colors

function BulkActionButton({ children, danger = false, disabled, onClick }: {
  children: React.ReactNode
  danger?: boolean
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
    onBlur={() => setPressed(false)}
    style={{
      ...NDJC_TEXT_STYLES.button,
      width: '100%', height: 40, minWidth: 0, borderRadius: 12,
      border: 0, boxSizing: 'border-box', boxShadow: 'none',
      background: disabled ? colors.controlDisabledSurface : danger
        ? (down ? colors.danger : colors.dangerSoft)
        : (down ? colors.border : colors.surfaceSoft),
      color: disabled ? colors.controlWeakText : danger
        ? (down ? colors.surface : colors.danger)
        : colors.textSecondary,
      cursor: disabled ? 'not-allowed' : 'pointer',
      touchAction: 'manipulation',
      transition: 'background 120ms ease, color 120ms ease'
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
    <BulkActionButton danger disabled={disabled} onClick={onDelete}>Delete {selectedCount}</BulkActionButton>
  </NdjcTwoColumnGrid>
}
