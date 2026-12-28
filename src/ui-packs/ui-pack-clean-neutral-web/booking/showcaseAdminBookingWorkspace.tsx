'use client'

import { NDJC_TEXT } from '../common/showcaseTextConfig'
import React from 'react'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import type { ShowcaseEmployee } from '@/contracts/showcase-ui/employees'
import { addCalendarDays, calendarWeekStart } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { AppointmentFilterRow } from '../common/showcaseBooking'
import { bookingStatusFilterText, bookingStatusStyle } from '../common/showcaseBookingStatusStyles'
import { isCalendarBookingStatus } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { type BookingCalendarMode } from './showcaseBookingCalendar'
import {
  NDJC_GLOBAL_UI_TOKENS, SortRow, SortNavEqualItem, NdjcSelectField, NdjcDatePicker,
  appointmentFilterDateLabel, appointmentHistoryDateLabel
} from '../showcaseCommonComponents'

export function AdminBookingWorkspace({ mode, onModeChange, date, today, onDateChange, employee,
  employees, employeeLoadError, state, actions, historyPickerOpen, onHistoryPickerOpenChange }: {
  mode: BookingCalendarMode
  onModeChange: (mode: BookingCalendarMode) => void
  date: string
  today: string
  onDateChange: (date: string) => void
  employee: string
  employees: ShowcaseEmployee[]
  employeeLoadError: boolean
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
  historyPickerOpen: boolean
  onHistoryPickerOpenChange: (open: boolean) => void
}) {
  const weekStart = calendarWeekStart(date)
  const thisWeek = calendarWeekStart(today)
  const dayOptions = Array.from(new Set([today, ...state.dateFilterOptions.filter(v => v !== 'All'), date])).sort()
  const listDate = state.historyDateFilter || state.selectedDateFilter
  const listDates = Array.from(new Set(['All', ...state.dateFilterOptions, ...(state.historyDateFilter ? [state.historyDateFilter] : [])]))
  const statusOrder = ['All', 'Pending', 'Confirmed', 'Completed', 'No-show', 'Cancelled', 'Cancelled by customer']
  const statusOptions = mode === 'list'
    ? statusOrder.filter(status => state.statusFilterOptions.includes(status))
    : state.statusFilterOptions.filter(status => status === 'All' || isCalendarBookingStatus(status))
  const labelStyle: React.CSSProperties = { width: 48, flex: '0 0 48px', fontSize: NDJC_TEXT.sizes.label, fontWeight: NDJC_TEXT.weights.medium,
    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }
  return <section style={{ display: 'grid', gap: 0, minWidth: 0 }}>
    <div style={{ display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr) 40px', alignItems: 'center',
      gap: 6, width: '100%', minHeight: 40 }}>
      <span style={labelStyle}>View</span>
      <div style={{ minWidth: 0, maxWidth: 240 }}>
        <SortRow columns={3} variant="segmented" ariaLabel="Appointment view" appearance="sort" compact>
          {(['list', 'day', 'week'] as const).map(value => <SortNavEqualItem key={value}
            text={value === 'list' ? 'List' : value === 'day' ? 'Day' : 'Week'}
            selected={mode === value} variant="segmented" compact onClick={() => onModeChange(value)} />)}
        </SortRow>
      </div>
      {mode === 'day' && <NdjcDatePicker label="Go to date" hideLabel iconOnly compact value={date} onChange={onDateChange} />}
      {mode === 'list' && <NdjcDatePicker label="Open calendar filter" hideLabel iconOnly compact value={state.historyDateFilter || ''}
        open={historyPickerOpen} onOpenChange={onHistoryPickerOpenChange}
        onChange={value => value ? actions.onHistoryDateSelected(value) : actions.onHistoryDateClear()} />}
    </div>
    {state.employeeBookingEnabled && <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 40 }}>
        <span style={labelStyle}>Staff</span>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <NdjcSelectField label="Filter by staff" hideLabel compact value={employee} onChange={actions.onEmployeeFilterChange}
            disabled={mode === 'week' && !employees.length}>
            {mode !== 'week' && <option value="all">All staff</option>}
            {mode === 'list' && <option value="unassigned">Unassigned</option>}
            {mode === 'week' && !employees.some(e => e.id === employee) && <option value="">Select staff</option>}
            {employees.filter(e => !e.archived).map(e =>
              <option key={e.id} value={e.id}>{e.name}{e.active ? '' : ' (inactive)'}</option>)}
          </NdjcSelectField>
        </div>
        {employeeLoadError && <span role="alert">Unable to load employees.</span>}
    </div>}
    {mode === 'list' ? <AppointmentFilterRow label="Date" rowHeight={40} pillHeight={24} options={listDates} selected={listDate}
      optionText={value => value === state.historyDateFilter ? appointmentHistoryDateLabel(value) : appointmentFilterDateLabel(value)}
      onSelected={value => value === state.historyDateFilter ? onHistoryPickerOpenChange(true) : actions.onDateFilterChange(value)} /> :
      mode === 'day' ? <AppointmentFilterRow label="Date" rowHeight={40} pillHeight={24} options={dayOptions} selected={date}
        optionText={appointmentFilterDateLabel} onSelected={onDateChange} /> :
      <AppointmentFilterRow label="Week" rowHeight={40} pillHeight={24} options={['Last week', 'This week', 'Next week']}
        selected={weekStart === thisWeek ? 'This week' : ''}
        onSelected={value => onDateChange(value === 'This week' ? thisWeek : addCalendarDays(weekStart, value === 'Last week' ? -7 : 7))} />}
    <AppointmentFilterRow label="Status" rowHeight={40} pillHeight={24} options={statusOptions} selected={state.selectedStatusFilter}
      optionText={bookingStatusFilterText} optionColor={status => status === 'All'
        ? undefined : bookingStatusStyle(status).text}
      optionSelectedBackground={status => status === 'Pending' || status === 'Confirmed' || status === 'Completed'
        ? bookingStatusStyle(status).text : undefined}
      optionFontWeight={status => status === 'Pending' || status === 'Confirmed' || status === 'Completed'
        ? NDJC_TEXT.weights.medium : undefined}
      onSelected={actions.onStatusFilterChange} />
    <AppointmentFilterRow label="Item" rowHeight={40} pillHeight={24} options={state.serviceFilterOptions} selected={state.selectedServiceFilter}
      onSelected={actions.onServiceFilterChange} />
  </section>
}
