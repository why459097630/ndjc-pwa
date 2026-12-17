import type { CloudAppointmentSettings, CloudBookingAvailability } from './showcaseCloudRepository'
import type { ShowcaseAppointmentDateOption } from '@/contracts/showcase-ui/booking'

export function bookingAvailabilityDateOptions(availability: CloudBookingAvailability | null): ShowcaseAppointmentDateOption[] {
  return (availability?.days || []).map((day, index) => {
    const date = new Date(day.date + 'T12:00:00Z')
    const title = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' :
      date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
    const subtitle = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    return { value: day.date, title, subtitle, available: day.available, reason: day.reason }
  })
}

export function parseShowcaseDateInput(value: string | number | Date | null | undefined): Date | null {
  if (value == null) return null

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null

    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }

  const source = String(value || '').trim()
  if (!source) return null

  const ymdMatch = source.match(/^(\d{4})-(\d{2})-(\d{2})$/)

  if (ymdMatch) {
    const date = new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]))
    return Number.isNaN(date.getTime()) ? null : date
  }

  const date = new Date(source)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatShowcaseDateTime(value: string | number | Date | null | undefined): string {
  const date = parseShowcaseDateInput(value)
  if (!date) return ''

  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })

  return `${datePart}, ${timePart}`
}

export function formatShowcaseDateAndTimeParts(
  dateInput: string | number | Date | null | undefined,
  timeInput: string | null | undefined
): string {
  const rawTime = String(timeInput || '').trim()
  const date = parseShowcaseDateInput(dateInput)

  if (!date && !rawTime) return ''

  if (!date) return rawTime

  const time24Match = rawTime.match(/^(\d{1,2}):(\d{2})$/)

  if (time24Match) {
    date.setHours(Number(time24Match[1]), Number(time24Match[2]), 0, 0)
    return formatShowcaseDateTime(date)
  }

  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })

  return [datePart, rawTime].filter(Boolean).join(', ')
}

export function normalizeAppointmentAvailableHoursText(valueInput: string): {
  text: string
  start: string
  end: string
} {
  const normalized = valueInput.trim().replace(/–/g, '-').replace(/\s*-\s*/g, '-')
  const parts = normalized.split('-').map(item => item.trim())
  const start = parts[0]?.match(/^\d{2}:\d{2}$/) ? parts[0] : '09:00'
  const end = parts[1]?.match(/^\d{2}:\d{2}$/) ? parts[1] : '18:00'

  if (start >= end) {
    return {
      text: '09:00 - 18:00',
      start: '09:00',
      end: '18:00'
    }
  }

  return {
    text: `${start} - ${end}`,
    start,
    end
  }
}

export function normalizeAppointmentBookingWindowDays(valueInput: number): number {
  const rounded = Math.round(valueInput)

  return [1, 2, 3, 4, 5, 6, 7].includes(rounded) ? rounded : 7
}

export function normalizeAppointmentSlotIntervalMinutes(valueInput: number): number {
  const rounded = Math.round(valueInput)

  return rounded === 30 || rounded === 60 ? rounded : 30
}

export function normalizeAppointmentMinimumNotice(valueInput: string): string {
  const trimmed = valueInput.trim()

  return [
    'No notice',
    '1 hour',
    '2 hours',
    '6 hours',
    '12 hours',
    '1 day',
    '2 days',
    '3 days'
  ].includes(trimmed)
    ? trimmed
    : 'No notice'
}

const appointmentWeekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function normalizeAppointmentClosedDays(valueInput: string[]): string[] {
  return appointmentWeekdays.filter(day => valueInput.includes(day))
}

export function nextClosedDaysAfterToggle(current: string[], dayInput: string): string[] {
  const day = dayInput.trim()

  if (!appointmentWeekdays.includes(day)) {
    return normalizeAppointmentClosedDays(current)
  }

  if (current.includes(day)) {
    return normalizeAppointmentClosedDays(current.filter(item => item !== day))
  }

  return normalizeAppointmentClosedDays([...current, day])
}

export function appointmentTimeToMinutes(valueInput: string): number | null {
  const value = valueInput.trim()
  if (!value) return null

  const parts = value.split(':')
  if (parts.length < 2) return null

  const hour = Number(parts[0])
  const minute = Number(parts[1])

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null

  return hour * 60 + minute
}

