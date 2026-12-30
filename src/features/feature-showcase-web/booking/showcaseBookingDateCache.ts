import { ShowcaseReadCache } from '../view-model/showcaseReadCache'

import type { BookingDateCache, BookingDateCacheEntry } from '@/contracts/showcase-ui/booking'

export class ShowcaseBookingDateCache implements BookingDateCache {
  private readonly entries = new ShowcaseReadCache<BookingDateCacheEntry>(32)
  private readonly pending = new Map<string, Promise<string[]>>()
  private readonly listeners = new Set<() => void>()

  constructor(private readonly now: () => number = Date.now, private readonly ttl = 60_000) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  readonly getVersion = () => this.entries.version()
  read(key: string) { return this.entries.get(key) }
  isFresh(entry: BookingDateCacheEntry) { return this.now() - entry.updatedAt < this.ttl }

  async load(key: string, fetchDates: () => Promise<string[]>, force = false): Promise<string[]> {
    const cached = this.read(key)
    if (!force && cached && this.isFresh(cached)) return cached.dates
    const pending = this.pending.get(key)
    if (pending) return pending
    const version = this.getVersion()
    const request = Promise.resolve().then(fetchDates).then(dates => {
      this.entries.set(key, { dates, updatedAt: this.now() }, version)
      return dates
    })
    this.pending.set(key, request)
    try {
      return await request
    } finally {
      if (this.pending.get(key) === request) this.pending.delete(key)
    }
  }

  clear(notify = true) {
    this.entries.clear()
    this.pending.clear()
    if (notify) this.listeners.forEach(listener => listener())
  }
}
