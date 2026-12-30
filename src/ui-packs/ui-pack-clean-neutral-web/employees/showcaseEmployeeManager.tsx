'use client'

import { NdjcSecondaryButton } from '../common/showcaseControls'
import { NdjcCollapsibleWorkspaceHeader, useNdjcCollapsibleAdminHeader } from '../common/showcaseCollapsibleWorkspace'

import { NdjcOptionChip } from '../common/showcaseOptionChip'

import { NDJC_UI_COLORS } from '../common/showcaseColorConfig'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { NdjcListContent } from '../common/showcaseLayout'

import { EditItemFieldBlock } from '../common/showcaseEditItem'

import React from 'react'
import type {
  EmployeeRemovalPlan,
  EmployeeOption,
  EmployeeShift,
  ShowcaseEmployee,
  ShowcaseEmployeeManagerActions
} from '../../../contracts/showcase-ui/employees'
import {
  APK_EDIT_ITEM_UI,
  APK_SHOWCASE_ITEM_UI,
  APK_SHELL_UI,
  NDJC_GLOBAL_UI_TOKENS,
  EditItemSectionCard,
  EditItemSectionTitle,
  DeleteConfirmDialog,
  NdjcAdminEntryIcon,
  NdjcBaseDialog,
  NdjcCardBackButton,
  NdjcControlPillButton,
  NdjcDatePicker,
  NdjcInlineEmptyState,
  NdjcCatalogItemCard,
  NdjcNoMoreListFooter,
  NdjcPillButton,
  NdjcLoadingStatus,
  NdjcListLoadingStatus,
  NdjcTextField,
  NdjcTimePicker,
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

function EmployeeTrashIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" />
    </svg>
  )
}

function EmployeeField({ error, children }: { error?: string; children: React.ReactNode }) {
  return <EditItemFieldBlock as="div" data-employee-error={error ? 'true' : undefined}
    style={{ gap: 6 }} error={error}>{children}</EditItemFieldBlock>
}

function ShiftFields({ value, onChange, errors = {}, prefix = '' }: {
  value: EmployeeShift
  onChange: (value: EmployeeShift) => void
  errors?: Record<string, string>
  prefix?: string
}) {
  const error = (field: string) => errors[prefix + '.' + field]
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={fieldGrid}>
        <EmployeeField error={error('start')}>
          <NdjcTimePicker label="Start *" value={value.start} isError={Boolean(error('start'))}
            onChange={start => onChange({ ...value, start })} />
        </EmployeeField>
        <EmployeeField error={error('end')}>
          <NdjcTimePicker label="End *" value={value.end} isError={Boolean(error('end'))}
            onChange={end => onChange({ ...value, end })} />
        </EmployeeField>
      </div>
      <NdjcToggleRow label="Break" checked={Boolean(value.breakStart || value.breakEnd)}
        onChange={enabled => onChange({
          ...value, breakStart: enabled ? '12:00' : undefined, breakEnd: enabled ? '13:00' : undefined
        })} />
      {(value.breakStart || value.breakEnd) && (
        <div style={fieldGrid}>
          <EmployeeField error={error('breakStart')}>
            <NdjcTimePicker label="Break starts *" value={value.breakStart || ''} isError={Boolean(error('breakStart'))}
              onChange={breakStart => onChange({ ...value, breakStart })} />
          </EmployeeField>
          <EmployeeField error={error('breakEnd')}>
            <NdjcTimePicker label="Break ends *" value={value.breakEnd || ''} isError={Boolean(error('breakEnd'))}
              onChange={breakEnd => onChange({ ...value, breakEnd })} />
          </EmployeeField>
        </div>
      )}
    </div>
  )
}

