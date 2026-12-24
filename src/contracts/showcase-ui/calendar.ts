import type { ShowcaseAppointmentCard } from './booking'
import type { ShowcaseEmployee } from './employees'

export type BookingCalendarRange = { startDate: string; endDate: string }

export type BookingCalendarEntry = {
  card: ShowcaseAppointmentCard
  date: string
  startMinute: number
  endMinute: number
}

export type BookingCalendarData = {
  entries: BookingCalendarEntry[]
  untimed: ShowcaseAppointmentCard[]
  employees: ShowcaseEmployee[]
}
