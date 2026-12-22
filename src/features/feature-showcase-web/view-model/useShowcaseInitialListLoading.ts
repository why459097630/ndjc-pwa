'use client'

import { useEffect, useRef } from 'react'

// Keep a resolved empty list distinct from a list that has not loaded yet.
export function useShowcaseInitialListLoading(key: string | null, loading: boolean, hasData: boolean): boolean {
  const seen = useRef(new Set<string>())
  const resolved = useRef(new Set<string>())
  useEffect(() => {
    if (!key) return
    if (hasData || (!loading && seen.current.has(key))) resolved.current.add(key)
    if (loading) seen.current.add(key)
    if (resolved.current.size > 50) {
      resolved.current.clear()
      seen.current.clear()
      if (hasData || !loading) resolved.current.add(key)
    }
  }, [key, loading, hasData])
  return Boolean(key && loading && !hasData && !resolved.current.has(key))
}
