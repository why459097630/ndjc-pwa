'use client'

import React from 'react'
import type { EmployeeOption, EmployeeShift, ShowcaseEmployee, ShowcaseEmployeeManagement } from '../../../contracts/showcase-ui/employees'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const defaultShift = (): EmployeeShift => ({ start: '09:00', end: '17:00' })
const newEmployee = (): ShowcaseEmployee => ({
  id: crypto.randomUUID(), name: '', active: true,
  weeklySchedule: [0, 1, 2, 3, 4].map(weekday => ({ weekday, ...defaultShift() })), dateExceptions: []
})

function ShiftFields({ value, onChange }: { value: EmployeeShift; onChange: (value: EmployeeShift) => void }) {
  return <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
    <label>Start <input type="time" value={value.start} onChange={e => onChange({ ...value, start: e.target.value })} /></label>
    <label>End <input type="time" value={value.end} onChange={e => onChange({ ...value, end: e.target.value })} /></label>
    <label><input type="checkbox" checked={Boolean(value.breakStart)} onChange={e => onChange({
      ...value, breakStart: e.target.checked ? '12:00' : undefined, breakEnd: e.target.checked ? '13:00' : undefined
    })} /> Break</label>
    {value.breakStart && <>
      <label>From <input type="time" value={value.breakStart} onChange={e => onChange({ ...value, breakStart: e.target.value })} /></label>
      <label>To <input type="time" value={value.breakEnd || ''} onChange={e => onChange({ ...value, breakEnd: e.target.value })} /></label>
    </>}
  </div>
}

export function ShowcaseEmployeeManager({ management, onClose }: { management: ShowcaseEmployeeManagement; onClose: () => void }) {
  const [employees, setEmployees] = React.useState<ShowcaseEmployee[]>([])
  const [services, setServices] = React.useState<EmployeeOption[]>([])
  const [servicesFailed, setServicesFailed] = React.useState(false)
  const [draft, setDraft] = React.useState<ShowcaseEmployee | null>(null)
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(true)
  const [reload, setReload] = React.useState(0)
  React.useEffect(() => {
    let active = true
    setBusy(true)
    void management.load().then(rows => { if (active) setEmployees(rows) })
      .catch(() => { if (active) setMessage('Unable to load employees.') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [management.load, reload])

  React.useEffect(() => {
    let active = true
    setServicesFailed(false)
    void management.loadServices().then(rows => { if (active) setServices(rows) })
      .catch(() => { if (active) setServicesFailed(true) })
    return () => { active = false }
  }, [management.loadServices])

  async function save() {
    if (!draft || busy) return
    setBusy(true)
    try {
      if (!await management.save(draft)) { setMessage('Check the name, shift times and exception dates.'); return }
      setDraft(null)
      setMessage('Employee saved.')
      setReload(n => n + 1)
    } catch { setMessage('Unable to save employee.') }
    finally { setBusy(false) }
  }

  return <section role="dialog" aria-modal="true" aria-label="Employee schedules"
    style={{ position: 'fixed', inset: 0, zIndex: 1000, overflowY: 'auto', background: '#fff', color: '#17201e', padding: 20 }}>
    <div style={{ maxWidth: 720, margin: 'auto', display: 'grid', gap: 16 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>{draft ? 'Employee schedule' : 'Employees'}</h2>
        <button type="button" onClick={() => { if (draft) { setDraft(null); setMessage('') } else onClose() }}>Back</button>
      </header>
      {message && <p role="status">{message}</p>}
      {!draft ? <>
        <button type="button" disabled={busy} onClick={() => { setMessage(''); setDraft(newEmployee()) }}>Add employee</button>
        {employees.map(employee => <button type="button" key={employee.id} disabled={busy}
          onClick={() => { setMessage(''); setDraft(structuredClone(employee)) }}>
          {employee.name} · {employee.active ? 'Active' : 'Inactive'}
        </button>)}
        <button type="button" disabled={busy} onClick={() => { setMessage(''); setReload(n => n + 1) }}>Refresh</button>
      </> : <>
        <label>Name <input value={draft.name} maxLength={100} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label><input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })} /> Active</label>
        <h3>Services</h3>
        <label><input type="checkbox" checked={draft.serviceIds == null}
          onChange={e => setDraft({ ...draft, serviceIds: e.target.checked ? null : [] })} /> All services</label>
        {draft.serviceIds != null && <>
          {servicesFailed && <p>Unable to load services.</p>}
          {services.map(service => <label key={service.id}><input type="checkbox"
            checked={draft.serviceIds?.includes(service.id) || false}
            onChange={e => setDraft({ ...draft, serviceIds: e.target.checked
              ? [...(draft.serviceIds || []), service.id]
              : (draft.serviceIds || []).filter(id => id !== service.id) })} /> {service.name}</label>)}
          {(draft.serviceIds || []).filter(id => !services.some(service => service.id === id)).map(id =>
            <button key={id} type="button" onClick={() => setDraft({ ...draft,
              serviceIds: (draft.serviceIds || []).filter(value => value !== id) })}>Remove unavailable service {id}</button>)}
        </>}
        <h3>Weekly schedule</h3>
        {days.map((day, weekday) => {
          const shift = draft.weeklySchedule.find(s => s.weekday === weekday)
          const update = (value: EmployeeShift | null) => setDraft({ ...draft, weeklySchedule: [
            ...draft.weeklySchedule.filter(s => s.weekday !== weekday), ...(value ? [{ ...value, weekday }] : [])
          ] })
          return <fieldset key={day}><legend><label><input type="checkbox" checked={Boolean(shift)}
            onChange={e => update(e.target.checked ? defaultShift() : null)} /> {day}</label></legend>
            {shift && <ShiftFields value={shift} onChange={update} />}
          </fieldset>
        })}
        <h3>Dates and time off</h3>
        {draft.dateExceptions.map((exception, index) => {
          const update = (value: typeof exception) => setDraft({ ...draft,
            dateExceptions: draft.dateExceptions.map((x, i) => i === index ? value : x) })
          return <fieldset key={index}>
            <input aria-label="Date" type="date" value={exception.date} onChange={e => update({ ...exception, date: e.target.value })} />
            <select aria-label="Exception type" value={exception.kind} onChange={e => update(e.target.value === 'off'
              ? { date: exception.date, kind: 'off' } : { date: exception.date, kind: 'work', ...defaultShift() })}>
              <option value="off">Day off</option><option value="work">Special working hours</option>
            </select>
            {exception.kind === 'work' && <ShiftFields value={exception} onChange={value =>
              update({ ...value, date: exception.date, kind: 'work' })} />}
            <button type="button" onClick={() => setDraft({ ...draft, dateExceptions: draft.dateExceptions.filter((_, i) => i !== index) })}>Remove</button>
          </fieldset>
        })}
        <button type="button" onClick={() => setDraft({ ...draft, dateExceptions: [...draft.dateExceptions, { date: '', kind: 'off' }] })}>Add date</button>
        <button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save employee'}</button>
      </>}
    </div>
  </section>
}
