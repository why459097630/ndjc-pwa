'use client'

import { useCallback, useState, useSyncExternalStore } from 'react'

const preferenceEvent = 'ndjc:boot-diagnostics-preference'
const preferenceKey = (storeId: string) => 'ndjc:boot-diagnostics:' + storeId

export function readBootDiagnosticsPreference(storeId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(preferenceKey(storeId)) === '1'
  } catch {
    return false
  }
}

export function writeBootDiagnosticsPreference(storeId: string, enabled: boolean): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (enabled) window.localStorage.setItem(preferenceKey(storeId), '1')
    else window.localStorage.removeItem(preferenceKey(storeId))
    window.dispatchEvent(new Event(preferenceEvent))
    return true
  } catch {
    return false
  }
}

function subscribe(listener: () => void) {
  window.addEventListener(preferenceEvent, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(preferenceEvent, listener)
    window.removeEventListener('storage', listener)
  }
}

const serverSnapshot = () => false

export function useBootDiagnosticsPreference(storeId: string) {
  const snapshot = useCallback(() => readBootDiagnosticsPreference(storeId), [storeId])
  const enabled = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const [error, setError] = useState<string | null>(null)
  const setEnabled = useCallback((value: boolean) => {
    const saved = writeBootDiagnosticsPreference(storeId, value)
    setError(saved ? null : 'Unable to save diagnostics on this device.')
  }, [storeId])
  return { enabled, setEnabled, error }
}
