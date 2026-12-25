import type { ShowcaseBookingReminderMode } from '../../../contracts/showcase-ui/booking'

export function isBookingReminderMode(value: unknown): value is ShowcaseBookingReminderMode {
  return value === 'off' || value === 'both' ||
    (typeof value === 'string' && /^(?:[1-9]|1[0-9]|2[0-4])h$/.test(value))
}

export const bookingReminderHourModes: ShowcaseBookingReminderMode[] =
  Array.from({ length: 24 }, (_, index) => (String(index + 1) + 'h') as ShowcaseBookingReminderMode)
