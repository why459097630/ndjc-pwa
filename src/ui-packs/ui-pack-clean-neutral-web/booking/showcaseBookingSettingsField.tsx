'use client'

import React from 'react'
import type { BookingSettingsIssue } from '@/contracts/showcase-ui/booking'
import { APK_EDIT_ITEM_UI } from '../showcaseCommonComponents'

export function BookingSettingsField({ field, issue, children }: {
  field: BookingSettingsIssue['field']
  issue: BookingSettingsIssue | null
  children: React.ReactNode
}) {
  const invalid = issue?.field === field
  return <div data-booking-field={field} style={{ display: 'grid', minWidth: 0, gap: 4 }}>
    {children}
    {invalid && <span role="alert" style={{ color: APK_EDIT_ITEM_UI.error80,
      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize }}>{issue.message}</span>}
  </div>
}
