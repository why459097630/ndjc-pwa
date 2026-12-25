'use client'

import { useEffect, useRef, useState } from 'react'
import type { ShowcaseAppointmentCard, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'

export type MerchantBookingExit = { kind: 'back' | 'home' } | { kind: 'product'; id: string }

type BookingBaseline = {
  id: string
  status: string
  employeeId: string
  updatedAt: string
  date: string
  time: string
}

export function useShowcaseMerchantBookingEditor(
  item: ShowcaseAppointmentCard | null,
  schedule: ShowcaseRescheduleUiState | null,
  onEmployeeChange: (id: string) => void,
  onResetSchedule: () => void
) {
  const [baseline, setBaseline] = useState<BookingBaseline | null>(null)
  const [status, setStatus] = useState('Pending')
  const [employeeId, setEmployeeId] = useState('')
  const [now, setNow] = useState(Date.now)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [pendingExit, setPendingExit] = useState<MerchantBookingExit | null>(null)
  const savingRef = useRef(false)
  const savedRef = useRef(false)
  const dirtyRef = useRef(false)
  const itemId = item?.id

  useEffect(() => {
    savedRef.current = false
    setPendingExit(null)
    setMessage('')
    if (!item) {
      setBaseline(null)
      return
    }
    const initial = { id: item.id, status: item.statusLabel || 'Pending',
      employeeId: item.employeeId || '', updatedAt: item.updatedAt || '',
      date: item.preferredDate, time: item.preferredTime }
    setBaseline(initial)
    setStatus(initial.status)
    setEmployeeId(initial.employeeId)
    // Keep the original version and draft while this booking is being edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId])

  const noShowAt = item?.noShowAvailableAt ?? null
  useEffect(() => {
    setNow(Date.now())
    if (noShowAt === null || noShowAt <= Date.now()) return
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (current < noShowAt) timer = setTimeout(tick, Math.min(noShowAt - current, 2147483647))
    }
    timer = setTimeout(tick, Math.min(noShowAt - Date.now(), 2147483647))
    return () => clearTimeout(timer)
  }, [noShowAt])
  const canMarkNoShow = noShowAt !== null && now >= noShowAt

  const current = baseline && baseline.id === itemId ? baseline : null
  const activeSchedule = schedule?.bookingId === itemId ? schedule : null
  const scheduleChanged = Boolean(current && activeSchedule &&
    (activeSchedule.date !== current.date || activeSchedule.time !== current.time))
  const employeeChanged = Boolean(current && employeeId !== current.employeeId)
  const dirty = Boolean(current && !savedRef.current &&
    (status !== current.status || employeeChanged || scheduleChanged))
  dirtyRef.current = dirty

  const validSchedule = !scheduleChanged && !employeeChanged ||
    Boolean(activeSchedule?.date && activeSchedule.time && activeSchedule.timeOptions.includes(activeSchedule.time))
  const canSave = Boolean(current?.updatedAt && dirty && validSchedule && !saving)

  useEffect(() => {
    setMessage('')
  }, [activeSchedule?.date, activeSchedule?.time])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function changeStatus(value: string) {
    if (value === 'No-show' && !canMarkNoShow) return
    setStatus(value)
    setMessage('')
    if (current && !['Pending', 'Confirmed'].includes(value)) {
      onResetSchedule()
      setEmployeeId(current.employeeId)
      onEmployeeChange(current.employeeId)
    }
  }

  function changeEmployee(value: string) {
    setEmployeeId(value)
    setMessage('')
    onEmployeeChange(value)
  }

  function requestExit(target: MerchantBookingExit): boolean {
    if (savingRef.current) return true
    if (!dirtyRef.current) return false
    setPendingExit(target)
    return true
  }

  function allowExit() {
    savedRef.current = true
    dirtyRef.current = false
    setPendingExit(null)
  }

  async function save(submit: (id: string, status: string, employee: string | null, version: string,
    schedule?: { date: string; time: string }) => Promise<boolean>): Promise<boolean> {
    if (!current || !canSave || savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    setMessage('')
    try {
      const ok = await submit(current.id, status, employeeChanged ? employeeId : null, current.updatedAt,
        scheduleChanged && activeSchedule ? { date: activeSchedule.date, time: activeSchedule.time } : undefined)
      if (ok) {
        allowExit()
        return true
      }
      setMessage('Unable to save. The booking or availability may have changed. Review your changes and try again.')
      return false
    } catch {
      setMessage('Unable to save changes. Please try again.')
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return {
    state: current ? { status, employeeId, canSave, canMarkNoShow, saving, message, pendingExit } : null,
    changeStatus, changeEmployee, requestExit, allowExit, save,
    dismissExit: () => setPendingExit(null)
  }
}
