'use client'

import React from 'react'
import { createPortal } from 'react-dom'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NdjcFilterBottomSheet } from './showcaseFeedback'
import { NdjcPillButton } from './showcaseControls'
import { getPickerPopupPosition } from './showcasePickerPosition'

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

function CalendarIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2" />
  </svg>
}

export function NdjcDatePicker({ label, value, onChange, hideLabel = false, disabled = false, isError = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  hideLabel?: boolean
  disabled?: boolean
  isError?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const [position, setPosition] = React.useState<ReturnType<typeof getPickerPopupPosition> | null>(null)
  const [month, setMonth] = React.useState(() => new Date())
  const [monthMode, setMonthMode] = React.useState(false)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  const popup = React.useRef<HTMLDivElement>(null)
  const hasPopup = position !== null
  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const today = dateValue(new Date())
  const close = React.useCallback(() => {
    setOpen(false)
    window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }, [])
  function show() {
    setMonth(parseDate(value) ?? new Date())
    setMonthMode(false)
    setPosition(window.matchMedia('(min-width: 768px) and (pointer: fine)').matches && trigger.current
      ? getPickerPopupPosition(trigger.current, 288, 370) : null)
    setOpen(true)
  }
  function select(next: string) {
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
      const target = panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?? panel.current?.querySelector<HTMLElement>('[data-calendar-day]')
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
  React.useLayoutEffect(() => {
    if (!open || !hasPopup || !popup.current || !trigger.current) return
    const popupElement = popup.current
    const triggerElement = trigger.current
    const alignPopup = () => {
      const height = popupElement.getBoundingClientRect().height
      if (!height) return
      const next = getPickerPopupPosition(triggerElement, 288, height)
      setPosition(previous => previous && previous.top === next.top && previous.left === next.left && previous.width === next.width
        ? previous : next)
    }
    alignPopup()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(alignPopup)
    observer?.observe(popupElement)
    window.addEventListener('resize', alignPopup)
    window.addEventListener('scroll', alignPopup, true)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', alignPopup)
      window.removeEventListener('scroll', alignPopup, true)
    }
  }, [open, hasPopup])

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
        style={{ border: 0, background: 'transparent', color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontWeight: 700, cursor: 'pointer' }}>
        {monthMode ? year : `${months[monthIndex]} ${year}`} ▾
      </button>
      <div style={{ display: 'flex', gap: 4 }}>
        {[-1, 1].map(delta => <button key={delta} type="button"
          aria-label={`${delta < 0 ? 'Previous' : 'Next'} ${monthMode ? 'year' : 'month'}`} onClick={() => move(delta)}
          style={{ width: 32, height: 32, border: 0, borderRadius: 10, background: APK_EDIT_ITEM_UI.fieldBackground,
            color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, fontSize: 20, cursor: 'pointer' }}>{delta < 0 ? '‹' : '›'}</button>)}
      </div>
    </div>
    {monthMode ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
      {months.map((name, index) => <button key={name} type="button" aria-pressed={index === monthIndex}
        onClick={() => { setMonth(localDate(year, index, 1)); setMonthMode(false) }}
        style={{ minHeight: 36, border: 0, borderRadius: 10, cursor: 'pointer',
          background: index === monthIndex ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : APK_EDIT_ITEM_UI.fieldBackground,
          color: index === monthIndex ? '#fff' : NDJC_GLOBAL_UI_TOKENS.colors.textStrong }}>{name.slice(0, 3)}</button>)}
    </div> : <div data-calendar-month={`${String(year).padStart(4, '0')}-${pad(monthIndex + 1)}`}
      style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
      {weekdays.map(day => <span key={day} style={{ textAlign: 'center', color: APK_EDIT_ITEM_UI.body55,
        fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, fontWeight: 600 }}>{day}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`empty-${i}`} />)}
      {Array.from({ length: days }, (_, i) => {
        const date = dateValue(localDate(year, monthIndex, i + 1))
        const selected = date === value
        return <button key={date} type="button" data-calendar-day aria-label={date} aria-pressed={selected}
          onClick={() => select(date)} style={{ minWidth: 0, minHeight: 32, padding: 0, border: 0, borderRadius: 10,
            cursor: 'pointer', fontSize: 14, fontWeight: selected || date === today ? 700 : 500,
            color: selected ? '#fff' : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
            background: selected ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : date === today ? APK_EDIT_ITEM_UI.fieldBackground : 'transparent' }}>{i + 1}</button>
      })}
    </div>}
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      <NdjcPillButton selected={false} onClick={() => select('')}>Clear</NdjcPillButton>
      <NdjcPillButton selected={false} onClick={() => select(today)}>Today</NdjcPillButton>
    </div>
  </div>
  return <div style={{ display: 'grid', gap: 7, minWidth: 0 }}>
    {!hideLabel && <span style={{ color: isError ? APK_EDIT_ITEM_UI.error80 : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
      fontSize: APK_EDIT_ITEM_UI.labelFontSize, fontWeight: APK_EDIT_ITEM_UI.labelFontWeight }}>{label}</span>}
    <button ref={trigger} type="button" aria-label={label} aria-invalid={isError || undefined} aria-haspopup="dialog"
      aria-expanded={open} disabled={disabled} onClick={show} style={{ width: '100%', minWidth: 0,
        minHeight: APK_EDIT_ITEM_UI.fieldMinHeight, boxSizing: 'border-box',
        padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
        border: `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${isError ? APK_EDIT_ITEM_UI.fieldErrorBorderColor : APK_EDIT_ITEM_UI.fieldBorderColor}`,
        borderRadius: APK_EDIT_ITEM_UI.fieldRadius, background: APK_EDIT_ITEM_UI.fieldBackground, display: 'flex',
        alignItems: 'center', justifyContent: 'space-between', gap: 8, fontFamily: 'inherit', fontSize: 16,
        color: value ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : APK_EDIT_ITEM_UI.body55, cursor: disabled ? 'not-allowed' : 'pointer' }}>
      <span>{value || 'YYYY-MM-DD'}</span><span style={{ display: 'inline-flex', color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}><CalendarIcon /></span>
    </button>
    <NdjcFilterBottomSheet open={open && !position} title="Select date" showHeaderAction={false}
      showHeaderDivider={false} showApplyButton={false} onClose={close}>{content}</NdjcFilterBottomSheet>
    {open && position && createPortal(<div onPointerDown={event => { if (event.target === event.currentTarget) close() }}
      style={{ position: 'fixed', inset: 0, zIndex: 100000 }}>
      <div ref={popup} role="dialog" aria-modal="true" aria-label="Select date" style={{ position: 'fixed', ...position,
        maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto', boxSizing: 'border-box', padding: 12, borderRadius: 20,
        background: '#f8f8f7', boxShadow: '0 8px 30px rgba(0, 0, 0, 0.16)' }}>{content}</div>
    </div>, document.body)}
  </div>
}
