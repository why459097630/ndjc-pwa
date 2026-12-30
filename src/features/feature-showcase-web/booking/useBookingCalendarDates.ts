'use client'

import { useEffect, useRef, useState } from 'react'

export function useBookingCalendarDates(open: boolean, scopeKey: string, load: () => Promise<string[]>) {
  const loadRef = useRef(load)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; attempt: number; dates: string[]; failed: boolean } | null>(null)
  useEffect(() => { loadRef.current = load }, [load])
  useEffect(() => {
    if (!open) {
      setResult(null)
      return
    }
    let active = true
    void loadRef.current().then(dates => {
      if (active) setResult({ key: scopeKey, attempt, dates, failed: false })
    }).catch(() => {
      if (active) setResult({ key: scopeKey, attempt, dates: [], failed: true })
    })
    return () => { active = false }
  }, [open, scopeKey, attempt])
  const current = open && result?.key === scopeKey && result.attempt === attempt ? result : null
  return {
    status: !current ? 'loading' as const : current.failed ? 'error' as const : 'ready' as const,
    dates: current?.dates ?? [],
    retry: () => setAttempt(value => value + 1)
  }
}