function EmployeeList({
  employees, busy, loaded, loadFailed, readOnly, onAdd, onOpen, onRetry, onDelete
}: {
  employees: ShowcaseEmployee[]
  busy: boolean
  loaded: boolean
  loadFailed: boolean
  readOnly?: boolean
  onAdd: () => void
  onOpen: (employee: ShowcaseEmployee) => void
  onRetry: () => void
  onDelete: (employee: ShowcaseEmployee) => void
}) {
  const {
    collapsed, headerRef, headerBottomPadding, headerTotalHeight, listTopPadding, handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    measureKey: [employees.length, busy, loadFailed, readOnly].join('|')
  })

  return (
    <section style={{ position: 'relative', width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      <section onScroll={handleCollapseScroll} className="ndjc-apk-admin-employees-list ndjc-workspace-scroll"
        style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden',
          overflowAnchor: 'none', WebkitOverflowScrolling: 'touch', boxSizing: 'border-box',
          padding: `${listTopPadding}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px + env(safe-area-inset-bottom))`,
          background: NDJC_UI_COLORS.pageBackground }}>
        <NdjcListContent style={{ minHeight: '100%', display: 'flex', flexDirection: 'column',
          gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap }}>
          {busy && !loaded && !employees.length && <NdjcListLoadingStatus text="Loading employees…" />}
          {loadFailed && (
            <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.fieldGap }}>
              <p role="alert" style={{ margin: 0 }}>Unable to load employees.</p>
              <NdjcSecondaryButton fullWidth disabled={busy} onClick={onRetry}>
                Retry
              </NdjcSecondaryButton>
            </div>
          )}
          {(!busy || loaded) && !loadFailed && !employees.length && (
            <div style={{ flex: '1 1 auto', minHeight: 120, display: 'grid' }}>
              <NdjcInlineEmptyState title="No employees yet" message="Add an employee to manage services and working hours."
                verticalPadding={0} fillParentMaxSize />
            </div>
          )}
          {employees.map(employee => (
            <NdjcCatalogItemCard key={employee.id} title={employee.name}
              mediaContent={<span style={{ display: 'grid', placeItems: 'center', color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}>
                <NdjcAdminEntryIcon name="employees" />
              </span>}
              bottom={<span style={{ color: APK_EDIT_ITEM_UI.body55, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize }}>
                {employee.active ? 'Active · View schedule' : 'Inactive · View schedule'}
              </span>}
              trailing={!readOnly && (
                <span onKeyDown={event => event.stopPropagation()}>
                  <NdjcCardBackButton iconOnly label={`Delete ${employee.name}`} iconTint={NDJC_GLOBAL_UI_TOKENS.colors.danger}
                    icon={<EmployeeTrashIcon />} onClick={busy ? undefined : () => onDelete(employee)} />
                </span>
              )}
              onOpen={busy ? undefined : () => onOpen(employee)} />
          ))}
          {!busy && !loadFailed && employees.length > 0 && <NdjcNoMoreListFooter text="No more employees" />}
        </NdjcListContent>
      </section>
      <NdjcCollapsibleWorkspaceHeader
        className="ndjc-apk-admin-employees-header" height={headerTotalHeight} bottomPadding={headerBottomPadding}
        collapsed={collapsed} contentRef={headerRef}
      >
        <section ref={headerRef} style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'flex', flexDirection: 'column',
          gap: collapsed ? NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.collapsedControlGap : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap }}>
          <div style={{ display: 'grid', gap: collapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint,
                  marginBottom: collapsed ? 0 : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.titleToControls - NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap }}>
            <NdjcPageTitle style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
              transformOrigin: 'left top', transform: collapsed ? 'scale(0.78)' : 'scale(1)',
              transition: 'transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)' }}>Employees</NdjcPageTitle>
            <p aria-hidden={collapsed} style={{ margin: 0, color: APK_EDIT_ITEM_UI.body70,
              fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
              height: collapsed ? 0 : 21, overflow: 'hidden', opacity: collapsed ? 0 : 1,
              transform: collapsed ? 'translateY(-4px)' : 'translateY(0)',
              transition: 'opacity var(--ndjc-workspace-fade-duration) var(--ndjc-workspace-easing), transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)' }}>
              Manage employee services and working hours.
            </p>
            <span style={{ color: APK_EDIT_ITEM_UI.body55, whiteSpace: 'nowrap',
              fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight }}>
              {(busy || loadFailed) && !employees.length ? '— employees' : `${employees.length} ${employees.length === 1 ? 'employee' : 'employees'}`}
            </span>
          </div>
          <NdjcControlPillButton tone="adminAction" active={!busy && !readOnly} fullWidth disabled={busy || readOnly} onClick={onAdd}>
            Add employee
          </NdjcControlPillButton>
        </section>
      </NdjcCollapsibleWorkspaceHeader>
    </section>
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
  const [loaded, setLoaded] = React.useState(false)
  const [loadFailed, setLoadFailed] = React.useState(false)
  const [reload, setReload] = React.useState(0)
  const [pendingDelete, setPendingDelete] = React.useState<ShowcaseEmployee | null>(null)
  const [deleting, setDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState('')
  const [removalPlan, setRemovalPlan] = React.useState<EmployeeRemovalPlan | null>(null)
  const deleteRequest = React.useRef(0)
  const [validationAttempt, setValidationAttempt] = React.useState(0)
  const formRef = React.useRef<HTMLElement | null>(null)
  const initial = React.useRef('')
  const [exitTarget, setExitTarget] = React.useState<'back' | 'home' | null>(null)
  function startDraft(value: ShowcaseEmployee) {
    initial.current = JSON.stringify(value)
    setMessage('')
    setValidationAttempt(0)
    setDraft(value)
  }

  const errors = draft ? management.validate(draft) : {}
  const valid = Object.keys(errors).length === 0
  const visibleErrors = validationAttempt ? errors : {}

  React.useEffect(() => {
    if (!validationAttempt) return
    const frame = window.requestAnimationFrame(() => {
      const field = formRef.current?.querySelector<HTMLElement>('[data-employee-error="true"]')
      if (!field) return
      field.scrollIntoView({ behavior: 'smooth', block: 'center' })
      field.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [validationAttempt])

  React.useEffect(() => {
    let active = true
    const cached = management.readCached?.()
    setEmployees(cached ?? [])
    setLoaded(cached !== undefined)
    setBusy(cached === undefined)
    setLoadFailed(false)
    void management.load().then(rows => { if (active) { setEmployees(rows); setLoaded(true) } })
      .catch(() => { if (active) setLoadFailed(true) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [management.load, reload, actions.refreshRevision])

  React.useEffect(() => {
    if (draft?.serviceIds == null) return
    let active = true
    const cached = management.readCachedServices?.()
    setServices(cached ?? [])
    setServicesFailed(false)
    setServicesLoaded(cached !== undefined)
    void management.loadServices().then(rows => {
      if (active) { setServices(rows); setServicesLoaded(true) }
    }).catch(() => { if (active) setServicesFailed(true) })
    return () => { active = false }
  }, [management.loadServices, draft?.serviceIds == null, actions.refreshRevision])

  async function save() {
    if (!draft || busy) return
    if (!valid) {
      setValidationAttempt(n => n + 1)
      return
    }
    setBusy(true)
    setMessage('')
    try {
      if (!await management.save(draft)) {
        setMessage('Check the name, shift times and exception dates.')
        return
      }
      setDraft(null)
      setReload(n => n + 1)
    } catch (error) {
      setMessage(error instanceof Error && error.message.includes('another device') ? error.message : 'Unable to save employee.')
    } finally {
      setBusy(false)
    }
  }

  function requestEmployeeRemoval(employee: ShowcaseEmployee) {
    const request = ++deleteRequest.current
    setDeleteError('')
    setRemovalPlan(null)
    setPendingDelete(employee)
    void management.removalPlan(employee).then(plan => {
      if (request === deleteRequest.current) setRemovalPlan(plan)
    }).catch(error => {
      if (request === deleteRequest.current) setDeleteError(error instanceof Error ? error.message : 'Unable to check employee appointments.')
    })
  }

  async function deleteEmployee() {
    if (!pendingDelete || !removalPlan || removalPlan === 'blocked' || deleting || actions.readOnly) return
    setDeleting(true)
    setDeleteError('')
    try {
      await management.remove(pendingDelete)
      setEmployees(rows => rows.filter(row => row.id !== pendingDelete.id))
      setPendingDelete(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete employee. Please try again.'
      setDeleteError(message)
      if (message.includes('upcoming appointments')) setRemovalPlan('blocked')
    } finally {
      setDeleting(false)
    }
  }

  function leave(target: 'back' | 'home') {
    if (busy && draft) return
    if (draft && JSON.stringify(draft) !== initial.current) { setExitTarget(target); return }
    if (draft && target === 'back') { setDraft(null); setMessage(''); return }
    if (target === 'home') actions.onBackToHome()
    else actions.onBack()
  }
  function discard() {
    const target = exitTarget
    setExitTarget(null); setDraft(null); setMessage('')
    if (target === 'home') actions.onBackToHome()
  }

  return (
    <NdjcUnifiedBackground className="ndjc-apk-admin-employees-screen"
      topNav={{ onBack: () => leave('back'), onHome: () => leave('home') }}>
      {!draft ? (
        <EmployeeList employees={employees} busy={busy} loaded={loaded} loadFailed={loadFailed}
          readOnly={actions.readOnly} onAdd={() => startDraft(newEmployee())}
          onOpen={employee => startDraft(structuredClone(employee))}
          onDelete={requestEmployeeRemoval}
          onRetry={() => { setMessage(''); setReload(n => n + 1) }} />
      ) : (
      <section ref={formRef} style={{ width: '100%', height: '100%', minHeight: 0, overflowY: 'auto',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
        boxSizing: 'border-box', WebkitOverflowScrolling: 'touch' }}>
        <div style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
          <NdjcPageTitle style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary }}>
            Employee schedule
          </NdjcPageTitle>
          {message && <p role="status" style={{ margin: 0, color: APK_EDIT_ITEM_UI.body55 }}>{message}</p>}
          <>
            <fieldset disabled={busy || actions.readOnly} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
              <EditItemSectionCard>
                <EditItemSectionTitle title="Employee details" subtitle="Fields marked * are required." />
                <EmployeeField error={visibleErrors.name}>
                  <NdjcTextField label="Name *" value={draft.name} isError={Boolean(visibleErrors.name)}
                    onChange={name => setDraft({ ...draft, name: name.slice(0, 100) })} />
                </EmployeeField>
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
                    {!servicesLoaded && !servicesFailed && <NdjcLoadingStatus text="Loading services…" />}
                    {servicesLoaded && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {services.map(service => (
                          <NdjcOptionChip key={service.id} selected={draft.serviceIds?.includes(service.id)}
                            onClick={() => {
                              const ids = draft.serviceIds || []
                              setDraft({ ...draft, serviceIds: ids.includes(service.id)
                                ? ids.filter(id => id !== service.id) : [...ids, service.id] })
                            }}>{service.name}</NdjcOptionChip>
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
                      {shift && <ShiftFields value={shift} onChange={update} errors={visibleErrors} prefix={'week.' + weekday} />}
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
                    <div key={index} style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.fieldGap,
                      borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`, paddingBottom: 12 }}>
                      <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
                        fontSize: APK_EDIT_ITEM_UI.labelFontSize, fontWeight: APK_EDIT_ITEM_UI.labelFontWeight }}>
                        Date {index + 1} *
                      </span>
                      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto',
                        alignItems: 'center', gap: APK_EDIT_ITEM_UI.fieldGap }}>
                        <EmployeeField error={visibleErrors['date.' + index]}>
                          <NdjcDatePicker label="Date *" hideLabel value={exception.date}
                            isError={Boolean(visibleErrors['date.' + index])}
                            onChange={date => update({ ...exception, date })} />
                        </EmployeeField>
                        <NdjcCardBackButton iconOnly label={`Remove date ${index + 1}`} icon={<EmployeeTrashIcon />}
                          onClick={() => setDraft({ ...draft,
                            dateExceptions: draft.dateExceptions.filter((_, i) => i !== index) })} />
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <NdjcOptionChip selected={exception.kind === 'off'} onClick={() => update({
                          date: exception.date, kind: 'off'
                        })}>Day off</NdjcOptionChip>
                        <NdjcOptionChip selected={exception.kind === 'work'} onClick={() => update({
                          date: exception.date, kind: 'work', ...defaultShift()
                        })}>Special working hours</NdjcOptionChip>
                      </div>
                      {exception.kind === 'work' && <ShiftFields value={exception} errors={visibleErrors}
                        prefix={'date.' + index} onChange={value =>
                          update({ ...value, date: exception.date, kind: 'work' })} />}
                    </div>
                  )
                })}
                <NdjcControlPillButton tone="normal" shape="adminAction" fullWidth onClick={() => setDraft({ ...draft,
                  dateExceptions: [...draft.dateExceptions, { date: '', kind: 'off' }] })}>
                  <span aria-hidden="true" style={{ display: 'inline-flex', verticalAlign: 'middle', marginRight: 4 }}>
                    <NdjcAdminEntryIcon name="add" />
                  </span>
                  Add date
                </NdjcControlPillButton>
              </EditItemSectionCard>
              {visibleErrors.schedule && (
                <EmployeeField error={visibleErrors.schedule}><span>Employee schedule</span></EmployeeField>
              )}
              <NdjcControlPillButton tone="adminAction" active={!busy && !actions.readOnly} isLoading={busy}
                fullWidth disabled={busy || actions.readOnly} onClick={() => void save()}>
                {busy ? 'Saving…' : 'Save employee'}
              </NdjcControlPillButton>
            </fieldset>
          </>
        </div>
      </section>
      )}
      {exitTarget && <NdjcBaseDialog title="Discard unsaved changes?"
        message="You have unsaved employee changes. Leave and discard them?"
        confirmText="Discard" dismissText="Stay" destructiveConfirm
        onConfirmClick={discard} onDismissClick={() => setExitTarget(null)} onDismissRequest={() => setExitTarget(null)} />}
      {pendingDelete && <DeleteConfirmDialog title="Delete employee?"
        message={deleteError || (removalPlan === null ? 'Checking appointments…'
          : removalPlan === 'blocked' ? 'This employee has upcoming appointments. Please reassign or cancel them before deleting this employee.'
          : removalPlan === 'archive' ? `Archive ${pendingDelete.name}? Their name will remain on past appointments.`
          : `Delete ${pendingDelete.name}? This employee has no linked appointments.`)}
        confirmText={deleting ? 'Deleting…' : removalPlan === 'archive' ? 'Archive' : 'Delete'}
        confirmEnabled={Boolean(removalPlan && removalPlan !== 'blocked' && !deleting && !actions.readOnly)}
        onConfirm={() => void deleteEmployee()}
        onCancel={() => { if (!deleting) { ++deleteRequest.current; setPendingDelete(null); setDeleteError(''); setRemovalPlan(null) } }} />}
    </NdjcUnifiedBackground>
  )
}
