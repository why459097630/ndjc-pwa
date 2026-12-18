'use client'

import React from 'react'
import type {
  EmployeeOption,
  EmployeeShift,
  ShowcaseEmployee,
  ShowcaseEmployeeManagerActions
} from '../../../contracts/showcase-ui/employees'
import {
  APK_EDIT_ITEM_UI,
  NDJC_GLOBAL_UI_TOKENS,
  EditItemSectionCard,
  EditItemSectionTitle,
  NdjcAdminEntryButton,
  NdjcControlPillButton,
  NdjcPillButton,
  NdjcTextField,
  NdjcToggleRow,
  NdjcUnifiedBackground
} from '../showcaseCommonComponents'

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const defaultShift = (): EmployeeShift => ({ start: '09:00', end: '17:00' })
const newEmployee = (): ShowcaseEmployee => ({
  id: crypto.randomUUID(), name: '', active: true,
  weeklySchedule: [0, 1, 2, 3, 4].map(weekday => ({ weekday, ...defaultShift() })), dateExceptions: []
})

const fieldGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))',
  gap: 12
}

function ShiftFields({ value, onChange }: { value: EmployeeShift; onChange: (value: EmployeeShift) => void }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={fieldGrid}>
        <NdjcTextField label="Start" type="time" value={value.start}
          onChange={start => onChange({ ...value, start })} />
        <NdjcTextField label="End" type="time" value={value.end}
          onChange={end => onChange({ ...value, end })} />
      </div>
      <NdjcToggleRow label="Break" checked={Boolean(value.breakStart)}
        onChange={enabled => onChange({
          ...value, breakStart: enabled ? '12:00' : undefined, breakEnd: enabled ? '13:00' : undefined
        })} />
      {value.breakStart && (
        <div style={fieldGrid}>
          <NdjcTextField label="Break starts" type="time" value={value.breakStart}
            onChange={breakStart => onChange({ ...value, breakStart })} />
          <NdjcTextField label="Break ends" type="time" value={value.breakEnd || ''}
            onChange={breakEnd => onChange({ ...value, breakEnd })} />
        </div>
      )}
    </div>
  )
}

