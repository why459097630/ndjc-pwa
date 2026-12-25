'use client'

import React from 'react'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import type { ShowcaseEmployee } from '@/contracts/showcase-ui/employees'
import { addCalendarDays, calendarWeekStart } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { AppointmentFilterRow } from '../common/showcaseBooking'
import { type BookingCalendarMode } from './showcaseBookingCalendar'
import {
  NDJC_GLOBAL_UI_TOKENS, SortRow, SortNavEqualItem, NdjcSelectField, NdjcDatePicker,
  NdjcFilterIconButton, apkPillButtonStyle, appointmentFilterDateLabel, appointmentHistoryDateLabel
} from '../showcaseCommonComponents'

export function AdminBookingWorkspace({ mode, onModeChange, date, today, onDateChange, employee,
  employees, employeeLoadError, state, actions, historyPickerOpen, onHistoryPickerOpenChange, collapsed }: {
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
  collapsed: boolean
}) {
  const weekStart = calendarWeekStart(date)
  const thisWeek = calendarWeekStart(today)
  const dayOptions = Array.from(new Set([today, ...state.dateFilterOptions.filter(v => v !== 'All'), date])).sort()
  const listDate = state.historyDateFilter || state.selectedDateFilter
  const listDates = Array.from(new Set(['All', ...state.dateFilterOptions, ...(state.historyDateFilter ? [state.historyDateFilter] : [])]))
  const labelStyle: React.CSSProperties = { width: 48, flex: '0 0 48px', fontSize: 12, fontWeight: 600,
    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }
  const weekButtonStyle = (selected: boolean): React.CSSProperties => ({ ...apkPillButtonStyle(selected), padding: '0 6px' })
  return <section style={{ display: 'grid', gap: collapsed ? 2 : 4, minWidth: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ width: 168, maxWidth: '100%' }}>
        <SortRow columns={3} variant="segmented" ariaLabel="Appointment view" compact>
          {(['list', 'day', 'week'] as const).map(value => <SortNavEqualItem key={value}
            text={value === 'list' ? 'List' : value === 'day' ? 'Day' : 'Week'}
            selected={mode === value} variant="segmented" compact onClick={() => onModeChange(value)} />)}
        </SortRow>
      </div>
    </div>
    {(state.employeeBookingEnabled || mode !== 'week') && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {state.employeeBookingEnabled && <>
        <span style={labelStyle}>Staff</span>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <NdjcSelectField label="Filter by staff" hideLabel value={employee} onChange={actions.onEmployeeFilterChange}
            disabled={mode === 'week' && !employees.length}>
            {mode !== 'week' && <option value="all">All staff</option>}
            {mode === 'list' && <option value="unassigned">Unassigned</option>}
            {mode === 'week' && !employees.some(e => e.id === employee) && <option value="">Select staff</option>}
            {employees.map(e =>
              <option key={e.id} value={e.id}>{e.name}{e.archived ? ' (archived)' : e.active ? '' : ' (inactive)'}</option>)}
          </NdjcSelectField>
        </div>
        {employeeLoadError && <span role="alert">Unable to load employees.</span>}
      </>}
      {mode === 'day' && <NdjcDatePicker label="Go to date" hideLabel iconOnly value={date} onChange={onDateChange} />}
      {mode === 'list' && <NdjcDatePicker label="Open calendar filter" hideLabel iconOnly value={state.historyDateFilter || ''}
        open={historyPickerOpen} onOpenChange={onHistoryPickerOpenChange}
        onChange={value => value ? actions.onHistoryDateSelected(value) : actions.onHistoryDateClear()}
        renderTrigger={({ ref, open, show }) => <NdjcFilterIconButton buttonRef={ref} expanded={open} active={Boolean(state.historyDateFilter)}
        label={state.historyDateFilter ? 'Clear date filter' : 'Open calendar filter'}
        onClick={() => state.historyDateFilter ? actions.onHistoryDateClear() : show()}
        icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {mode === 'list' && state.historyDateFilter ? <path d="m7 7 10 10M17 7 7 17" /> :
            <><rect x="4" y="6" width="16" height="15" rx="2" /><path d="M8 3v5m8-5v5M4 10h16" /></>}
        </svg>} />} />}
    </div>}
    {mode === 'list' ? <AppointmentFilterRow label="Date" options={listDates} selected={listDate}
      optionText={value => value === state.historyDateFilter ? appointmentHistoryDateLabel(value) : appointmentFilterDateLabel(value)}
      onSelected={value => value === state.historyDateFilter ? onHistoryPickerOpenChange(true) : actions.onDateFilterChange(value)} /> :
      mode === 'day' ? <AppointmentFilterRow label="Date" options={dayOptions} selected={date}
        optionText={appointmentFilterDateLabel} onSelected={onDateChange} /> :
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflowX: 'auto', scrollbarWidth: 'none' }}>
        <span style={labelStyle}>Week</span>
        <button type="button" style={weekButtonStyle(false)} onClick={() => onDateChange(addCalendarDays(weekStart, -7))}>Last week</button>
        <button type="button" aria-pressed={weekStart === thisWeek} style={weekButtonStyle(weekStart === thisWeek)}
          onClick={() => onDateChange(thisWeek)}>This week</button>
        <button type="button" style={weekButtonStyle(false)} onClick={() => onDateChange(addCalendarDays(weekStart, 7))}>Next week</button>
      </div>}
    <AppointmentFilterRow label="Status" options={state.statusFilterOptions} selected={state.selectedStatusFilter}
      onSelected={actions.onStatusFilterChange} />
    <AppointmentFilterRow label="Item" options={state.serviceFilterOptions} selected={state.selectedServiceFilter}
      onSelected={actions.onServiceFilterChange} />
  </section>
}
