'use client'

import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import React from 'react'
import { createPortal } from 'react-dom'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NdjcFilterBottomSheet } from './showcaseFeedback'
import { NdjcPillButton, NdjcTertiaryButton, ndjcFieldControlStyle } from './showcaseControls'
import { getPickerPopupPosition } from './showcasePickerPosition'
import { usePickerPopupAlignment } from './showcasePickerAlignment'

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const pad = (n: number) => String(n).padStart(2, '0')
function localDate(year: number, month: number, day: number) {
  const date = new Date(0)
  date.setHours(12, 0, 0, 0)
  date.setFullYear(year, month, day)
  return date
}
function dateValue(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = localDate(year, month - 1, day)
  return year > 0 && dateValue(date) === value ? date : null
}

export function CalendarIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2" />
  </svg>
}

export function NdjcDatePicker({ label, value, onChange, hideLabel = false, iconOnly = false, compact = false, disabled = false, isError = false,
  open: controlledOpen, onOpenChange, renderTrigger, availability, todayValue }: {
  label: string
  value: string
  onChange: (value: string) => void
  hideLabel?: boolean
  iconOnly?: boolean
  compact?: boolean
  disabled?: boolean
  isError?: boolean
  todayValue?: string
  availability?: { status: 'loading' | 'ready' | 'error'; dates: readonly string[]; refreshFailed?: boolean; onRetry?: () => void }
  open?: boolean
  onOpenChange?: (open: boolean) => void
  renderTrigger?: (props: { ref: React.RefObject<HTMLButtonElement | null>; open: boolean; show: () => void }) => React.ReactNode
}) {
  const [internalOpen, setInternalOpen] = React.useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = React.useCallback((next: boolean) => {
    setInternalOpen(next)
    onOpenChange?.(next)
  }, [onOpenChange])
  const [position, setPosition] = React.useState<ReturnType<typeof getPickerPopupPosition> | null>(null)
  const [month, setMonth] = React.useState(() => new Date())
  const [monthMode, setMonthMode] = React.useState(false)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const popup = React.useRef<HTMLDivElement>(null)
  usePickerPopupAlignment(open, position, setPosition, trigger, popup, 288)
  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const today = todayValue ?? dateValue(new Date())
  const canSelect = (date: string) => !availability ||
    (availability.status === 'ready' && availability.dates.includes(date))
  const close = React.useCallback(() => {
    setOpen(false)
    window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }, [setOpen])
  function show() {
    setOpen(true)
  }
  React.useLayoutEffect(() => {
    if (!open) return
    setMonth(parseDate(value) ?? new Date())
    setMonthMode(false)
    setPosition(window.matchMedia('(min-width: 768px) and (pointer: fine)').matches && trigger.current
      ? getPickerPopupPosition(trigger.current, 288, 370) : null)
  }, [open, value])
  function select(next: string) {
    if (next && !canSelect(next)) return
    onChange(next)
    close()
  }
  function move(delta: number) {
    const next = localDate(year + (monthMode ? delta : 0), monthIndex + (monthMode ? 0 : delta), 1)
    if (next.getFullYear() >= 1 && next.getFullYear() <= 9999) setMonth(next)
  }
  React.useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]:not(:disabled)')
        ?? panel.current?.querySelector<HTMLElement>('[data-calendar-day]:not(:disabled)')
        ?? panel.current?.querySelector<HTMLElement>('button:not(:disabled)')
      target?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open])
  React.useEffect(() => {
    if (!open || !position) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close() }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, position, close])

  const offset = (localDate(year, monthIndex, 1).getDay() + 6) % 7
  const days = localDate(year, monthIndex + 1, 0).getDate()
  const content = <div ref={panel} style={{ width: '100%', maxWidth: 288, margin: '0 auto', display: 'grid', gap: 10 }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return
      const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && event.target === buttons[0]) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); buttons[0]?.focus() }
    }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
      <button type="button" data-calendar-year={year} onClick={() => setMonthMode(!monthMode)} aria-label={monthMode ? 'Choose year' : 'Choose month'}
        style={{ border: 0, background: 'transparent', color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,  cursor: 'pointer' , ...NDJC_TEXT_STYLES.button }}>
        {monthMode ? year : `${months[monthIndex]} ${year}`} ▾
      </button>
      <div style={{ display: 'flex', gap: 4 }}>
        {[-1, 1].map(delta => <button key={delta} type="button"
          aria-label={`${delta < 0 ? 'Previous' : 'Next'} ${monthMode ? 'year' : 'month'}`} onClick={() => move(delta)}
          style={{ width: 32, height: 32, border: 0, borderRadius: 10, background: APK_EDIT_ITEM_UI.fieldBackground,
            color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,  cursor: 'pointer',
  ...NDJC_TEXT_STYLES.button
}}>{delta < 0 ? '‹' : '›'}</button>)}
      </div>
    </div>
    {monthMode ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
      {months.map((name, index) => <button key={name} type="button" aria-pressed={index === monthIndex}
        onClick={() => { setMonth(localDate(year, index, 1)); setMonthMode(false) }}
        style={{ minHeight: 36, border: 0, borderRadius: 10, cursor: 'pointer',
          background: index === monthIndex ? NDJC_UI_COLORS.accent : 'transparent',
          color: index === monthIndex ? NDJC_UI_COLORS.cardBackground : NDJC_UI_COLORS.titleText,
  ...NDJC_TEXT_STYLES.button
}}>{name.slice(0, 3)}</button>)}
    </div> : <div data-calendar-month={`${String(year).padStart(4, '0')}-${pad(monthIndex + 1)}`}
      style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
      {weekdays.map(day => <span key={day} style={{ textAlign: 'center', color: NDJC_UI_COLORS.mutedControlText,
        fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, fontWeight: NDJC_TEXT.weights.medium }}>{day}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`empty-${i}`} />)}
      {Array.from({ length: days }, (_, i) => {
        const date = dateValue(localDate(year, monthIndex, i + 1))
        const selected = date === value
        return <button key={date} type="button" data-calendar-day aria-label={date} aria-pressed={selected} disabled={!canSelect(date)}
          onClick={() => select(date)} style={{ minWidth: 0, minHeight: 32, padding: 0, border: 0, borderRadius: 10,
            cursor: canSelect(date) ? 'pointer' : 'not-allowed',
            color: !canSelect(date) ? NDJC_UI_COLORS.disabledText : selected ? NDJC_UI_COLORS.cardBackground : NDJC_UI_COLORS.titleText,
            background: !canSelect(date) ? 'transparent' : selected ? NDJC_UI_COLORS.accent : date === today ? NDJC_UI_COLORS.inputBackground : 'transparent',
  ...NDJC_TEXT_STYLES.button
}}>{i + 1}</button>
      })}
    </div>}
    {availability?.status === 'loading' && <span role="status">Loading booking dates...</span>}
    {availability?.status === 'error' && <div role="alert" style={{ display: 'grid', gap: 8 }}>
      <span>Unable to load booking dates.</span>
      {availability.onRetry && <NdjcPillButton selected={false} onClick={availability.onRetry}>Retry</NdjcPillButton>}
    </div>}
    {availability?.refreshFailed && <div role="alert" style={{ display: 'grid', gap: 8 }}>
      <span>Unable to refresh booking dates. Showing saved dates.</span>
      {availability.onRetry && <NdjcPillButton selected={false} onClick={availability.onRetry}>Retry</NdjcPillButton>}
    </div>}
    {availability?.status === 'ready' && !availability.dates.length && <span role="status">No booking dates available.</span>}
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      <NdjcTertiaryButton fullWidth onClick={() => select('')}>Clear</NdjcTertiaryButton>
      <NdjcTertiaryButton fullWidth disabled={!canSelect(today)} onClick={() => select(today)}>Today</NdjcTertiaryButton>
    </div>
  </div>
  return <div style={{ display: 'grid', gap: 7, minWidth: 0 }}>
    {!hideLabel && <span style={{ color: isError ? APK_EDIT_ITEM_UI.error80 : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
      fontSize: APK_EDIT_ITEM_UI.labelFontSize, fontWeight: APK_EDIT_ITEM_UI.labelFontWeight }}>{label}</span>}
    {renderTrigger ? renderTrigger({ ref: trigger, open, show }) :
    <button ref={trigger} type="button" aria-label={label} aria-invalid={isError || undefined} aria-haspopup="dialog"
      aria-expanded={open} disabled={disabled} onClick={show} style={{ ...ndjcFieldControlStyle(open, isError, disabled), display: 'flex',
        ...(iconOnly
          ? { width: compact ? 40 : 48, height: compact ? 40 : 48, padding: 0, justifyContent: 'center', flexShrink: 0 }
          : { height: APK_EDIT_ITEM_UI.fieldSingleLineHeight, minHeight: APK_EDIT_ITEM_UI.fieldSingleLineHeight, padding: '0 14px' }),
        ...(compact && iconOnly ? { minHeight: 40, border: '2px solid transparent', backgroundClip: 'padding-box' } : {}),
        alignItems: 'center', justifyContent: iconOnly ? 'center' : 'space-between', gap: 8, fontFamily: 'inherit', fontSize: NDJC_TEXT.sizes.label,
        color: disabled ? NDJC_UI_COLORS.disabledText : value ? NDJC_UI_COLORS.titleText : NDJC_UI_COLORS.mutedControlText,
        cursor: disabled ? 'not-allowed' : 'pointer' }}>
      {!iconOnly && <span>{value || 'YYYY-MM-DD'}</span>}<span style={{ display: 'inline-flex', color: disabled ? NDJC_UI_COLORS.disabledText : NDJC_UI_COLORS.mutedControlText }}><CalendarIcon /></span>
    </button>}
    {open && !position && createPortal(<NdjcFilterBottomSheet open title="Select date" showHeaderAction={false}
      showHeaderDivider={false} showApplyButton={false} onClose={close}>{content}</NdjcFilterBottomSheet>, document.body)}
    {open && position && createPortal(<div onPointerDown={event => { if (event.target === event.currentTarget) close() }}
      style={{ position: 'fixed', inset: 0, zIndex: 100000 }}>
      <div ref={popup} role="dialog" aria-modal="true" aria-label="Select date" style={{ position: 'fixed', ...position,
        maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto', boxSizing: 'border-box', padding: 12, borderRadius: 20,
        background: NDJC_UI_COLORS.sheetBackground, boxShadow: '0 8px 30px rgba(0, 0, 0, 0.16)' }}>{content}</div>
    </div>, document.body)}
  </div>
}
