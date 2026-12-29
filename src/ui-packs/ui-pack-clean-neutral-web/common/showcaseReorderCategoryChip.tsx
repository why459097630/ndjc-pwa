'use client'

import React from 'react'
import { NdjcCategoryChip } from './showcaseOptionChip'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NDJC_TEXT } from './showcaseTextConfig'

export function NdjcReorderCategoryChip({
  name, selected, dragging, disabled, onSelect
}: {
  name: string
  selected: boolean
  dragging: boolean
  disabled: boolean
  onSelect: () => void
}) {
  return (
    <div
      data-reorder-key={name}
      style={{
        position: 'relative',
        zIndex: dragging ? 2 : 0,
        transform: dragging ? 'translate3d(0, var(--ndjc-reorder-offset-y, 0px), 0)' : undefined,
        willChange: dragging ? 'transform' : undefined,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none'
      }}
    >
      <NdjcCategoryChip
        height={44}
        selected={selected}
        disabled={disabled}
        onClick={onSelect}
        style={{
          width: '100%',
          justifyContent: 'flex-start',
          border: `1px solid ${selected ? 'transparent' : APK_EDIT_ITEM_UI.fieldBorderColor}`,
          background: selected
            ? 'var(--ndjc-option-pressed-background, ' + NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground + ')'
            : 'var(--ndjc-option-pressed-background, ' + APK_EDIT_ITEM_UI.fieldBackground + ')',
          fontSize: NDJC_TEXT.sizes.label,
          lineHeight: NDJC_TEXT.lineHeights.label,
          touchAction: 'auto',
          cursor: disabled ? 'not-allowed' : dragging ? 'grabbing' : 'grab',
          boxShadow: dragging ? '0 4px 12px rgba(15, 23, 42, 0.16)' : 'none'
        }}
      >
        {name}
      </NdjcCategoryChip>
    </div>
  )
}
