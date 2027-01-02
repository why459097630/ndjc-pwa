'use client'

import { useEffect, useRef, useState } from 'react'
import type { BookingPaymentAction, PaypalAccountController } from '@/contracts/showcase-ui/bookingPayments'

type Status = NonNullable<PaypalAccountController['status']>

export function useShowcasePaypalAccountSettings(action: BookingPaymentAction, scope: string | null): PaypalAccountController {
  const [snapshot, setSnapshot] = useState<{ scope: string; status: Status } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const generation = useRef(0)
  const inFlight = useRef(false)
  const currentScope = useRef(scope)
  const currentAction = useRef(action)
  currentScope.current = scope
  currentAction.current = action

  async function run(kind: 'load' | 'connect' | 'refresh', merchantId?: string) {
    if (!scope || inFlight.current) return
    const version = generation.current
    const active = () => generation.current === version && currentScope.current === scope
    inFlight.current = true
    setBusy(true); setMessage('')
    try {
      if (kind === 'connect') {
        const result = await currentAction.current('paypal_account_start', { consent: true }) as { url?: string }
        if (!active()) return
        const link = new URL(result.url || '')
        if (link.protocol !== 'https:' || link.hostname !== 'www.sandbox.paypal.com' || link.username || link.password)
          throw new Error('Invalid PayPal link')
        window.location.assign(link.toString())
        return
      }
      if (kind === 'refresh') {
        const result = await currentAction.current('paypal_account_refresh', { merchantId }) as { connected: boolean }
        if (!active()) return
        setMessage(result.connected ? 'PayPal sandbox account connected.' : 'PayPal setup is still incomplete.')
        const url = new URL(window.location.href)
        for (const key of ['ndjc_paypal','merchantId','merchantIdInPayPal','permissionsGranted','accountStatus','consentStatus','productIntentId','isEmailConfirmed','returnMessage'])
          url.searchParams.delete(key)
        window.history.replaceState(window.history.state, '', url.toString())
      }
      const status = await currentAction.current('paypal_account_status') as Status
      if (active()) setSnapshot({ scope, status })
    } catch {
      if (active()) setMessage('Unable to verify PayPal setup. Please retry.')
    } finally {
      if (active()) { inFlight.current = false; setBusy(false) }
    }
  }

  useEffect(() => {
    generation.current++
    inFlight.current = false
    setSnapshot(null); setBusy(false); setMessage('')
    if (scope) {
      const url = new URL(window.location.href)
      const merchant = url.searchParams.get('merchantIdInPayPal')
      void run(url.searchParams.get('ndjc_paypal') === '1' && merchant ? 'refresh' : 'load', merchant || undefined)
    }
    return () => { generation.current++ }
    // Scope changes invalidate all outstanding requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope])

  return { status: snapshot?.scope === scope ? snapshot.status : null, busy, message,
    reload: () => { void run('load') }, connect: () => { void run('connect') },
    refresh: () => { void run('refresh', new URL(window.location.href).searchParams.get('merchantIdInPayPal') || undefined) } }
}
