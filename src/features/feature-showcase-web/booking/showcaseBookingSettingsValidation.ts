import type { ShowcaseAppointmentSettingsSaveInput, BookingSettingsIssue } from '@/contracts/showcase-ui/booking'
import { isBookingReminderMode } from './showcaseBookingReminderDomain'

export function validateBookingSettings(value: ShowcaseAppointmentSettingsSaveInput): BookingSettingsIssue | null {
  if (value.reminderMode !== undefined && !isBookingReminderMode(value.reminderMode))
    return { field: 'reminder', message: 'Select a valid booking reminder setting.' }
  const duration = value.defaultDurationMinutes
  if (duration !== undefined && (!Number.isInteger(duration) || duration < 1 || duration > 1440))
    return { field: 'duration', message: 'Enter a valid service duration.' }
  const zone = value.storeTimeZone?.trim()
  if (value.storeTimeZone !== undefined) {
    try {
      if (!zone) throw new Error('Missing time zone')
      new Intl.DateTimeFormat('en-US', { timeZone: zone }).format()
    } catch {
      return { field: 'zone', message: 'Select a valid store time zone.' }
    }
  }
  const hours = value.availableHoursText.trim().replace(/–/g, '-').split('-').map(part => part.trim())
  const validTime = (time: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  if (!hours[0] || !validTime(hours[0]))
    return { field: 'hoursStart', message: 'Enter a valid start time.' }
  if (hours.length !== 2 || !validTime(hours[1]) || hours[1] <= hours[0])
    return { field: 'hoursEnd', message: 'End time must be after start time.' }
  const start = value.breakStartTime
  const end = value.breakEndTime
  if (start != null || end != null) {
    if (!start || !validTime(start) || start < hours[0])
      return { field: 'breakStart', message: 'Break must start within available hours.' }
    if (!end || !validTime(end) || end <= start || end > hours[1])
      return { field: 'breakEnd', message: 'Break must end after it starts and within available hours.' }
  }
  return null
}
