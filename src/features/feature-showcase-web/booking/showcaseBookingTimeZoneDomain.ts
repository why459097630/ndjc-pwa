import { bookingTimeZoneFallback } from './showcaseBookingTimeZoneFallback'

// Time zones are stored as IANA identifiers. Labels are only for display.
export function isBookingTimeZone(value: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/.test(value)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format()
    return true
  } catch {
    return false
  }
}

export function readDeviceBookingTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isBookingTimeZone(zone) ? zone : ''
  } catch {
    return ''
  }
}

export function initialBookingTimeZone(saved?: string | null, device = ''): string {
  return saved?.trim() || (isBookingTimeZone(device) ? device : '')
}

const timeZoneLabels = new Map<string, string>()

export function bookingTimeZoneLabel(zone: string): string {
  if (!isBookingTimeZone(zone)) return zone
  if (zone === 'UTC' || zone === 'Etc/UTC') return 'UTC'
  const cached = timeZoneLabels.get(zone)
  if (cached) return cached
  const parts = zone.split('/')
  const city = parts[parts.length - 1].replace(/_/g, ' ') || zone
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longGeneric' })
      .formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value
    const label = name && name !== city ? city + ' (' + name + ')' : city
    timeZoneLabels.set(zone, label)
    return label
  } catch {
    return city
  }
}

export function bookingTimeZoneOptions(saved = '', device = ''): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
  let supported = bookingTimeZoneFallback
  try {
    supported = intl.supportedValuesOf?.('timeZone') ?? supported
  } catch { /* Use the IANA fallback for older browsers. */ }
  return [...new Set(['UTC', saved, device, ...supported])]
    .filter(isBookingTimeZone)
    .map(zone => ({ zone, label: bookingTimeZoneLabel(zone) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en') || a.zone.localeCompare(b.zone, 'en'))
    .map(({ zone }) => zone)
}