export function appointmentMinutesToTime(valueInput: number): string {
  const value = Math.max(0, Math.min(23 * 60 + 59, Math.round(valueInput)))
  const hour = Math.floor(value / 60)
  const minute = value % 60

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function appointmentMinimumNoticeToMillis(valueInput: string): number {
  const value = valueInput.trim().toLowerCase()
  if (!value) return 0

  const amount = Number(value.match(/\d+/)?.[0] || 0)
  if (!Number.isFinite(amount) || amount <= 0) return 0

  if (value.includes('day')) return amount * 24 * 60 * 60 * 1000
  if (value.includes('hour')) return amount * 60 * 60 * 1000
  if (value.includes('min')) return amount * 60 * 1000

  return amount * 60 * 60 * 1000
}

export function appointmentClosedDayKey(date: Date): string {
  const day = date.getDay()

  if (day === 1) return 'Mon'
  if (day === 2) return 'Tue'
  if (day === 3) return 'Wed'
  if (day === 4) return 'Thu'
  if (day === 5) return 'Fri'
  if (day === 6) return 'Sat'
  if (day === 0) return 'Sun'

  return ''
}

export function appointmentLocalDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function appointmentDatesForWindow(
  settings: CloudAppointmentSettings,
  today: Date,
  nowMillis: () => number
): ShowcaseAppointmentDateOption[] {
  const options: ShowcaseAppointmentDateOption[] = []
  const bookingWindowDays = Math.max(1, Number(settings.bookingWindowDays || 7))

  for (let index = 0; index < 7; index += 1) {
    const date = new Date(today)
    date.setDate(today.getDate() + index)

    const value = appointmentLocalDateKey(date)
    const dayKey = appointmentClosedDayKey(date)
    const withinBookingWindow = index < bookingWindowDays
    const closed = settings.closedDays.includes(dayKey)
    const hasTimes = appointmentTimesForDate(settings, value, nowMillis).length > 0

    const title = index === 0
      ? 'Today'
      : index === 1
        ? 'Tomorrow'
        : date.toLocaleDateString('en-US', { weekday: 'short' })

    const subtitle = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    })

    const reason = !withinBookingWindow
      ? 'Unavailable'
      : closed
        ? 'Closed'
        : !hasTimes
          ? 'No times'
          : ''

    options.push({
      value,
      title,
      subtitle,
      available: withinBookingWindow && !closed && hasTimes,
      reason
    })
  }

  return options
}

export function appointmentTimesForDate(
  settings: CloudAppointmentSettings,
  dateValueInput: string,
  nowMillis: () => number
): string[] {
  const start = appointmentTimeToMinutes(settings.availableStartTime)
  const end = appointmentTimeToMinutes(settings.availableEndTime)

  if (start == null || end == null) {
    return []
  }

  if (start >= end) {
    return []
  }

  const interval = settings.slotIntervalMinutes === 30 || settings.slotIntervalMinutes === 60
    ? settings.slotIntervalMinutes
    : 30

  const noticeMillis = appointmentMinimumNoticeToMillis(settings.minimumNotice)
  const selectedDate = dateValueInput.trim()
  const result: string[] = []

  for (let cursor = start; cursor < end; cursor += interval) {
    const time = appointmentMinutesToTime(cursor)

    if (selectedDate) {
      const slotAt = new Date(`${selectedDate}T${time}:00`)
      if (Number.isFinite(slotAt.getTime()) && slotAt.getTime() - nowMillis() < noticeMillis) {
        continue
      }
    }

    result.push(time)
  }

  return result
}

export function appointmentDateRange(
  dateFilterInput: string,
  historyDateInput: string | null | undefined,
  today: string
): {
  preferredDate: string | null
  preferredDateGte: string | null
  preferredDateLt: string | null
} {
  const historyDate = String(historyDateInput || '').trim()
  const dateFilter = historyDate || String(dateFilterInput || '').trim() || 'All'

  if (dateFilter === 'History') {
    return {
      preferredDate: null,
      preferredDateGte: null,
      preferredDateLt: today
    }
  }

  if (dateFilter === 'All') {
    return {
      preferredDate: null,
      preferredDateGte: today,
      preferredDateLt: null
    }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
    return {
      preferredDate: dateFilter,
      preferredDateGte: null,
      preferredDateLt: null
    }
  }

  return {
    preferredDate: null,
    preferredDateGte: today,
    preferredDateLt: null
  }
}

export function nowMillis(): number {
  return Date.now()
}

export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

export function parseIsoMillis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null

    const numeric = Number(trimmed)
    if (Number.isFinite(numeric) && trimmed.length <= 13) {
      return numeric
    }

    const parsed = Date.parse(trimmed)
    if (Number.isFinite(parsed)) return parsed
  }

  return null
}

export function formatIsoUtcMillis(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null
  return new Date(value).toISOString()
}

export function appointmentDetailTimeText(preferredDate?: string | null, preferredTime?: string | null): string {
  const rawDate = preferredDate?.trim() || ''
  const rawTime = preferredTime?.trim() || ''
  const parts = rawDate.split('-')
  let displayDate = rawDate

  if (parts.length === 3) {
    const monthIndex = Number(parts[1])
    const day = Number(parts[2])
    const monthName = [
      '',
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec'
    ][monthIndex]

    if (monthName && Number.isFinite(day)) {
      displayDate = `${monthName} ${day}`
    }
  }

  if (displayDate && rawTime) return `${displayDate}, ${rawTime}`
  if (displayDate) return displayDate
  if (rawTime) return rawTime
  return 'Not selected'
}

export function appointmentListTimeText(preferredDate?: string | null, preferredTime?: string | null): string {
  const value = appointmentDetailTimeText(preferredDate, preferredTime)
  return value === 'Not selected' ? 'Time · Not selected' : `Time · ${value}`
}
