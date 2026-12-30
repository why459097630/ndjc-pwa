'use client'

import React from 'react'
import { useBookingCalendarDates } from '../../../features/feature-showcase-web/booking/useBookingCalendarDates'
import { CalendarIcon, NdjcDatePicker } from '../common/showcaseDatePicker'
import { NdjcFilterIconButton } from '../showcaseCommonComponents'

export function BookingDateFilterPicker({ label, value, onChange, scope, filters, load, today, open: controlledOpen, onOpenChange }: {
  label: string
  value: string
  onChange: (value: string) => void
  scope: string
  filters: readonly string[]
  load: () => Promise<string[]>
  today?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [internalOpen, setInternalOpen] = React.useState(false)
  const open = controlledOpen ?? internalOpen
  const dates = useBookingCalendarDates(open, JSON.stringify([scope, ...filters]), load)
  return <NdjcDatePicker label={label} hideLabel iconOnly compact value={value} onChange={onChange}
    open={open} todayValue={today} onOpenChange={next => { setInternalOpen(next); onOpenChange?.(next) }}
    availability={{ status: dates.status, dates: dates.dates, onRetry: dates.retry }}
    renderTrigger={({ ref, open: expanded, show }) => <NdjcFilterIconButton buttonRef={ref} label={label}
      active={Boolean(value)} expanded={expanded} onClick={show} icon={<CalendarIcon />} />} />
}
