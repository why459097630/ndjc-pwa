'use client'

import { useEffect, useState, useCallback } from 'react'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'
import { parseBookingDepositQuote, type BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'
export { parseBookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'
export type { BookingDepositQuote } from '@/contracts/showcase-ui/bookingPayments'

export function useShowcaseBookingDeposit(repository: ShowcaseCloudRepository, storeId: string, clientId: string,
  dishId: string | null, open: boolean, initialQuote?: BookingDepositQuote) {
  const key = JSON.stringify([storeId, clientId, dishId])
  const [revision, setRevision] = useState<{ key: string; number: number } | null>(null)
  const [result, setResult] = useState<{ key: string; revision: number; quote: BookingDepositQuote | null } | null>(null)
  const currentRevision = revision?.key === key ? revision.number : 0
  const retry = useCallback(() => setRevision(old => ({ key, number: old?.key === key ? old.number + 1 : 1 })), [key])
  const cached = result?.key === key && result.revision === currentRevision ? result : null
  const seed = currentRevision === 0 ? initialQuote : undefined
  useEffect(() => {
    if (!open || !dishId || !clientId || seed || cached) return
    let active = true
    void repository.fetchDepositQuote(storeId, clientId, dishId).then(value => {
      if (active) setResult({ key, revision: currentRevision, quote: parseBookingDepositQuote(value) })
    }).catch(() => { if (active) setResult({ key, revision: currentRevision, quote: null }) })
    return () => { active = false }
  }, [repository, storeId, clientId, dishId, open, key, currentRevision, seed, cached])
  return { quote: open ? seed ?? cached?.quote ?? null : null, failed: Boolean(open && cached && !cached.quote), retry }
}

export function redirectToBookingCheckout(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Checkout unavailable')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Invalid checkout link')
  window.location.assign(url.toString())
}
