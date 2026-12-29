'use client'

import React from 'react'
import { NdjcTwoColumnGrid } from './showcaseLayout'
import { NdjcSecondaryButton } from './showcaseControls'

export function NdjcBulkSelectionActions({ selectedCount, onClear, onDelete, className, deleteDisabled, deleteLabel }: {
  selectedCount: number
  onClear: () => void
  onDelete: () => void
  className?: string
  deleteDisabled?: boolean
  deleteLabel?: string
}) {
  const disabled = selectedCount <= 0
  return <NdjcTwoColumnGrid className={className}>
    <NdjcSecondaryButton fullWidth disabled={disabled} onClick={onClear}>Clear</NdjcSecondaryButton>
    <NdjcSecondaryButton fullWidth disabled={disabled || deleteDisabled} onClick={onDelete}>
      {deleteLabel ?? `Delete ${selectedCount}`}
    </NdjcSecondaryButton>
  </NdjcTwoColumnGrid>
}
