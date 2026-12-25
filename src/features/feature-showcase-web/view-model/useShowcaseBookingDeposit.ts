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
  const [revision, retry] = useState(0)
  const [result, setResult] = useState<{ key: string; token: string; quote: BookingDepositQuote | null; failed: boolean } | null>(null)
  const transition = useRef({ key, phase, number: 0 })
  if (transition.current.key !== key || transition.current.phase !== phase) {
    transition.current = { key, phase, number: transition.current.number + 1 }
  }
  const token = JSON.stringify([key, phase, revision, transition.current.number])
  const cached = result?.key === key ? result.quote : cache.current.get(key) ?? null
  useEffect(() => {
    cache.current.clear()
    setResult(null)
  }, [storeId, clientId])
  useEffect(() => {
    if (!phase || !dishId || !clientId) return
    let active = true
    const version = cache.current.version()
    void repository.fetchDepositQuote(storeId, clientId, dishId).then(value => {
      const quote = parseBookingDepositQuote(value)
      if (!active) return
      cache.current.set(key, quote, version)
      setResult({ key, token, quote, failed: false })
    }).catch(() => {
      if (active) setResult(previous => ({
        key, token, quote: previous?.key === key ? previous.quote : cache.current.get(key) ?? null, failed: true
      }))
    })
    return () => { active = false }
  }, [repository, storeId, clientId, dishId, phase, key, token])
  const current = result?.token === token ? result : null
  return { quote: phase ? cached ?? initialQuote ?? null : null, failed: Boolean(phase && current?.failed),
    verified: Boolean(phase && current && !current.failed && current.quote), retry: () => retry(n => n + 1) }
}

export function redirectToBookingCheckout(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Checkout unavailable')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Invalid checkout link')
  window.location.assign(url.toString())
}
