'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookingPaymentAction } from '@/contracts/showcase-ui/bookingPayments'
import type { StripeAccountSettingsController, StripeAccountSettingsStatus } from '@/contracts/showcase-ui/stripeAccountSettings'

function openStripeLink(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Invalid link')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || !(url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com')))
    throw new Error('Invalid link')
  window.location.assign(url.toString())
}

export function useShowcaseStripeAccountSettings(action: BookingPaymentAction, scope: string | null): StripeAccountSettingsController {
  const [snapshot, setSnapshot] = useState<{ scope: string; status: StripeAccountSettingsStatus } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const scopeRef = useRef(scope)
  const sequence = useRef(0)
  const operation = useRef(false)
  scopeRef.current = scope
  const status = snapshot?.scope === scope ? snapshot.status : null

  const load = useCallback(async () => {
    if (!scope) return
    const request = ++sequence.current
    try {
      const next = await action('payment_accounts_status') as StripeAccountSettingsStatus
      if (scopeRef.current === scope && request === sequence.current) setSnapshot({ scope, status: next })
    } catch {
      if (scopeRef.current === scope && request === sequence.current) setMessage('Unable to load Stripe accounts. Please retry.')
    }
  }, [action, scope])

  useEffect(() => {
    sequence.current++
    operation.current = false
    setSnapshot(null); setBusy(false); setMessage('')
    if (scope) { setBusy(true); void load().finally(() => { if (scopeRef.current === scope) setBusy(false) }) }
    return () => { sequence.current++ }
  }, [scope, load])

  function run(name: string, payload: Record<string, unknown> = {}, redirect = false) {
    if (!scope || operation.current) return
    const owner = scope
    operation.current = true
    setBusy(true); setMessage('')
    void (async () => {
      try {
        const result = await action(name, payload)
        if (scopeRef.current !== owner) return
        if (redirect) openStripeLink(result)
        else await load()
      } catch {
        if (scopeRef.current === owner) {
          await load()
          if (scopeRef.current === owner) setMessage('Unable to complete the request. Check the account status and try again.')
        }
      } finally {
        if (scopeRef.current === owner) { operation.current = false; setBusy(false) }
      }
    })()
  }

  return {
    status, busy, message,
    reload: () => { if (!scope || operation.current) return; setMessage(''); setBusy(true)
      void load().finally(() => { if (scopeRef.current === scope) setBusy(false) }) },
    create: country => run('create_stripe_account', { country, replace: Boolean(status?.current),
      expectedAccountId: status?.current?.id ?? null }, true),
    resume: requestId => run('resume_stripe_account', { requestId }, true),
    continueCurrent: () => run('connect', {}, true),
    manage: () => run('manage', {}, true),
    activate: requestId => run('activate_stripe_account', { requestId, expectedAccountId: status?.current?.id ?? null }),
    cancel: requestId => run('cancel_stripe_account', { requestId, expectedAccountId: status?.current?.id ?? null })
  }
}
