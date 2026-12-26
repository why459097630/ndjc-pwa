'use client'

import { useEffect, useRef, useState } from 'react'
import type { ShowcaseAdminAppointmentsUiState, ShowcaseAppointmentSettingsSaveInput, ShowcaseBookingSettingsDraft, ShowcaseBookingSettingsEditor } from '@/contracts/showcase-ui/booking'
import type { DepositSettingsController } from '@/contracts/showcase-ui/bookingPayments'
import { initialBookingTimeZone } from '../booking/showcaseBookingTimeZoneDomain'
import { validateBookingSettings } from '../booking/showcaseBookingSettingsValidation'

function draftFromState(state: ShowcaseAdminAppointmentsUiState): ShowcaseBookingSettingsDraft {
  return {
    enabled: state.enabled, bookingWindowDays: state.bookingWindowDays, availableHoursText: state.availableHoursText,
    breakEnabled: Boolean(state.breakStartTime && state.breakEndTime),
    breakStartTime: state.breakStartTime || '12:00', breakEndTime: state.breakEndTime || '13:00',
    slotIntervalMinutes: state.slotIntervalMinutes, closedDays: state.closedDays,
    minimumNotice: state.minimumNotice, defaultDurationMinutes: state.defaultDurationMinutes ?? 30,
    storeTimeZone: initialBookingTimeZone(state.storeTimeZone, state.deviceBookingTimeZone),
    employeeBookingEnabled: state.employeeBookingEnabled ?? false, reminderMode: state.reminderMode ?? 'off'
  }
}

function saveInput(draft: ShowcaseBookingSettingsDraft): ShowcaseAppointmentSettingsSaveInput {
  const { breakEnabled, ...rest } = draft
  return { ...rest, breakStartTime: breakEnabled ? rest.breakStartTime : null, breakEndTime: breakEnabled ? rest.breakEndTime : null }
}

function equal(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b) }
function sameSettings(a: ShowcaseBookingSettingsDraft, b: ShowcaseBookingSettingsDraft): boolean {
  return equal(saveInput(a), saveInput(b))
}

export function useShowcaseBookingSettingsEditor(
  state: ShowcaseAdminAppointmentsUiState, active: boolean, deposit: DepositSettingsController,
  saveAll: (value: ShowcaseAppointmentSettingsSaveInput, changed: boolean) => Promise<{ bookingSaved: boolean; complete: boolean }>
): ShowcaseBookingSettingsEditor {
  const incoming = draftFromState(state)
  const incomingKey = JSON.stringify(incoming)
  const [baseline, setBaseline] = useState(incoming)
  const [draft, setDraft] = useState(incoming)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const failedDraft = useRef<ShowcaseBookingSettingsDraft | null>(null)
  const [pendingExit, setPendingExit] = useState<'back' | 'home' | null>(null)
  const [validationAttempt, setValidationAttempt] = useState(0)
  const wasActive = useRef(false)
  const baselineRef = useRef(incoming)
  const changed = !sameSettings(draft, baseline)
  const hasChanges = changed || deposit.hasUnsavedChanges
  const issue = validateBookingSettings(saveInput(draft)) || deposit.validationIssue

  useEffect(() => {
    const next = JSON.parse(incomingKey) as ShowcaseBookingSettingsDraft
    if (!active) { wasActive.current = false; return }
    if (!wasActive.current) {
      wasActive.current = true
      failedDraft.current = null
      baselineRef.current = next
      setBaseline(next); setDraft(next); setPendingExit(null); setValidationAttempt(0)
      return
    }
    if (savingRef.current || (failedDraft.current && sameSettings(next, failedDraft.current))) return
    const previous = baselineRef.current
    if (equal(previous, next)) return
    baselineRef.current = next
    setBaseline(next)
    setDraft(current => {
      const merged = { ...current }
      for (const key of Object.keys(next) as (keyof ShowcaseBookingSettingsDraft)[]) {
        if (equal(current[key], previous[key])) Object.assign(merged, { [key]: next[key] })
      }
      return merged
    })
  }, [active, incomingKey])

  useEffect(() => {
    if (!active || !hasChanges) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [active, hasChanges])

  function requestExit(target: 'back' | 'home'): boolean {
    if (savingRef.current || state.settingsSubmitting) return true
    if (!hasChanges) return false
    if (issue) setValidationAttempt(n => n + 1)
    setPendingExit(target)
    return true
  }

  async function save(): Promise<void> {
    if (savingRef.current || state.settingsSubmitting || state.settingsReadOnly) return
    if (issue) { setValidationAttempt(n => n + 1); return }
    savingRef.current = true
    setSaving(true)
    try {
      const result = await saveAll(saveInput(draft), changed || (!state.storeTimeZone && !deposit.hasUnsavedChanges))
      if (result.bookingSaved) {
        failedDraft.current = null
        baselineRef.current = draft
        setBaseline(draft)
      } else if (!result.complete) {
        failedDraft.current = draft
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return {
    draft, update: patch => setDraft(current => ({ ...current, ...patch })),
    toggleClosedDay: day => setDraft(current => ({ ...current, closedDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      .filter(d => d === day ? !current.closedDays.includes(d) : current.closedDays.includes(d)) })),
    saving, validationAttempt, issue, pendingExit, requestExit,
    cancelExit: () => { setPendingExit(null); if (issue) setValidationAttempt(n => n + 1) },
    takeExitTarget: () => { const target = pendingExit; setPendingExit(null); return target },
    save
  }
}
