'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CloudBookingAvailability, ShowcaseCloudRepository } from '../showcaseCloudRepository'

type Entry = { data: CloudBookingAvailability | null; updatedAt: number; failed: boolean }

const DISPLAY_MAX_AGE_MS = 60_000
const MAX_CACHED_SERVICES = 24

// Keep public slot results in memory only. Each store, visitor, service and employee
// selection has its own entry, and concurrent prefetch/open requests share one promise.
export function useShowcaseBookingAvailability(input: {
  repository: ShowcaseCloudRepository
  storeId: string
  clientId: string
  detailDishId: string | null
  bookingDishId: string | null
  bookingOpen: boolean
  employeeMode: boolean
}) {
  const { repository, storeId, clientId, detailDishId, bookingDishId, bookingOpen, employeeMode } = input
  const cache = useRef(new Map<string, Entry>())
  const pending = useRef(new Map<string, Promise<void>>())
  const generation = useRef(0)
  const lastRequest = useRef({ key: '', at: 0 })
  const [revision, setRevision] = useState(0)
  const [, renderResult] = useState(0)
  const dishId = bookingOpen ? bookingDishId : detailDishId
  const key = dishId && storeId ? JSON.stringify([storeId, clientId, dishId, employeeMode]) : ''
  const retry = useCallback(() => {
    generation.current += 1
    // Preserve the displayed result while retrying the server.
    for (const [key, entry] of cache.current) cache.current.set(key, { ...entry, updatedAt: 0, failed: true })
    pending.current.clear()
    setRevision(value => value + 1)
  }, [])

  useEffect(() => {
    if (!bookingOpen) return
    const onFocus = () => {
      if (document.visibilityState !== 'visible' || !key || pending.current.has(key)) return
      if (lastRequest.current.key === key && Date.now() - lastRequest.current.at < 30_000) return
      setRevision(value => value + 1)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [bookingOpen, key])

  useEffect(() => {
    if (!key || !dishId) return
    const existing = cache.current.get(key)
    if (!bookingOpen && existing && !existing.failed && Date.now() - existing.updatedAt < DISPLAY_MAX_AGE_MS) return
    let request = pending.current.get(key)
    if (!request) {
      lastRequest.current = { key, at: Date.now() }
      const requestGeneration = generation.current
      request = repository.fetchBookingAvailability(storeId, dishId)
        .catch(() => null)
        .then(data => {
          if (requestGeneration !== generation.current) return
          const previous = cache.current.get(key)
          cache.current.delete(key)
          cache.current.set(key, data
            ? { data, updatedAt: Date.now(), failed: false }
            : { data: previous?.data || null, updatedAt: previous?.updatedAt || 0, failed: true })
          while (cache.current.size > MAX_CACHED_SERVICES) {
            const oldest = cache.current.keys().next().value
            if (oldest === undefined) break
            cache.current.delete(oldest)
          }
        }).finally(() => { if (requestGeneration === generation.current) pending.current.delete(key) })
      pending.current.set(key, request)
    }
    let active = true
    void request.then(() => { if (active) renderResult(value => value + 1) })
    return () => { active = false }
  }, [repository, storeId, dishId, employeeMode, key, bookingOpen, revision])

  const entry = key ? cache.current.get(key) : undefined
  // Keep the last result visible while a fresh request runs, even after a long visit.
  const data = entry?.data || null
  return { data, failed: Boolean(entry?.failed), retry }
}
