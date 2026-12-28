'use client'

import React from 'react'
import type { BookingSettingsIssue } from '@/contracts/showcase-ui/booking'
import { EditItemFieldBlock } from '../common/showcaseEditItem'

export function BookingSettingsField({ field, issue, children }: {
  field: BookingSettingsIssue['field']
  issue: BookingSettingsIssue | null
  children: React.ReactNode
}) {
  const invalid = issue?.field === field
  return <EditItemFieldBlock as="div" data-booking-field={field} style={{ gap: 4 }}
    error={invalid ? issue.message : undefined} errorRole="alert">
    {children}
  </EditItemFieldBlock>
}
