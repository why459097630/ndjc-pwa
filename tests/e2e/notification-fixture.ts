type Row = Record<string, unknown>

type BookingState = { status: unknown; date: unknown; time: unknown; keys: string[] }
const bookingStates = new WeakMap<Row[], Map<string, BookingState>>()

// Mirror the database event trigger, including changes that keep the same status.
export function bookingNotificationKeys(rows: Row[], store: unknown, client: unknown, submitted: (row: Row) => boolean = () => true): string[] {
  let states = bookingStates.get(rows)
  if (!states) { states = new Map(); bookingStates.set(rows, states) }
  for (const row of rows) {
    const id = String(row.id)
    const previous = states.get(id)
    if (!submitted(row)) continue
    if (!previous) {
      const keys = row.status === 'confirmed' ? [id + ':Confirmed'] :
        ['cancelled', 'canceled'].includes(String(row.status)) && row.cancelled_by !== 'customer' ? [id + ':Cancelled'] : []
      states.set(id, { status: row.status, date: row.preferred_date, time: row.preferred_time, keys })
      continue
    }
    const statusEvent = previous.status !== row.status && (row.status === 'confirmed' ||
      (['cancelled', 'canceled'].includes(String(row.status)) && row.cancelled_by !== 'customer'))
    const reschedule = (previous.date !== row.preferred_date || previous.time !== row.preferred_time) &&
      ['pending', 'confirmed'].includes(String(row.status))
    if (statusEvent || reschedule) previous.keys.push('event:' + id + ':' + previous.keys.length)
    previous.status = row.status
    previous.date = row.preferred_date
    previous.time = row.preferred_time
  }
  return rows.filter(row => row.store_id === store && row.client_id === client)
    .flatMap(row => states?.get(String(row.id))?.keys || [])
}
