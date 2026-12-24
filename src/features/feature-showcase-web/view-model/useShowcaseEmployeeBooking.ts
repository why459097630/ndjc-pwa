'use client'

import { useEffect, useState } from 'react'
import type { EmployeeOption } from '../../../contracts/showcase-ui/employees'
import type { ShowcaseCloudRepository } from '../showcaseCloudRepository'

export function useShowcaseEmployeeBooking(
  storeId: string, dishId: string | null, open: boolean, enabled: boolean,
  repository: ShowcaseCloudRepository, clearTime: () => void
) {
  const key = JSON.stringify([storeId, dishId])
  const [selection, setSelection] = useState<{ key: string; id: string | null } | null>(null)
  const [result, setResult] = useState<{ key: string; options: EmployeeOption[] | null } | null>(null)
  const employeeId = selection?.key === key && selection.id && result?.key === key &&
    result.options?.some(option => option.id === selection.id) ? selection.id : null
  useEffect(() => {
    if (!open || !enabled || !dishId) return
    let active = true
    setResult(null)
    void repository.fetchBookingEmployees(storeId, dishId)
      .then(options => {
        if (!active) return
        setResult({ key, options })
        setSelection(previous => previous?.key === key && previous.id &&
          (!options || !options.some(option => option.id === previous.id)) ? null : previous)
      })
      .catch(() => { if (active) setResult({ key, options: null }) })
    return () => { active = false }
  }, [storeId, dishId, open, enabled, repository, key])
  const current = open && enabled && result?.key === key ? result : null
  return {
    employeeId: enabled ? employeeId : null,
    options: enabled ? current?.options ?? null : null,
    failed: Boolean(current && !current.options),
    change: (id: string | null) => {
      setSelection({ key, id })
      clearTime()
    }
  }
}
