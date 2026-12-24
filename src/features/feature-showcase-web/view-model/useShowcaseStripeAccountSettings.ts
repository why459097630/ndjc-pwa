'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BookingPaymentAction } from '@/contracts/showcase-ui/bookingPayments'
import type { StripeAccountSettingsController, StripeAccountSettingsStatus } from '@/contracts/showcase-ui/stripeAccountSettings'
import { readStripeAccountStatus, writeStripeAccountStatus } from '../storage/showcaseStripeAccountStatusCache'

const resumeRefreshAfterMs = 5 * 60 * 1000

function openStripeLink(value: unknown) {
  if (!value || typeof value !== 'object' || !('url' in value) || typeof value.url !== 'string') throw new Error('Invalid link')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || !(url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com')))
    throw new Error('Invalid link')
  window.location.assign(url.toString())
}

export function useShowcaseStripeAccountSettings(action: BookingPaymentAction, scope: string | null): StripeAccountSettingsController {
  const cached = useMemo(() => readStripeAccountStatus(scope), [scope])
  const [snapshot, setSnapshot] = useState<{ scope: string; status: StripeAccountSettingsStatus } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [verifiedScope, setVerifiedScope] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const scopeRef = useRef(scope)
  const actionRef = useRef(action)
  const operationVersion = useRef(0)
  const sequence = useRef(0)
  const operation = useRef(false)
  const flight = useRef<{ scope: string; promise: Promise<void> } | null>(null)
  const lastCheck = useRef(0)
  scopeRef.current = scope
  actionRef.current = action
  const status = snapshot?.scope === scope ? snapshot.status : cached

  const load = useCallback((): Promise<void> => {
    if (!scope) return Promise.resolve()
    if (flight.current?.scope === scope) return flight.current.promise
    const request = ++sequence.current
    const requestAction = actionRef.current
    setRefreshing(true)
    setMessage('')
    const promise = (async () => {
      try {
        const next = await Promise.resolve().then(() => requestAction('payment_accounts_status')) as StripeAccountSettingsStatus
        if (scopeRef.current !== scope || request !== sequence.current) return
        writeStripeAccountStatus(scope, next)
        setSnapshot({ scope, status: next })
        setVerifiedScope(scope)
        lastCheck.current = Date.now()
      } catch {
        if (scopeRef.current === scope && request === sequence.current) {
          setVerifiedScope(null)
          setMessage('Unable to refresh Stripe accounts. Please retry.')
        }
      } finally {
        if (scopeRef.current === scope && request === sequence.current) {
          flight.current = null
          setRefreshing(false)
        }
      }
    })()
    flight.current = { scope, promise }
    return promise
  }, [scope])

  useEffect(() => {
    sequence.current++
    operationVersion.current++
    flight.current = null
    operation.current = false
    lastCheck.current = 0
    setSnapshot(null); setBusy(false); setRefreshing(false); setVerifiedScope(null); setMessage('')
    if (!scope) return
    void load()
    function onVisible() {
      if (document.visibilityState === 'visible' && !operation.current && Date.now() - lastCheck.current > resumeRefreshAfterMs) void load()
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted && !operation.current) void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      sequence.current++
      operationVersion.current++
      flight.current = null
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [scope, load])

  // Poll only while Stripe is reviewing an account and this screen is visible.
  // Stop after ten minutes; a later return to the screen still fetches fresh status.
  const reviewing = Boolean(status?.pending
    ? status.pending.progress === 'verifying'
    : status?.current && !status.current.ready && status.current.progress === 'verifying')
  useEffect(() => {
    if (!scope || !reviewing) return
    const started = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const schedule = () => {
      if (stopped) return
      const elapsed = Date.now() - started
      if (elapsed >= 10 * 60 * 1000) return
      timer = setTimeout(async () => {
        if (document.visibilityState === 'visible' && !operation.current) await load()
        schedule()
      }, elapsed < 2 * 60 * 1000 ? 15000 : 60000)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !operation.current) void load()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [scope, reviewing, load])

  function run(name: string, payload: Record<string, unknown> = {}, redirect = false) {
    if (!scope || verifiedScope !== scope || operation.current) return
    const owner = scope
    const version = ++operationVersion.current
    const isCurrent = () => scopeRef.current === owner && operationVersion.current === version
    operation.current = true
    // A background response must not overwrite the result of a newer operation.
    if (flight.current) {
      sequence.current++
      flight.current = null
      setRefreshing(false)
    }
    setBusy(true); setMessage('')
    void (async () => {
      try {
        const result = await actionRef.current(name, payload)
        if (!isCurrent()) return
        if (redirect) openStripeLink(result)
        else await load()
      } catch {
        if (isCurrent()) {
          await load()
          if (isCurrent()) setMessage('Unable to complete the request. Check the account status and try again.')
        }
      } finally {
        if (isCurrent()) { operation.current = false; setBusy(false) }
      }
    })()
  }

  return {
    status, busy, refreshing, verified: Boolean(scope && verifiedScope === scope), message,
    reload: () => { if (scope && !operation.current) void load() },
    create: country => run('create_stripe_account', { country, replace: Boolean(status?.current),
      expectedAccountId: status?.current?.id ?? null,
      ...(status?.pending ? { expectedRequestId: status.pending.id } : {}) }, true),
    resume: requestId => run('resume_stripe_account', { requestId }, true),
    continueCurrent: () => run('connect', {}, true),
    manage: () => run('manage', {}, true),
    activate: requestId => run('activate_stripe_account', { requestId, expectedAccountId: status?.current?.id ?? null }),
    cancel: requestId => run('cancel_stripe_account', { requestId, expectedAccountId: status?.current?.id ?? null })
  }
}
