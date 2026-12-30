'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { BookingDateCache } from '@/contracts/showcase-ui/booking'
import { ShowcaseBookingDateCache } from './showcaseBookingDateCache'

export function useBookingCalendarDates(
  open: boolean, scopeKey: string, load: () => Promise<string[]>, sharedCache?: BookingDateCache
) {
  const [localCache] = useState(() => new ShowcaseBookingDateCache())
  const cache = sharedCache ?? localCache
  const version = useSyncExternalStore(cache.subscribe, cache.getVersion, cache.getVersion)
  const loadRef = useRef(load)
  const forceRef = useRef(false)
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<{ key: string; version: number; attempt: number } | null>(null)
  const [, setCompleted] = useState(0)
  useEffect(() => { loadRef.current = load }, [load])
  useEffect(() => {
    if (!open) return
    const cached = cache.read(scopeKey)
    const force = forceRef.current
    forceRef.current = false
    if (cached && cache.isFresh(cached) && !force) return
    let active = true
    setFailure(null)
    const fetchDates = loadRef.current
    void cache.load(scopeKey, fetchDates, force).then(() => {
      if (active && cache.getVersion() === version) setCompleted(value => value + 1)
    }).catch(() => {
      if (active && cache.getVersion() === version) setFailure({ key: scopeKey, version, attempt })
    })
    return () => { active = false }
  }, [open, scopeKey, attempt, cache, version])
  const cached = open ? cache.read(scopeKey) : undefined
  const failed = open && failure?.key === scopeKey && failure.version === version && failure.attempt === attempt
  return {
    status: cached ? 'ready' as const : failed ? 'error' as const : 'loading' as const,
    dates: cached?.dates ?? [],
    refreshFailed: Boolean(cached && failed),
    retry: () => { forceRef.current = true; setAttempt(value => value + 1) }
  }
}
