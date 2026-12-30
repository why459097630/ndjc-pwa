import type { BookingCalendarEntry, BookingCalendarRange } from '../../../contracts/showcase-ui/calendar'
import type { EmployeeShift, ShowcaseEmployee } from '../../../contracts/showcase-ui/employees'
import type { CloudAppointmentRequest } from '../repositories/showcaseRepositoryCommon'
import { appointmentToCard } from './showcaseBookingDomain'
import type { ShowcaseAppointmentCard } from '../../../contracts/showcase-ui/booking'

const dayMs = 86_400_000
const datePattern = /^\d{4}-\d{2}-\d{2}$/

export function isCalendarBookingStatus(status: string): boolean {
  return ['pending', 'confirmed', 'completed'].includes(status.trim().toLowerCase())
}

export function bookingWorkspaceDateOptions(dates: string[], today: string, selected: string, mode: 'list' | 'day') {
  const future = dates.filter(date => calendarDateValue(date) !== null && date >= today)
  const selectedDate = calendarDateValue(selected) !== null ? [selected] : []
  return [
    ...(mode === 'list' ? ['All'] : []),
    ...Array.from(new Set([...future, ...selectedDate, ...(mode === 'day' ? [today] : [])])).sort()
  ]
}

export function calendarDateValue(date: string): number | null {
  if (!datePattern.test(date)) return null
  const value = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === date ? value : null
}

export function addCalendarDays(date: string, days: number): string {
  const value = calendarDateValue(date)
  if (value === null || !Number.isInteger(days)) throw new Error('Invalid calendar date.')
  return new Date(value + days * dayMs).toISOString().slice(0, 10)
}

export function calendarWeekStart(date: string): string {
  const value = calendarDateValue(date)
  if (value === null) throw new Error('Invalid calendar date.')
  return addCalendarDays(date, -((new Date(value).getUTCDay() + 6) % 7))
}

export function calendarToday(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value || ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function calendarMinuteNow(timeZone: string, now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now)
  return Number(parts.find(p => p.type === 'hour')?.value) * 60 +
    Number(parts.find(p => p.type === 'minute')?.value)
}

export function calendarTimeMinute(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

export function calendarMinuteText(minute: number): string {
  const value = Math.max(0, Math.min(1440, Math.floor(minute)))
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

function localMinute(value?: string | null): number | null {
  const match = /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d+)?)?$/.exec(value || '')
  if (!match) return null
  const date = calendarDateValue(match[1])
  if (date === null) return null
  return date / 60_000 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4] || 0) / 60 +
    Number(match[5] || 0) / 60
}

export function buildCalendarEntries(
  requests: CloudAppointmentRequest[], range: BookingCalendarRange,
  toCard: (request: CloudAppointmentRequest) => ShowcaseAppointmentCard = appointmentToCard,
  includeCancelled = false
) {
  const entries: BookingCalendarEntry[] = []
  const untimed: ReturnType<typeof appointmentToCard>[] = []
  const first = calendarDateValue(range.startDate)
  const last = calendarDateValue(range.endDate)
  if (first === null || last === null || last <= first || last - first > 7 * dayMs) throw new Error('Invalid calendar range.')
  for (const request of requests) {
    if (!includeCancelled && ['cancelled', 'canceled'].includes(request.status.toLowerCase())) continue
    const card = toCard(request)
    let start = localMinute(request.bookingStartLocal)
    let end = localMinute(request.bookingEndLocal)
    if (start === null || end === null || end <= start) {
      const date = calendarDateValue(request.preferredDate)
      const minute = calendarTimeMinute(request.preferredTime)
      const duration = request.bookingDurationMinutes
      start = date !== null && minute !== null ? date / 60_000 + minute : null
      end = start !== null && typeof duration === 'number' && Number.isFinite(duration) &&
        duration > 0 && duration <= 1440 ? start + duration : null
    }
    if (start === null || end === null || end - start > 1440) {
      if (request.preferredDate >= range.startDate && request.preferredDate < range.endDate) untimed.push(card)
      continue
    }
    for (let day = first; day < last; day += dayMs) {
      const dayStart = day / 60_000
      const from = Math.max(start, dayStart)
      const to = Math.min(end, dayStart + 1440)
      if (from < to) entries.push({ card, date: new Date(day).toISOString().slice(0, 10),
        startMinute: from - dayStart, endMinute: to - dayStart })
    }
  }
  return { entries, untimed }
}

export type CalendarInterval = { start: number; end: number }

function shiftIntervals(shift: EmployeeShift): CalendarInterval[] | null {
  const start = calendarTimeMinute(shift.start)
  const end = calendarTimeMinute(shift.end)
  if (start === null || end === null || end <= start) return null
  if (!shift.breakStart && !shift.breakEnd) return [{ start, end }]
  const breakStart = calendarTimeMinute(shift.breakStart || '')
  const breakEnd = calendarTimeMinute(shift.breakEnd || '')
  if (breakStart === null || breakEnd === null || breakStart < start || breakEnd > end || breakEnd <= breakStart) return null
  return [{ start, end: breakStart }, { start: breakEnd, end }].filter(i => i.end > i.start)
}

export function calendarEmployeeIntervals(employee: ShowcaseEmployee, date: string): CalendarInterval[] | null {
  const value = calendarDateValue(date)
  if (value === null) return null
  if (!employee.active) return []
  const exception = employee.dateExceptions.find(item => item.date === date)
  if (exception) return exception.kind === 'off' ? [] : shiftIntervals(exception)
  const weekday = (new Date(value).getUTCDay() + 6) % 7
  const shift = employee.weeklySchedule.find(item => item.weekday === weekday)
  return shift ? shiftIntervals(shift) : []
}

export function calendarStoreIntervals(date: string, hours: string, closedDays: string[],
  breakStart?: string | null, breakEnd?: string | null): CalendarInterval[] | null {
  const value = calendarDateValue(date)
  if (value === null) return null
  if (closedDays.includes(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(value).getUTCDay()])) return []
  const match = /^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})$/.exec(hours.trim())
  return match ? shiftIntervals({ start: match[1], end: match[2],
    breakStart: breakStart || undefined, breakEnd: breakEnd || undefined }) : null
}

export function intersectCalendarIntervals(a: CalendarInterval[], b: CalendarInterval[]): CalendarInterval[] {
  return a.flatMap(x => b.map(y => ({ start: Math.max(x.start, y.start), end: Math.min(x.end, y.end) }))
    .filter(i => i.end > i.start))
}

export function layoutCalendarEntries<T extends { startMinute: number; endMinute: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute)
  const result: { item: T; lane: number; laneCount: number }[] = []
  let group: { item: T; lane: number; laneCount: number }[] = []
  let laneEnds: number[] = []
  let groupEnd = -1
  function flush() {
    const count = laneEnds.length
    group.forEach(item => { item.laneCount = count; result.push(item) })
    group = []
    laneEnds = []
  }
  for (const item of sorted) {
    if (group.length && item.startMinute >= groupEnd) flush()
    let lane = laneEnds.findIndex(end => end <= item.startMinute)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = item.endMinute
    group.push({ item, lane, laneCount: 0 })
    groupEnd = Math.max(...laneEnds)
  }
  flush()
  return result
}
