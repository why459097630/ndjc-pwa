'use client'

import React from 'react'
import type { BookingCalendarData, BookingCalendarEntry, BookingCalendarRange } from '../../../contracts/showcase-ui/calendar'
import type { ShowcaseAppointmentCard } from '../../../contracts/showcase-ui/booking'
import {
  addCalendarDays, calendarDateValue, calendarEmployeeIntervals, calendarMinuteNow,
  calendarMinuteText, calendarStoreIntervals, calendarToday, calendarWeekStart,
  intersectCalendarIntervals, layoutCalendarEntries
} from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcPillButton, NdjcTextField,
  NdjcInlineEmptyState, EditItemSectionTitle } from '../showcaseCommonComponents'

export type BookingCalendarMode = 'list' | 'day' | 'week'

const colors = NDJC_GLOBAL_UI_TOKENS.colors
const minuteHeight = 1.25

function displayDate(date: string, weekday = false): string {
  const value = calendarDateValue(date)
  return value === null ? date : new Intl.DateTimeFormat('en', {
    timeZone: 'UTC', ...(weekday ? { weekday: 'short' as const } : {}),
    month: 'short', day: 'numeric'
  }).format(new Date(value))
}

function safeZone(zone?: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone || 'UTC' }).format()
    return zone || 'UTC'
  } catch { return 'UTC' }
}

type Column = {
  key: string
  date: string
  title: string
  entries: BookingCalendarEntry[]
  work: { start: number; end: number }[] | null
}

