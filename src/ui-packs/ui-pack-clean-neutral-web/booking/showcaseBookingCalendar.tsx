'use client'

import { NDJC_TEXT_STYLES } from '../common/showcaseTextConfig'
import { NDJC_TEXT } from '../common/showcaseTextConfig'
import React from 'react'
import type { BookingCalendarData, BookingCalendarEntry, BookingCalendarRange } from '../../../contracts/showcase-ui/calendar'
import type { ShowcaseAppointmentCard } from '../../../contracts/showcase-ui/booking'
import {
  addCalendarDays, calendarDateValue, calendarEmployeeIntervals, calendarMinuteNow,
  calendarMinuteText, calendarStoreIntervals, calendarToday, calendarWeekStart,
  intersectCalendarIntervals, layoutCalendarEntries, isCalendarBookingStatus
} from '../../../features/feature-showcase-web/booking/showcaseBookingCalendarDomain'
import { matchesAppointmentStatusAndService } from '../../../features/feature-showcase-web/booking/showcaseBookingDomain'
import { bookingStatusStyle } from '../common/showcaseBookingStatusStyles'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcPillButton,
  NdjcListLoadingStatus, EditItemSectionTitle } from '../showcaseCommonComponents'

export type BookingCalendarMode = 'list' | 'day' | 'week'

const colors = NDJC_GLOBAL_UI_TOKENS.colors
const minuteHeight = 1.25
const timeGutterWidth = 48

function calendarHandCursor(path: string, details: string, fallback: 'grab' | 'grabbing') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="${path}" fill="#334155" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="${details}" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, ${fallback}`
}

const calendarGrabCursor = calendarHandCursor(
  'M10 16V7Q10 4 12 4Q14 4 14 7L15 13V5Q15 2 17 2Q19 2 19 5V13L19 7Q19 4 21 4Q23 4 23 7V14L23 12Q23 9 25 9Q28 9 27 13L26 21Q25 28 18 28Q12 28 9 23L5 16Q3 12 6 12Q8 12 10 16Z',
  'M14 8V14M19 8V14M23 11V16', 'grab'
)
const calendarGrabbingCursor = calendarHandCursor(
  'M8 17V12Q8 9 11 9Q13 9 13 12V10Q13 7 16 7Q18 7 18 10V10Q18 8 21 8Q23 8 23 11V12Q25 10 27 12Q28 14 27 17L26 23Q23 28 17 28Q11 28 8 23L5 18Q4 15 6 14Q8 13 11 17Z',
  'M13 12V16M18 11V16M23 12V17M11 17Q14 16 17 19', 'grabbing'
)

const calendarGridStyles = `
  .ndjc-booking-calendar-dragging,
  .ndjc-booking-calendar-dragging * {
    cursor: ${calendarGrabbingCursor} !important;
  }
  .ndjc-booking-calendar-card:focus-visible,
  .ndjc-booking-calendar-day-heading:focus-visible {
    outline: 2px solid ${colors.controlEmphasis};
    outline-offset: -2px;
  }
  .ndjc-booking-calendar-week-grid {
    width: max(636px, calc(233.333% - 64px));
    min-width: 100%;
  }
  @media (min-width: 768px) {
    .ndjc-booking-calendar-week-grid { width: 100%; min-width: 1308px; }
  }
