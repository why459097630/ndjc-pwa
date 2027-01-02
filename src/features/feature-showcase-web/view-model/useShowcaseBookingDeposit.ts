'use client'

import { useEffect, useState, useRef } from 'react'
import { ShowcaseReadCache } from './showcaseReadCache'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'
import { parseBookingDepositQuote, type BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'
export { parseBookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'
export type { BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'

export function sameBookingDepositQuote(a: BookingDepositQuote, b: BookingDepositQuote): boolean {
  return !a.required ? !b.required : b.required && a.amount_minor === b.amount_minor &&
    a.currency === b.currency && a.cancel_notice_hours === b.cancel_notice_hours && a.available === b.available
}

export function useShowcaseBookingDeposit(repository: ShowcaseCloudRepository, storeId: string, clientId: string,
  dishId: string | null, phase: string | null, initialQuote?: BookingDepositQuote) {
  const key = JSON.stringify([storeId, clientId, dishId])
  const cache = useRef(new ShowcaseReadCache<BookingDepositQuote>(24))
  const pending = useRef(new Map<string, Promise<BookingDepositQuote>>())
  const [revision, retry] = useState(0)
  const [result, setResult] = useState<{ key: string; phase: string; revision: number; failed: boolean } | null>(null)
  const quote = phase ? cache.current.get(key) ?? initialQuote ?? null : null
  const current = result?.key === key && result.phase === phase && result.revision === revision ? result : null

  useEffect(() => {
    if (!phase || !dishId || !clientId) return
    let request = pending.current.get(key)
    if (!request) {
      const version = cache.current.version()
      request = repository.fetchDepositQuote(storeId, clientId, dishId).then(value => {
        const next = parseBookingDepositQuote(value)
        cache.current.set(key, next, version)
        return next
      })
      pending.current.set(key, request)
      const clear = () => { if (pending.current.get(key) === request) pending.current.delete(key) }
      void request.then(clear, clear)
    }
    let active = true
    void request.then(() => {
      if (active) setResult({ key, phase, revision, failed: false })
    }, () => {
      if (active) setResult({ key, phase, revision, failed: true })
    })
    return () => { active = false }
  }, [repository, storeId, clientId, dishId, phase, key, revision])

  const verified = Boolean(phase && current && !current.failed)
  const failed = Boolean(phase && current?.failed)
  // An off snapshot can start the normal flow. Submission always fetches a fresh
  // quote and the database independently rejects unpaid deposit bookings.
  const canAttempt = Boolean(quote && (!quote.required || verified && quote.available && quote.amount_minor != null))
  return { quote, failed, verified, canAttempt, loading: Boolean(phase && dishId && !quote && !failed),
    retry: () => retry(n => n + 1) }
}

export function redirectToBookingCheckout(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Checkout unavailable')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || url.username || url.password || !['checkout.stripe.com','www.sandbox.paypal.com'].includes(url.hostname)) throw new Error('Invalid checkout link')
  window.location.assign(url.toString())
}