export function ShowcaseBookingCalendar({ mode, onModeChange, timeZone, employeeBookingEnabled,
  availableHours, closedDays, load, onOpen, revision }: {
  mode: 'day' | 'week'
  onModeChange: (mode: BookingCalendarMode) => void
  timeZone?: string
  employeeBookingEnabled?: boolean
  availableHours: string
  closedDays: string[]
  load: (range: BookingCalendarRange) => Promise<BookingCalendarData>
  onOpen: (card: ShowcaseAppointmentCard) => void
  revision: number
}) {
  const zone = safeZone(timeZone)
  const [date, setDate] = React.useState(() => calendarToday(zone))
  const [employee, setEmployee] = React.useState('all')
  const [now, setNow] = React.useState(() => new Date())
  const [retry, setRetry] = React.useState(0)
  const [result, setResult] = React.useState<{ key: string; loader: typeof load; data?: BookingCalendarData; error?: boolean } | null>(null)
  const start = mode === 'week' ? calendarWeekStart(date) : date
  const end = addCalendarDays(start, mode === 'week' ? 7 : 1)
  const key = [start, end, revision, retry].join('|')

  React.useEffect(() => {
    setDate(calendarToday(zone))
    setEmployee('all')
  }, [zone])

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  React.useEffect(() => {
    let active = true
    void load({ startDate: start, endDate: end }).then(
      data => { if (active) setResult({ key, loader: load, data }) },
      () => { if (active) setResult({ key, loader: load, error: true }) }
    )
    return () => { active = false }
  }, [load, start, end, key])

  const data = result?.key === key && result.loader === load ? result.data : undefined
  const error = result?.key === key && result.loader === load && result.error
  const employees = data?.employees || []
  const selectedEmployee = employees.some(e => e.id === employee) ? employee : 'all'
  const dates = Array.from({ length: mode === 'week' ? 7 : 1 }, (_, i) => addCalendarDays(start, i))
  const storeWork = (day: string) => calendarStoreIntervals(day, availableHours, closedDays)
  const employeeWork = (id: string, day: string) => {
    const store = storeWork(day)
    const person = employees.find(e => e.id === id)
    if (!person) return store
    const shift = calendarEmployeeIntervals(person, day)
    return store && shift ? intersectCalendarIntervals(store, shift) : null
  }
  const entries = (data?.entries || []).filter(e => !employeeBookingEnabled ||
    selectedEmployee === 'all' || e.card.employeeId === selectedEmployee)
  let columns: Column[]
  if (mode === 'week') {
    columns = dates.map(day => ({
      key: day, date: day, title: displayDate(day, true),
      entries: entries.filter(e => e.date === day),
      work: employeeBookingEnabled && selectedEmployee !== 'all' ? employeeWork(selectedEmployee, day) : storeWork(day)
    }))
  } else if (employeeBookingEnabled) {
    const ids = selectedEmployee !== 'all' ? [selectedEmployee] : employees.filter(e =>
      e.active || entries.some(entry => entry.card.employeeId === e.id)).map(e => e.id)
    const hasUnassigned = selectedEmployee === 'all' && entries.some(e => !e.card.employeeId ||
      !employees.some(person => person.id === e.card.employeeId))
    columns = ids.map(id => ({
      key: id, date, title: employees.find(e => e.id === id)?.name || 'Employee',
      entries: entries.filter(e => e.card.employeeId === id), work: employeeWork(id, date)
    }))
    if (hasUnassigned) columns.push({
      key: 'unassigned', date, title: 'Unassigned / unavailable',
      entries: entries.filter(e => !e.card.employeeId || !employees.some(person => person.id === e.card.employeeId)),
      work: storeWork(date)
    })
    if (!columns.length) columns.push({ key: 'store', date, title: 'Store', entries, work: storeWork(date) })
  } else {
    columns = [{ key: 'store', date, title: 'Store', entries, work: storeWork(date) }]
  }

  const intervals = columns.flatMap(c => c.work || [])
  const starts = [...intervals.map(i => i.start), ...entries.map(e => e.startMinute)]
  const ends = [...intervals.map(i => i.end), ...entries.map(e => e.endMinute)]
  const min = Math.max(0, Math.floor(Math.min(540, ...starts) / 30) * 30)
  const max = Math.min(1440, Math.ceil(Math.max(1080, ...ends) / 30) * 30)
  const height = (max - min) * minuteHeight
  const gridColumns = `56px repeat(${columns.length}, minmax(${mode === 'week' ? 132 : 160}px, 1fr))`
  const today = calendarToday(zone, now)
  const currentMinute = calendarMinuteNow(zone, now)
  const ticks = Array.from({ length: (max - min) / 30 + 1 }, (_, i) => min + i * 30)
  const untimed = (data?.untimed || []).filter(card => !employeeBookingEnabled ||
    selectedEmployee === 'all' || card.employeeId === selectedEmployee)

  function move(direction: number) {
    setDate(current => addCalendarDays(current, direction * (mode === 'week' ? 7 : 1)))
  }

  return <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
    margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap, minWidth: 0 }}>
    <EditItemSectionTitle title="Booking calendar" subtitle={`Times shown in ${zone}.`} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <NdjcPillButton onClick={() => move(-1)}>Previous</NdjcPillButton>
      <NdjcPillButton onClick={() => setDate(calendarToday(zone))}>Today</NdjcPillButton>
      <NdjcPillButton onClick={() => move(1)}>Next</NdjcPillButton>
      <strong>{mode === 'week' ? `${displayDate(start)} – ${displayDate(addCalendarDays(end, -1))}` : displayDate(date, true)}</strong>
    </div>
    <NdjcTextField type="date" label="Go to date" value={date} onChange={value => {
      if (calendarDateValue(value) !== null) setDate(value)
    }} />
    {employeeBookingEnabled && data && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <NdjcPillButton selected={selectedEmployee === 'all'} onClick={() => setEmployee('all')}>All employees</NdjcPillButton>
      {employees.map(e => <NdjcPillButton key={e.id} selected={selectedEmployee === e.id}
        onClick={() => setEmployee(e.id)}>{e.name}{e.active ? '' : ' (inactive)'}</NdjcPillButton>)}
    </div>}
    {!data && !error && <p role="status">Loading calendar…</p>}
    {error && <div role="alert"><p>Unable to load the calendar.</p>
      <NdjcPillButton onClick={() => setRetry(n => n + 1)}>Retry</NdjcPillButton></div>}
    {data && <>
      <p style={{ margin: 0, color: colors.textMuted, fontSize: 13 }}>
        Shaded areas are outside working hours or breaks. Empty space does not guarantee availability.
      </p>
      <div style={{ overflowX: 'auto', border: `1px solid ${colors.border}`, borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
        background: colors.surface }}>
        <div style={{ minWidth: 56 + columns.length * (mode === 'week' ? 132 : 160) }}>
          <div style={{ display: 'grid', gridTemplateColumns: gridColumns, borderBottom: `1px solid ${colors.border}` }}>
            <span />
            {columns.map(c => <div key={c.key} style={{ padding: 10, borderLeft: `1px solid ${colors.border}`,
              color: colors.textStrong, fontWeight: 600 }}>
              {mode === 'week' ? <NdjcPillButton selected={c.date === today} onClick={() => {
                setDate(c.date); onModeChange('day')
              }}>{c.title}</NdjcPillButton> : c.title}
            </div>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: gridColumns, height }}>
            <div style={{ position: 'relative' }}>
              {ticks.filter(t => t < max).map(t => <span key={t} style={{ position: 'absolute', top: (t - min) * minuteHeight,
                right: 5, fontSize: 11, color: colors.textMuted }}>{calendarMinuteText(t)}</span>)}
            </div>
            {columns.map(c => {
              const off: { start: number; end: number }[] = []
              if (c.work) {
                let cursor = min
                for (const work of [...c.work].sort((a, b) => a.start - b.start)) {
                  if (work.start > cursor) off.push({ start: cursor, end: Math.min(max, work.start) })
                  cursor = Math.max(cursor, work.end)
                }
                if (cursor < max) off.push({ start: cursor, end: max })
              }
              return <div key={c.key} style={{ position: 'relative', borderLeft: `1px solid ${colors.border}`,
                backgroundImage: `repeating-linear-gradient(to bottom, ${colors.divider} 0px, ${colors.divider} 1px, transparent 1px, transparent ${30 * minuteHeight}px)` }}>
                {off.filter(i => i.end > i.start).map(i => <div key={i.start} aria-hidden style={{
                  position: 'absolute', top: (i.start - min) * minuteHeight, height: (i.end - i.start) * minuteHeight,
                  left: 0, right: 0, background: colors.controlDisabledSurface, opacity: 0.65
                }} />)}
                {layoutCalendarEntries(c.entries).map(({ item, lane, laneCount }) => <button type="button"
                  key={item.card.id} onClick={() => onOpen(item.card)}
                  aria-label={`${item.card.customerName}, ${item.card.serviceTitle}, ${calendarMinuteText(item.startMinute)}, ${item.card.statusLabel}`}
                  style={{ position: 'absolute', top: (item.startMinute - min) * minuteHeight + 1,
                    height: Math.max(2, (item.endMinute - item.startMinute) * minuteHeight - 2),
                    left: `calc(${lane * 100 / laneCount}% + 2px)`, width: `calc(${100 / laneCount}% - 4px)`,
                    boxSizing: 'border-box', overflow: 'hidden', textAlign: 'left', borderRadius: 8,
                    border: `1px solid ${item.card.statusLabel === 'Pending' ? colors.warning : colors.controlEmphasis}`,
                    background: colors.surface, color: colors.textStrong, padding: '2px 5px', cursor: 'pointer',
                    fontSize: 12, lineHeight: 1.2 }}>
                  <strong>{item.card.customerName || 'Customer'}</strong><br />
                  {calendarMinuteText(item.startMinute)} · {item.card.serviceTitle}<br />{item.card.statusLabel}
                </button>)}
                {c.date === today && currentMinute >= min && currentMinute < max && <div aria-hidden style={{
                  position: 'absolute', top: (currentMinute - min) * minuteHeight, left: 0, right: 0,
                  borderTop: `2px solid ${colors.brand}`, pointerEvents: 'none'
                }} />}
              </div>
            })}
          </div>
        </div>
      </div>
      {!entries.length && !untimed.length && <NdjcInlineEmptyState title="No appointments in this period"
        message="Appointments will appear here when received." verticalPadding={0} />}
      {untimed.length > 0 && <section style={{ display: 'grid', gap: 8 }}>
        <EditItemSectionTitle title="Time unavailable" subtitle="These older bookings have no reliable duration. Open their details to review." />
        {untimed.map(card => <NdjcPillButton key={card.id} onClick={() => onOpen(card)}>
          {card.customerName} · {card.preferredDate} {card.preferredTime}
        </NdjcPillButton>)}
      </section>}
    </>}
  </section>
}