`

const gridLines = `repeating-linear-gradient(to bottom,
  rgba(15, 23, 42, 0.11) 0px, rgba(15, 23, 42, 0.11) 1px,
  transparent 1px, transparent ${30 * minuteHeight}px,
  rgba(15, 23, 42, 0.045) ${30 * minuteHeight}px,
  rgba(15, 23, 42, 0.045) ${30 * minuteHeight + 1}px,
  transparent ${30 * minuteHeight + 1}px, transparent ${60 * minuteHeight}px)`
const offPattern = 'repeating-linear-gradient(135deg, rgba(100, 116, 139, 0.045) 0px, rgba(100, 116, 139, 0.045) 1px, transparent 1px, transparent 12px)'

function displayDate(date: string, weekday = false): string {
  const value = calendarDateValue(date)
  return value === null ? date : new Intl.DateTimeFormat('en', {
    timeZone: 'UTC', ...(weekday ? { weekday: 'short' as const } : {}),
    month: 'short', day: 'numeric'
  }).format(new Date(value))
}

export function displayFullDate(date: string): string {
  const value = calendarDateValue(date)
  return value === null ? date : new Intl.DateTimeFormat('en', {
    timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
  }).format(new Date(value))
}

export function displayWeekRange(start: string, end: string): string {
  const firstYear = new Date(calendarDateValue(start)!).getUTCFullYear()
  const lastYear = new Date(calendarDateValue(end)!).getUTCFullYear()
  return firstYear === lastYear
    ? `${displayDate(start)} – ${displayDate(end)}, ${lastYear}`
    : `${displayDate(start)}, ${firstYear} – ${displayDate(end)}, ${lastYear}`
}

export function safeZone(zone?: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone || 'UTC' }).format()
    return zone || 'UTC'
  } catch { return 'UTC' }
}

// Mouse dragging supplements native touch, trackpad and scrollbar scrolling.
function useCalendarMouseScroll() {
  const owner = React.useRef<HTMLDivElement | null>(null)
  const gesture = React.useRef<{
    element: HTMLDivElement; pointerId: number; startX: number; scrollLeft: number; dragging: boolean
  } | null>(null)
  const suppressClick = React.useRef(false)
  const resetTimer = React.useRef<number | null>(null)
  const [dragging, setDragging] = React.useState(false)

  React.useEffect(() => {
    function finish() {
      const current = gesture.current
      if (!current) return
      gesture.current = null
      if (current.element.hasPointerCapture(current.pointerId)) {
        current.element.releasePointerCapture(current.pointerId)
      }
      if (current.dragging) {
        setDragging(false)
        // Let the final scroll event reach the other grid before releasing ownership.
        window.requestAnimationFrame(() => {
          if (owner.current === current.element && !gesture.current) owner.current = null
        })
        // The click generated by pointer release must not open a booking.
        suppressClick.current = true
        if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
        resetTimer.current = window.setTimeout(() => {
          suppressClick.current = false
          resetTimer.current = null
        }, 0)
      }
    }
    function move(event: PointerEvent) {
      const current = gesture.current
      if (!current || event.pointerId !== current.pointerId) return
      if ((event.buttons & 1) === 0) { finish(); return }
      const delta = event.clientX - current.startX
      if (!current.dragging && Math.abs(delta) < 5) return
      if (!current.dragging) {
        current.dragging = true
        owner.current = current.element
        setDragging(true)
        current.element.setPointerCapture(current.pointerId)
      }
      event.preventDefault()
      current.element.scrollLeft = current.scrollLeft - delta
    }
    function end(event: PointerEvent) {
      if (gesture.current?.pointerId === event.pointerId) finish()
    }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', finish)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', finish)
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current)
      gesture.current = null
      owner.current = null
    }
  }, [])

  return {
    dragging,
    owner,
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      suppressClick.current = false
      owner.current = null
      const element = event.currentTarget
      if (event.pointerType !== 'mouse' || event.button !== 0 || element.scrollWidth <= element.clientWidth) return
      gesture.current = { element, pointerId: event.pointerId, startX: event.clientX,
        scrollLeft: element.scrollLeft, dragging: false }
    },
    onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
      if (!suppressClick.current) return
      suppressClick.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }
}

type Column = {
  key: string
  date: string
  title: string
  entries: BookingCalendarEntry[]
  work: { start: number; end: number }[] | null
}

export function ShowcaseBookingCalendar({ mode, onModeChange, date, onDateChange, employee, statusFilter, serviceFilter, timeZone, employeeBookingEnabled, readCached,
  availableHours, closedDays, breakStart, breakEnd, load, onOpen, revision }: {
  mode: 'day' | 'week'
  date: string
  onDateChange: (date: string) => void
  employee: string
  statusFilter: string
  serviceFilter: string
  onModeChange: (mode: BookingCalendarMode) => void
  timeZone?: string
  employeeBookingEnabled?: boolean
  availableHours: string
  closedDays: string[]
  breakStart?: string | null
  breakEnd?: string | null
  load: (range: BookingCalendarRange) => Promise<BookingCalendarData>
  readCached?: (range: BookingCalendarRange) => BookingCalendarData | undefined
  onOpen: (card: ShowcaseAppointmentCard) => void
  revision: number
}) {
  const mouseScroll = useCalendarMouseScroll()
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const headerScrollRef = React.useRef<HTMLDivElement>(null)
  const syncedOffsets = React.useRef(new WeakMap<HTMLDivElement, number>())
  function syncHorizontal(source: HTMLDivElement, target: HTMLDivElement | null) {
    const expected = syncedOffsets.current.get(source)
    if (expected !== undefined) {
      syncedOffsets.current.delete(source)
      if (Math.abs(source.scrollLeft - expected) <= 1) return
    }
    if (mouseScroll.owner.current && mouseScroll.owner.current !== source) return
    if (target && Math.abs(target.scrollLeft - source.scrollLeft) > 1) {
      target.scrollLeft = source.scrollLeft
      syncedOffsets.current.set(target, target.scrollLeft)
    }
  }
  const zone = safeZone(timeZone)
  const [now, setNow] = React.useState(() => new Date())
  const [retry, setRetry] = React.useState(0)
  const [result, setResult] = React.useState<{ key: string; loader: typeof load; data?: BookingCalendarData; error?: boolean } | null>(null)
  const start = mode === 'week' ? calendarWeekStart(date) : date
  const end = addCalendarDays(start, mode === 'week' ? 7 : 1)
  const key = [start, end, revision, retry].join('|')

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

  const data = (result?.key === key && result.loader === load ? result.data : undefined) ??
    readCached?.({ startDate: start, endDate: end })
  const error = result?.key === key && result.loader === load && result.error
  const employees = data?.employees || []
  const selectedEmployee = employee
  const dates = Array.from({ length: mode === 'week' ? 7 : 1 }, (_, i) => addCalendarDays(start, i))
  const storeWork = (day: string) => calendarStoreIntervals(day, availableHours, closedDays, breakStart, breakEnd)
  const employeeWork = (id: string, day: string) => {
    const store = storeWork(day)
    const person = employees.find(e => e.id === id)
    if (!person) return store
    const shift = calendarEmployeeIntervals(person, day)
    return store && shift ? intersectCalendarIntervals(store, shift) : null
  }
  const matches = (card: ShowcaseAppointmentCard) =>
    isCalendarBookingStatus(card.statusLabel) &&
    (!employeeBookingEnabled || selectedEmployee === 'all' || card.employeeId === selectedEmployee) &&
    matchesAppointmentStatusAndService(card, statusFilter, serviceFilter)
  const entries = (data?.entries || []).filter(e => matches(e.card))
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
    if (!columns.length) columns.push({ key: 'store', date, title: displayDate(date, true), entries, work: storeWork(date) })
  } else {
    columns = [{ key: 'store', date, title: displayDate(date, true), entries, work: storeWork(date) }]
  }

  const intervals = columns.flatMap(c => c.work || [])
  // Keep the store's full window visible even on closed days or during breaks.
  const storeWindow = calendarStoreIntervals(date, availableHours, []) || []
  const starts = [...storeWindow.map(i => i.start), ...intervals.map(i => i.start), ...entries.map(e => e.startMinute)]
  const ends = [...storeWindow.map(i => i.end), ...intervals.map(i => i.end), ...entries.map(e => e.endMinute)]
  const min = Math.max(0, Math.floor((starts.length ? Math.min(...starts) : 540) / 30) * 30)
  const max = Math.min(1440, Math.ceil((ends.length ? Math.max(...ends) : 1080) / 30) * 30)
  const height = (max - min) * minuteHeight
  const gridColumns = `${timeGutterWidth}px repeat(${columns.length}, minmax(0, 1fr))`
  const gridClass = mode === 'week' ? 'ndjc-booking-calendar-week-grid' : undefined
  const gridWidth = mode === 'day' ? { width: timeGutterWidth + columns.length * 160, minWidth: '100%' } : undefined
  const today = calendarToday(zone, now)
  const currentMinute = calendarMinuteNow(zone, now)
  const ticks = Array.from({ length: (max - min) / 30 + 1 }, (_, i) => min + i * 30)
  const untimed = (data?.untimed || []).filter(matches)

  const hasData = Boolean(data)
  React.useEffect(() => {
    const scroller = scrollRef.current
    if (mode !== 'week' || !hasData || !scroller || scroller.scrollWidth <= scroller.clientWidth) return
    const target = headerScrollRef.current?.querySelector<HTMLElement>(`[data-calendar-date="${date}"]`)
    if (!target) return
    const viewport = scroller.getBoundingClientRect()
    const column = target.getBoundingClientRect()
    const available = scroller.clientWidth - timeGutterWidth
    scroller.scrollLeft += column.left - viewport.left - timeGutterWidth - (available - column.width) / 2
  }, [mode, date, start, hasData])

  return <section style={{ width: '100%', maxWidth: 1120,
    margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: APK_EDIT_ITEM_UI.sectionCardGap, minWidth: 0 }}>
    <style>{calendarGridStyles}</style>
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 12px',
      color: colors.textMuted, fontSize: NDJC_TEXT.sizes.small }}>
      <span>Time zone · {zone}</span>
      {data && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span aria-hidden style={{ width: 14, height: 12, borderRadius: 3,
          border: `1px solid ${colors.border}`, backgroundColor: colors.controlDisabledSurface,
          backgroundImage: offPattern }} /> Time off / breaks
      </span>}
    </div>
    {!data && !error && <NdjcListLoadingStatus text="Loading calendar…" />}
    {error && <div role="alert"><p>Unable to load the calendar.</p>
      <NdjcPillButton onClick={() => setRetry(n => n + 1)}>Retry</NdjcPillButton></div>}
    {data && <>
      <div role="region" aria-label="Scrollable booking calendar"
        style={{ minWidth: 0, border: `1px solid ${colors.border}`, borderRadius: 16, background: colors.surface,
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.045)' }}>
        <div style={{ position: 'sticky', top: 0, zIndex: 2, borderRadius: '15px 15px 0 0',
          background: colors.surfaceSoft, boxShadow: '0 1px 0 rgba(15, 23, 42, 0.08)' }}>
          <div ref={headerScrollRef} data-calendar-header-scroll
            className={mouseScroll.dragging ? 'ndjc-booking-calendar-dragging' : undefined}
            onScroll={event => syncHorizontal(event.currentTarget, scrollRef.current)}
            onPointerDown={mouseScroll.onPointerDown} onClickCapture={mouseScroll.onClickCapture}
            onDragStart={event => event.preventDefault()}
            style={{ overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', borderRadius: '15px 15px 0 0',
              cursor: mouseScroll.dragging ? calendarGrabbingCursor : calendarGrabCursor, userSelect: 'none' }}>
            <div className={gridClass} style={gridWidth}>
          <div data-booking-calendar-header style={{ display: 'grid', gridTemplateColumns: gridColumns, position: 'relative',
            zIndex: 3, background: colors.surfaceSoft, borderBottom: `1px solid ${colors.border}` }}>
            <span style={{ position: 'sticky', left: 0, zIndex: 4, background: colors.surfaceSoft,
              display: 'grid', placeItems: 'center', fontSize: NDJC_TEXT.sizes.small, fontWeight: NDJC_TEXT.weights.medium, color: colors.textMuted }}>
              Time
            </span>
            {columns.map(c => <div key={c.key} data-calendar-date={c.date} style={{ padding: '4px 6px', minWidth: 0,
              minHeight: 48, boxSizing: 'border-box', display: 'flex', alignItems: 'center',
              borderLeft: `1px solid ${colors.border}`, color: colors.textStrong, fontWeight: NDJC_TEXT.weights.medium }}>
              {mode === 'week' ? <button type="button" className="ndjc-booking-calendar-day-heading" aria-label={c.title}
                aria-current={c.date === today ? 'date' : undefined} onClick={() => {
                  onDateChange(c.date); onModeChange('day')
                }} style={{ display: 'grid', gap: 2, width: '100%', border: 0, borderRadius: 10,
                  padding: '4px 2px', background: c.date === date ? colors.controlDisabledSurface : 'transparent',
                  color: colors.textStrong, cursor: 'pointer', textAlign: 'center', fontSize: NDJC_TEXT.sizes.label }}>
                <span style={{ color: colors.textMuted, fontSize: NDJC_TEXT.sizes.small }}>{c.title.split(',')[0]}</span>
                <span style={{ fontWeight: NDJC_TEXT.weights.bold }}>{displayDate(c.date)}</span>
              </button> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minWidth: 0 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: NDJC_TEXT.sizes.label }}>{c.title}</span>
              </div>}
            </div>)}
          </div>
            </div>
          </div>
        </div>
        <div ref={scrollRef} data-calendar-scroll tabIndex={0} aria-label="Calendar time grid"
          className={mouseScroll.dragging ? 'ndjc-booking-calendar-dragging' : undefined}
          onScroll={event => syncHorizontal(event.currentTarget, headerScrollRef.current)}
          onPointerDown={mouseScroll.onPointerDown} onClickCapture={mouseScroll.onClickCapture}
          onDragStart={event => event.preventDefault()}
          style={{ overflowX: 'auto', overflowY: 'hidden', borderRadius: '0 0 15px 15px',
            cursor: mouseScroll.dragging ? calendarGrabbingCursor : calendarGrabCursor, userSelect: 'none' }}>
          <div className={gridClass} style={gridWidth}>
          <div style={{ display: 'grid', gridTemplateColumns: gridColumns, height }}>
            <div style={{ position: 'sticky', left: 0, zIndex: 2, background: colors.surface,
              backgroundColor: colors.surfaceSoft, backgroundImage: gridLines,
              borderRight: `1px solid ${colors.border}` }}>
              {ticks.filter(t => t < max).map(t => <span key={t} style={{ position: 'absolute', top: (t - min) * minuteHeight,
                right: 5, transform: t === min ? 'translateY(2px)' : 'translateY(-50%)', fontSize: NDJC_TEXT.sizes.small, fontVariantNumeric: 'tabular-nums',
                fontWeight: t % 60 === 0 ? NDJC_TEXT.weights.medium : NDJC_TEXT.weights.regular,
                color: t % 60 === 0 ? colors.textSecondary : colors.textMuted }}>{calendarMinuteText(t)}</span>)}
              {columns.some(c => c.date === today) && currentMinute >= min && currentMinute < max &&
                <span aria-label={`Current time ${calendarMinuteText(currentMinute)}`} style={{
                  position: 'absolute', top: (currentMinute - min) * minuteHeight, right: 1,
                  transform: 'translateY(-50%)', zIndex: 3, background: colors.brandStrong, color: '#fff',
                  borderRadius: 4, fontSize: NDJC_TEXT.sizes.small, padding: '2px 3px', pointerEvents: 'none'
                }}>{calendarMinuteText(currentMinute)}</span>}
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
                backgroundColor: colors.surface, backgroundImage: gridLines }}>
                {off.filter(i => i.end > i.start).map(i => <div key={i.start} aria-hidden style={{
                  position: 'absolute', top: (i.start - min) * minuteHeight, height: (i.end - i.start) * minuteHeight,
                  left: 0, right: 0, backgroundColor: 'rgba(100, 116, 139, 0.06)',
                  backgroundImage: offPattern, pointerEvents: 'none'
                }} />)}
                {layoutCalendarEntries(c.entries).map(({ item, lane, laneCount }) => {
                  const background = bookingStatusStyle(item.card.statusLabel).text
                  const cardHeight = (item.endMinute - item.startMinute) * minuteHeight - 2
                  const customer = item.card.customerName || 'Customer'
                  const time = calendarMinuteText(item.startMinute)
                  return <button type="button" className="ndjc-booking-calendar-card" key={item.card.id} onClick={() => onOpen(item.card)}
                    title={`${customer} · ${item.card.serviceTitle} · ${time} · ${item.card.statusLabel}`}
                    aria-label={`${customer}, ${item.card.serviceTitle}, ${time}, ${item.card.statusLabel}`}
                    style={{ position: 'absolute', top: (item.startMinute - min) * minuteHeight + 1,
                      height: Math.max(2, cardHeight), left: `calc(${lane * 100 / laneCount}% + 2px)`,
                      width: `calc(${100 / laneCount}% - 4px)`, boxSizing: 'border-box', overflow: 'hidden',
                      textAlign: 'left', borderRadius: 6, border: 0,
                      backgroundColor: background, color: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText,
                      padding: cardHeight < 26 ? '0 3px' : '2px 6px', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0,
  ...NDJC_TEXT_STYLES.button
}}>
                    <strong style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.card.serviceTitle || 'General appointment'}
                    </strong>
                    {cardHeight >= 28 && <span style={{ maxWidth: '100%', color: 'inherit', fontSize: NDJC_TEXT.sizes.small,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{customer}</span>}
                  </button>
                })}
                {c.date === today && currentMinute >= min && currentMinute < max && <div aria-hidden style={{
                  position: 'absolute', top: (currentMinute - min) * minuteHeight, left: 0, right: 0,
                  borderTop: `2px solid ${colors.brand}`, pointerEvents: 'none'
                }}><span style={{ position: 'absolute', left: -3, top: -4, width: 6, height: 6,
                  borderRadius: '50%', background: colors.brand }} /></div>}
              </div>
            })}
          </div>
        </div>
      </div>
      </div>
      {untimed.length > 0 && <section style={{ display: 'grid', gap: 8 }}>
        <EditItemSectionTitle title="Time unavailable" subtitle="These older bookings have no reliable duration. Open their details to review." />
        {untimed.map(card => <NdjcPillButton key={card.id} onClick={() => onOpen(card)}>
          {card.customerName} · {card.preferredDate} {card.preferredTime}
        </NdjcPillButton>)}
      </section>}
    </>}
  </section>
}
