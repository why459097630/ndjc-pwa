'use client'

import React from 'react'
import type { ShowcaseAdminAppointmentsActions, ShowcaseAdminAppointmentsUiState } from '@/contracts/showcase-ui'
import type { ShowcaseEmployee } from '@/contracts/showcase-ui/employees'
import { addCalendarDays, calendarWeekStart } from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { AppointmentFilterRow } from '../common/showcaseBooking'
import { displayFullDate, displayWeekRange, type BookingCalendarMode } from './showcaseBookingCalendar'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, SortRow, SortNavEqualItem, NdjcSelectField, NdjcDatePicker,
  NdjcFilterIconButton, apkPillButtonStyle, appointmentFilterDateLabel, appointmentHistoryDateLabel
} from '../showcaseCommonComponents'

export function AdminBookingWorkspace({ mode, onModeChange, date, today, onDateChange, employee,
  employees, employeeLoadError, state, actions, onOpenDatePicker, collapsed }: {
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
  onOpenDatePicker: () => void
  collapsed: boolean
}) {
  const weekStart = calendarWeekStart(date)
  const thisWeek = calendarWeekStart(today)
  const weekChoices = [
    { label: 'Last week', date: addCalendarDays(thisWeek, -7) },
    { label: 'This week', date: thisWeek },
    { label: 'Next week', date: addCalendarDays(thisWeek, 7) }
  ]
  const dayOptions = Array.from(new Set([today, ...state.dateFilterOptions.filter(v => v !== 'All'), date])).sort()
  const listDate = state.historyDateFilter || state.selectedDateFilter
  const listDates = Array.from(new Set(['All', ...state.dateFilterOptions, ...(state.historyDateFilter ? [state.historyDateFilter] : [])]))
  const labelStyle: React.CSSProperties = { width: 64, flex: '0 0 64px', fontSize: 12, fontWeight: 600,
    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }
  return <section style={{ display: 'grid', gap: collapsed ? 4 : APK_EDIT_ITEM_UI.fieldGap, minWidth: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
      <div style={{ width: 168, maxWidth: '100%' }}>
        <SortRow columns={3} variant="segmented" ariaLabel="Appointment view" compact>
          {(['list', 'day', 'week'] as const).map(value => <SortNavEqualItem key={value}
            text={value === 'list' ? 'List' : value === 'day' ? 'Day' : 'Week'}
            selected={mode === value} variant="segmented" compact onClick={() => onModeChange(value)} />)}
        </SortRow>
      </div>
      {mode !== 'list' && <strong style={{ fontSize: 16, fontWeight: 600, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }}>
        {mode === 'day' ? displayFullDate(date) : displayWeekRange(weekStart, addCalendarDays(weekStart, 6))}
      </strong>}
    </div>
    {(state.employeeBookingEnabled || mode !== 'week') && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {state.employeeBookingEnabled && <>
        <span style={labelStyle}>Employee</span>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <NdjcSelectField label="Filter by employee" hideLabel value={employee} onChange={actions.onEmployeeFilterChange}
            disabled={mode === 'week' && !employees.length}>
            {mode !== 'week' && <option value="all">All employees</option>}
            {mode === 'list' && <option value="unassigned">Unassigned</option>}
            {mode === 'week' && !employees.some(e => e.id === employee) && <option value="">Select employee</option>}
            {employees.map(e =>
              <option key={e.id} value={e.id}>{e.name}{e.archived ? ' (archived)' : e.active ? '' : ' (inactive)'}</option>)}
          </NdjcSelectField>
        </div>
        {employeeLoadError && <span role="alert">Unable to load employees.</span>}
      </>}
      {mode === 'day' && <NdjcDatePicker label="Go to date" hideLabel iconOnly value={date} onChange={onDateChange} />}
      {mode === 'list' && <NdjcFilterIconButton active={mode === 'list' && Boolean(state.historyDateFilter)}
        label={mode === 'list' && state.historyDateFilter ? 'Clear date filter' : 'Open calendar filter'}
        onClick={() => mode === 'list' && state.historyDateFilter ? actions.onHistoryDateClear() : onOpenDatePicker()}
        icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {mode === 'list' && state.historyDateFilter ? <path d="m7 7 10 10M17 7 7 17" /> :
            <><rect x="4" y="6" width="16" height="15" rx="2" /><path d="M8 3v5m8-5v5M4 10h16" /></>}
        </svg>} />}
    </div>}
    {mode === 'list' ? <AppointmentFilterRow label="Date" options={listDates} selected={listDate}
      optionText={value => value === state.historyDateFilter ? appointmentHistoryDateLabel(value) : appointmentFilterDateLabel(value)}
      onSelected={value => value === state.historyDateFilter ? onOpenDatePicker() : actions.onDateFilterChange(value)} /> :
      mode === 'day' ? <AppointmentFilterRow label="Date" options={dayOptions} selected={date}
        optionText={appointmentFilterDateLabel} onSelected={onDateChange} /> :
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={labelStyle}>Week</span>
        <button type="button" aria-label="Previous week" style={apkPillButtonStyle(false)} onClick={() => onDateChange(addCalendarDays(weekStart, -7))}>‹</button>
        {weekChoices.map(choice => <button type="button" key={choice.label} aria-pressed={weekStart === choice.date}
          style={apkPillButtonStyle(weekStart === choice.date)} onClick={() => onDateChange(choice.date)}>{choice.label}</button>)}
        <button type="button" aria-label="Following week" style={apkPillButtonStyle(false)} onClick={() => onDateChange(addCalendarDays(weekStart, 7))}>›</button>
      </div>}
    <AppointmentFilterRow label="Status" options={state.statusFilterOptions} selected={state.selectedStatusFilter}
      onSelected={actions.onStatusFilterChange} />
    <AppointmentFilterRow label="Item" options={state.serviceFilterOptions} selected={state.selectedServiceFilter}
      onSelected={actions.onServiceFilterChange} />
  </section>
}