export function ShowcaseEmployeeManager({ actions }: { actions: ShowcaseEmployeeManagerActions }) {
  const { management } = actions
  const [employees, setEmployees] = React.useState<ShowcaseEmployee[]>([])
  const [services, setServices] = React.useState<EmployeeOption[]>([])
  const [servicesFailed, setServicesFailed] = React.useState(false)
  const [servicesLoaded, setServicesLoaded] = React.useState(false)
  const [draft, setDraft] = React.useState<ShowcaseEmployee | null>(null)
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(true)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [reload, setReload] = React.useState(0)

  React.useEffect(() => {
    let active = true
    setBusy(true)
    setLoadFailed(false)
    void management.load().then(rows => { if (active) setEmployees(rows) })
      .catch(() => { if (active) setLoadFailed(true) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [management.load, reload])

  React.useEffect(() => {
    let active = true
    setServicesFailed(false)
    setServicesLoaded(false)
    void management.loadServices().then(rows => {
      if (active) { setServices(rows); setServicesLoaded(true) }
    }).catch(() => { if (active) setServicesFailed(true) })
    return () => { active = false }
  }, [management.loadServices])

  async function save() {
    if (!draft || busy) return
    setBusy(true)
    setMessage('')
    try {
      if (!await management.save(draft)) {
        setMessage('Check the name, shift times and exception dates.')
        return
      }
      setDraft(null)
      setMessage('Employee saved.')
      setReload(n => n + 1)
    } catch {
      setMessage('Unable to save employee.')
    } finally {
      setBusy(false)
    }
  }

  function back() {
    if (busy && draft) return
    if (draft) { setDraft(null); setMessage('') } else actions.onBack()
  }

  return (
    <NdjcUnifiedBackground className="ndjc-apk-admin-employees-screen"
      topNav={{ onBack: back, onHome: actions.onBackToHome }}>
      <section style={{ width: '100%', height: '100%', minHeight: 0, overflowY: 'auto',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
        boxSizing: 'border-box', WebkitOverflowScrolling: 'touch' }}>
        <div style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
          <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
            fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
            fontWeight: APK_EDIT_ITEM_UI.titleFontWeight, letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing }}>
            {draft ? 'Employee schedule' : 'Employees'}
          </h1>
          {message && <p role="status" style={{ margin: 0, color: APK_EDIT_ITEM_UI.body55 }}>{message}</p>}
          {!draft ? (
            <>
              <EditItemSectionTitle title="Employee management" subtitle="Manage employee services and working hours." />
              <NdjcControlPillButton tone="accent" fullWidth disabled={busy}
                onClick={() => { setMessage(''); setDraft(newEmployee()) }}>Add employee</NdjcControlPillButton>
              {busy && <p role="status">Loading employees…</p>}
              {loadFailed && <p role="alert">Unable to load employees.</p>}
              {!busy && !loadFailed && !employees.length && <p>No employees yet.</p>}
              {employees.map(employee => (
                <NdjcAdminEntryButton key={employee.id} iconName="employees" disabled={busy}
                  description={employee.active ? 'Active · View schedule' : 'Inactive · View schedule'}
                  onClick={() => { setMessage(''); setDraft(structuredClone(employee)) }}>
                  {employee.name}
                </NdjcAdminEntryButton>
              ))}
              <NdjcControlPillButton tone="subtle" fullWidth disabled={busy}
                onClick={() => { setMessage(''); setReload(n => n + 1) }}>Refresh</NdjcControlPillButton>
            </>
          ) : (
            <>
              <EditItemSectionCard>
                <EditItemSectionTitle title="Employee details" />
                <NdjcTextField label="Name" value={draft.name}
                  onChange={name => setDraft({ ...draft, name: name.slice(0, 100) })} />
                <NdjcToggleRow label="Active" checked={draft.active}
                  onChange={active => setDraft({ ...draft, active })} />
              </EditItemSectionCard>
              <EditItemSectionCard>
                <EditItemSectionTitle title="Services" />
                <NdjcToggleRow label="All services" checked={draft.serviceIds == null}
                  onChange={all => setDraft({ ...draft, serviceIds: all ? null : [] })} />
                {draft.serviceIds != null && (
                  <>
                    {servicesFailed && <p role="alert">Unable to load services.</p>}
                    {!servicesLoaded && !servicesFailed && <p role="status">Loading services…</p>}
                    {servicesLoaded && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {services.map(service => (
                          <NdjcPillButton key={service.id} selected={draft.serviceIds?.includes(service.id)}
                            onClick={() => {
                              const ids = draft.serviceIds || []
                              setDraft({ ...draft, serviceIds: ids.includes(service.id)
                                ? ids.filter(id => id !== service.id) : [...ids, service.id] })
                            }}>{service.name}</NdjcPillButton>
                        ))}
                        {draft.serviceIds.filter(id => !services.some(service => service.id === id)).map(id => (
                          <NdjcPillButton key={id} onClick={() => setDraft({ ...draft,
                            serviceIds: (draft.serviceIds || []).filter(value => value !== id) })}>
                            Remove unavailable service
                          </NdjcPillButton>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </EditItemSectionCard>
              <EditItemSectionCard>
                <EditItemSectionTitle title="Weekly schedule" subtitle="Enable each working day and set its hours." />
                {days.map((day, weekday) => {
                  const shift = draft.weeklySchedule.find(s => s.weekday === weekday)
                  const update = (value: EmployeeShift | null) => setDraft({ ...draft, weeklySchedule: [
                    ...draft.weeklySchedule.filter(s => s.weekday !== weekday), ...(value ? [{ ...value, weekday }] : [])
                  ] })
                  return (
                    <div key={day} style={{ display: 'grid', gap: 12,
                      borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`, paddingBottom: 12 }}>
                      <NdjcToggleRow label={day} description={shift ? 'Working day' : 'Day off'}
                        checked={Boolean(shift)} onChange={enabled => update(enabled ? defaultShift() : null)} />
                      {shift && <ShiftFields value={shift} onChange={update} />}
                    </div>
                  )
                })}
              </EditItemSectionCard>
              <EditItemSectionCard>
                <EditItemSectionTitle title="Dates and time off" subtitle="Override the weekly schedule for specific dates." />
                {draft.dateExceptions.map((exception, index) => {
                  const update = (value: typeof exception) => setDraft({ ...draft,
                    dateExceptions: draft.dateExceptions.map((item, i) => i === index ? value : item) })
                  return (
                    <div key={index} style={{ display: 'grid', gap: 12 }}>
                      <NdjcTextField label="Date" type="date" value={exception.date}
                        onChange={date => update({ ...exception, date })} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <NdjcPillButton selected={exception.kind === 'off'} onClick={() => update({
                          date: exception.date, kind: 'off'
                        })}>Day off</NdjcPillButton>
                        <NdjcPillButton selected={exception.kind === 'work'} onClick={() => update({
                          date: exception.date, kind: 'work', ...defaultShift()
                        })}>Special working hours</NdjcPillButton>
                      </div>
                      {exception.kind === 'work' && <ShiftFields value={exception} onChange={value =>
                        update({ ...value, date: exception.date, kind: 'work' })} />}
                      <NdjcControlPillButton tone="subtle" onClick={() => setDraft({ ...draft,
                        dateExceptions: draft.dateExceptions.filter((_, i) => i !== index) })}>Remove date</NdjcControlPillButton>
                    </div>
                  )
                })}
                <NdjcControlPillButton fullWidth onClick={() => setDraft({ ...draft,
                  dateExceptions: [...draft.dateExceptions, { date: '', kind: 'off' }] })}>Add date</NdjcControlPillButton>
              </EditItemSectionCard>
              <NdjcControlPillButton tone="accent" fullWidth disabled={busy} onClick={() => void save()}>
                {busy ? 'Saving…' : 'Save employee'}
              </NdjcControlPillButton>
              <NdjcControlPillButton tone="subtle" fullWidth disabled={busy} onClick={back}>Cancel</NdjcControlPillButton>
            </>
          )}
        </div>
      </section>
    </NdjcUnifiedBackground>
  )
}
