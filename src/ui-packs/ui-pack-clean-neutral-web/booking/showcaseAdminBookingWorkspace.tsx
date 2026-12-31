'use client'

import { NDJC_TEXT } from '../common/showcaseTextConfig'
import React from 'react'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import type { ShowcaseEmployee } from '@/contracts/showcase-ui/employees'
import { addCalendarDays, bookingWorkspaceDateOptions, calendarWeekStart } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { useBookingCalendarDates } from '../../../features/feature-showcase-web/booking/useBookingCalendarDates'
import { AppointmentFilterRow } from '../common/showcaseBooking'
import { bookingStatusFilterColor, bookingStatusFilterOptions, bookingStatusFilterSelectedBackground, bookingStatusFilterText } from '../common/showcaseBookingStatusStyles'
import { isCalendarBookingStatus } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { type BookingCalendarMode } from './showcaseBookingCalendar'
import { BookingDateFilterPicker } from './showcaseBookingDateFilterPicker'
import {
  NDJC_GLOBAL_UI_TOKENS, SortRow, SortNavEqualItem, NdjcSelectField,
  appointmentFilterDateLabel, appointmentHistoryDateLabel, NdjcPillButton
} from '../showcaseCommonComponents'

export function AdminBookingWorkspace({ mode, onModeChange, date, today, onDateChange, employee, alignBottom,
  employees, employeeLoadError, state, actions, historyPickerOpen, onHistoryPickerOpenChange }: {
  mode: BookingCalendarMode
  onModeChange: (mode: BookingCalendarMode) => void
  date: string
  today: string
  onDateChange: (date: string) => void
  employee: string
  alignBottom: boolean
  employees: ShowcaseEmployee[]
  employeeLoadError: boolean
  state: ShowcaseAdminAppointmentsUiState
  actions: ShowcaseAdminAppointmentsActions
  historyPickerOpen: boolean
  onHistoryPickerOpenChange: (open: boolean) => void
}) {
  const weekStart = calendarWeekStart(date)
  const thisWeek = calendarWeekStart(today)
  const listDate = state.historyDateFilter || state.selectedDateFilter
  const statusOptions = mode === 'list'
    ? bookingStatusFilterOptions(state.statusFilterOptions)
    : state.statusFilterOptions.filter(status => status === 'All' || isCalendarBookingStatus(status))
  const labelStyle: React.CSSProperties = { width: 48, flex: '0 0 48px', fontSize: NDJC_TEXT.sizes.label, fontWeight: NDJC_TEXT.weights.medium,
    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }
  const calendarOnly = mode === 'day'
  const calendarFilters = [state.selectedStatusFilter, state.selectedServiceFilter, state.selectedEmployeeFilter,
    calendarOnly ? 'calendar' : 'list']
  const dateResults = useBookingCalendarDates(mode !== 'week', JSON.stringify([actions.calendarDateScope, ...calendarFilters]),
    () => actions.onLoadCalendarDates(calendarOnly), actions.calendarDateCache)
  const listDates = bookingWorkspaceDateOptions(dateResults.dates, today, listDate, 'list')
  const dayOptions = bookingWorkspaceDateOptions(dateResults.dates, today, date, 'day')
  return <section style={{ display: 'grid', gap: mode === 'list' ? NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.filterRowGap : 0, minWidth: 0 }}>
    <div style={{ display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr) 48px', alignItems: 'center',
      gap: 6, width: '100%', minHeight: 40 }}>
      <span style={labelStyle}>View</span>
      <div style={{ minWidth: 0, maxWidth: 240 }}>
        <SortRow columns={3} variant="segmented" ariaLabel="Appointment view" appearance="sort" compact>
          {(['list', 'day', 'week'] as const).map(value => <SortNavEqualItem key={value}
            text={value === 'list' ? 'List' : value === 'day' ? 'Day' : 'Week'}
            selected={mode === value} variant="segmented" compact onClick={() => onModeChange(value)} />)}
        </SortRow>
      </div>
      {mode === 'day' && <BookingDateFilterPicker label="Go to date" value={date} onChange={value => onDateChange(value || today)}
        scope={actions.calendarDateScope} filters={calendarFilters} load={() => actions.onLoadCalendarDates(true)} cache={actions.calendarDateCache} today={today} />}
      {mode === 'list' && <BookingDateFilterPicker label="Open calendar filter" value={state.historyDateFilter || (state.selectedDateFilter === 'All' ? '' : state.selectedDateFilter)}
        open={historyPickerOpen} onOpenChange={onHistoryPickerOpenChange} scope={actions.calendarDateScope}
        filters={calendarFilters} load={() => actions.onLoadCalendarDates(false)} cache={actions.calendarDateCache} today={today}
        onChange={value => actions.onDateFilterChange(value || 'All')} />}
    </div>
    {state.employeeBookingEnabled && <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 40 }}>
        <span style={labelStyle}>Staff</span>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <NdjcSelectField label="Filter by staff" hideLabel compact fieldHeightOverride={36} value={employee} onChange={actions.onEmployeeFilterChange}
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
      alignBottom={alignBottom && !state.serviceFilterOptions.length && !statusOptions.length}
      optionText={value => value === state.historyDateFilter ? appointmentHistoryDateLabel(value) : appointmentFilterDateLabel(value)}
      onSelected={value => value === state.historyDateFilter ? onHistoryPickerOpenChange(true) : actions.onDateFilterChange(value)} /> :
      mode === 'day' ? <AppointmentFilterRow label="Date" rowHeight={40} pillHeight={24} options={dayOptions} selected={date}
        alignBottom={alignBottom && !state.serviceFilterOptions.length && !statusOptions.length}
        optionText={appointmentFilterDateLabel} onSelected={onDateChange} /> :
      <AppointmentFilterRow label="Week" rowHeight={40} pillHeight={24} options={['Last week', 'This week', 'Next week']}
        alignBottom={alignBottom && !state.serviceFilterOptions.length && !statusOptions.length}
        selected={weekStart === thisWeek ? 'This week' : ''}
        onSelected={value => onDateChange(value === 'This week' ? thisWeek : addCalendarDays(weekStart, value === 'Last week' ? -7 : 7))} />}
    {mode !== 'week' && (dateResults.status === 'error' || dateResults.refreshFailed) &&
      <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>Unable to refresh booking dates.</span>
        <NdjcPillButton onClick={dateResults.retry}>Retry</NdjcPillButton>
      </div>}
    <AppointmentFilterRow label="Status" rowHeight={40} pillHeight={24} options={statusOptions} selected={state.selectedStatusFilter}
      alignBottom={alignBottom && !state.serviceFilterOptions.length}
      optionText={bookingStatusFilterText} optionColor={bookingStatusFilterColor}
      optionSelectedBackground={bookingStatusFilterSelectedBackground}
      onSelected={actions.onStatusFilterChange} />
    <AppointmentFilterRow label="Item" rowHeight={40} pillHeight={24} options={state.serviceFilterOptions} selected={state.selectedServiceFilter}
      alignBottom={alignBottom}
      onSelected={actions.onServiceFilterChange} />
  </section>
}
