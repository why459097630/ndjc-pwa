'use client'

import { useEffect, useRef, useState } from 'react'
import { merchantBookingStatusPolicy } from '../booking/merchantBookingStatusPolicy'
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
  onEmployeeChange: (id: string) => void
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

  const start = item?.bookingStartMs ?? null
  const policy = merchantBookingStatusPolicy(baseline?.status || '', start, now)
  const nextBoundary = policy.nextBoundary
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const refresh = () => setNow(Date.now())
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (nextBoundary !== null && current < nextBoundary)
        timer = setTimeout(tick, Math.min(nextBoundary - current, 2147483647))
    }
    tick()
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      if (timer !== null) clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [nextBoundary])

  const current = baseline && baseline.id === itemId ? baseline : null
  const activeSchedule = schedule?.bookingId === itemId ? schedule : null
  const scheduleChanged = Boolean(current && activeSchedule &&
    (activeSchedule.date !== current.date || activeSchedule.time !== current.time))
  const employeeChanged = Boolean(current && employeeId !== current.employeeId)
  const scheduleEditable = policy.canEditSchedule && ['Pending', 'Confirmed'].includes(status)
  const dirty = Boolean(current && !savedRef.current &&
    (status !== current.status || (scheduleEditable && (employeeChanged || scheduleChanged))))
  dirtyRef.current = dirty

  const validSchedule = !scheduleEditable || !scheduleChanged && !employeeChanged ||
    Boolean(activeSchedule?.date && activeSchedule.time && activeSchedule.timeOptions.includes(activeSchedule.time))
  const validStatus = Boolean(current && (status === current.status || policy.allowed.includes(status)))
  const canSave = Boolean(current?.updatedAt && dirty && validSchedule && validStatus && !saving)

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
    if (value !== current?.status && !policy.allowed.includes(value)) return
    setStatus(value)
    setMessage('')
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
    const latest = merchantBookingStatusPolicy(current.status, start, Date.now())
    if ((status !== current.status && !latest.allowed.includes(status)) ||
      ((employeeChanged || scheduleChanged) && scheduleEditable && !latest.canEditSchedule)) {
      setNow(Date.now())
      setMessage('Appointment time changed. Review the available options before saving.')
      return false
    }
    savingRef.current = true
    setSaving(true)
    setMessage('')
    try {
      const ok = await submit(current.id, status, scheduleEditable && employeeChanged ? employeeId : null, current.updatedAt,
        scheduleEditable && scheduleChanged && activeSchedule ? { date: activeSchedule.date, time: activeSchedule.time } : undefined)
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
    state: current ? { status, employeeId, canSave, allowedStatuses: [...new Set([...policy.allowed, ...(current.status !== status ? [current.status] : [])])],
      canEditSchedule: policy.canEditSchedule, saving, message, pendingExit } : null,
    changeStatus, changeEmployee, requestExit, allowExit, save,
    dismissExit: () => setPendingExit(null)
  }
}
