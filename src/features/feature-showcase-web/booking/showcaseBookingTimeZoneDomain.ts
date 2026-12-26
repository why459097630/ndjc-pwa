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

const citySearchAliases: Record<string, string> = {
  boston: 'America/New_York',
  'new york': 'America/New_York',
  beijing: 'Asia/Shanghai'
}

export function bookingTimeZoneOptions(query: string, saved = '', device = ''): string[] {
  let supported: string[] = []
  try {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
    supported = intl.supportedValuesOf?.('timeZone') ?? []
  } catch { /* Older browsers still support the current zone and direct IANA entry. */ }
  const term = query.trim().toLowerCase().replace(/_/g, ' ')
  const direct = query.trim()
  let directZone = ''
  if (isBookingTimeZone(direct)) {
    try { directZone = new Intl.DateTimeFormat('en-US', { timeZone: direct }).resolvedOptions().timeZone } catch { /* Invalid zone. */ }
  }
  const alias = citySearchAliases[term]
  const zones = [...new Set(['UTC', saved, device, ...(alias ? [alias] : []), ...(directZone ? [directZone] : []), ...supported])]
    .filter(isBookingTimeZone)
  if (!term) return zones
  return zones.filter(zone => zone === alias || (zone + ' ' + bookingTimeZoneLabel(zone))
    .toLowerCase().replace(/_/g, ' ').includes(term))
}
