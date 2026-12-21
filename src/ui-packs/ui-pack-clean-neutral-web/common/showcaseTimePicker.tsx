'use client'

import React from 'react'
import { createPortal } from 'react-dom'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'
import { NdjcControlPillButton } from './showcaseControls'
import { NdjcFilterBottomSheet } from './showcaseFeedback'

const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

function ClockIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" />
  </svg>
}

function TimeColumn({ label, values, selected, onSelect }: {
  label: string
  values: string[]
  selected: string
  onSelect: (value: string) => void
}) {
  const list = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const container = list.current
    const current = container?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (container && current) container.scrollTop = current.offsetTop - container.clientHeight / 2 + current.clientHeight / 2
  }, [])
  return <div style={{ minWidth: 0, display: 'grid', gap: 8 }}>
    <span style={{ color: APK_EDIT_ITEM_UI.body55, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, fontWeight: 600 }}>{label}</span>
    <div ref={list} role="group" aria-label={label} style={{
      position: 'relative', overflowY: 'auto', overscrollBehavior: 'contain', height: 'min(260px, 38dvh)',
      display: 'flex', flexDirection: 'column', gap: 4, padding: 4, borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
      background: APK_EDIT_ITEM_UI.fieldBackground
    }}>
      {values.map(value => <button key={value} type="button" aria-pressed={selected === value}
        onClick={() => onSelect(value)} style={{
          flex: '0 0 36px', border: 0, borderRadius: 10, cursor: 'pointer', fontSize: 16, fontWeight: 600,
          color: selected === value ? '#fff' : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
          background: selected === value ? NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis : 'transparent'
        }}>{value}</button>)}
    </div>
  </div>
}

export function NdjcTimePicker({ label, value, onChange, disabled = false, isError = false, variant = 'field' }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  isError?: boolean
  variant?: 'field' | 'segment'
}) {
  const [open, setOpen] = React.useState(false)
  const [position, setPosition] = React.useState<{ top: number; left: number } | null>(null)
  const [hour, setHour] = React.useState('00')
  const [minute, setMinute] = React.useState('00')
  const trigger = React.useRef<HTMLButtonElement>(null)
  const panel = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }))
    return () => window.cancelAnimationFrame(frame)
  }, [open])
  React.useEffect(() => {
    if (!open || !position) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, position])
  function show() {
    const parts = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value.split(':') : ['00', '00']
    setHour(parts[0])
    setMinute(parts[1])
    if (window.matchMedia('(min-width: 768px) and (pointer: fine)').matches && trigger.current) {
      const rect = trigger.current.getBoundingClientRect()
      const width = Math.min(320, window.innerWidth - 24)
      const height = Math.min(390, window.innerHeight - 24)
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: Math.max(12, Math.min(rect.bottom + 8 + height <= window.innerHeight - 12
          ? rect.bottom + 8 : rect.top - height - 8, window.innerHeight - height - 12))
      })
    } else setPosition(null)
    setOpen(true)
  }
  function close() {
    setOpen(false)
    window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  const segment = variant === 'segment'
  const title = segment ? label + ' time' : label.replace(/\s*\*$/, '') + ' time'
  const content = <div ref={panel} style={{ display: 'grid', gap: 16 }} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const buttons = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])
    if (event.shiftKey && event.target === buttons[0]) {
      event.preventDefault(); buttons[buttons.length - 1]?.focus()
    } else if (!event.shiftKey && event.target === buttons[buttons.length - 1]) {
      event.preventDefault(); buttons[0]?.focus()
    }
  }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
      <TimeColumn label="Hours" values={hours} selected={hour} onSelect={setHour} />
      <TimeColumn label="Minutes" values={minutes} selected={minute} onSelect={setMinute} />
    </div>
    <NdjcControlPillButton tone="adminAction" active fullWidth onClick={() => {
      onChange(hour + ':' + minute)
      close()
    }}>Done</NdjcControlPillButton>
  </div>
  return <div style={{ display: segment ? 'contents' : 'grid', gap: 7, minWidth: 0 }}>
    {!segment && <span style={{ color: isError ? APK_EDIT_ITEM_UI.error80 : NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
      fontSize: APK_EDIT_ITEM_UI.labelFontSize, lineHeight: APK_EDIT_ITEM_UI.labelLineHeight,
      fontWeight: APK_EDIT_ITEM_UI.labelFontWeight }}>{label}</span>}
    <button ref={trigger} type="button" disabled={disabled} aria-label={segment ? label + ' ' + value : label}
      aria-invalid={isError || undefined} aria-haspopup="dialog" aria-expanded={open}
      onClick={show} style={{
        width: '100%', minWidth: 0, minHeight: APK_EDIT_ITEM_UI.fieldMinHeight, boxSizing: 'border-box',
        border: segment ? 0 : `${APK_EDIT_ITEM_UI.fieldBorderWidth}px solid ${isError ? APK_EDIT_ITEM_UI.fieldErrorBorderColor : APK_EDIT_ITEM_UI.fieldBorderColor}`,
        borderRadius: segment ? 0 : APK_EDIT_ITEM_UI.fieldRadius,
        padding: `${APK_EDIT_ITEM_UI.fieldPaddingY}px ${APK_EDIT_ITEM_UI.fieldPaddingX}px`,
        background: segment ? 'transparent' : APK_EDIT_ITEM_UI.fieldBackground,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis, cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.62 : 1, textAlign: 'left', fontFamily: 'inherit'
      }}>
      {segment ? <>
        <span style={{ color: APK_EDIT_ITEM_UI.body55, fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize, fontWeight: 650 }}>{label}</span>
        <strong style={{ fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, fontWeight: 650 }}>{value || '—'}</strong>
      </> : <>
        <span style={{ fontSize: 16, fontWeight: 500 }}>{value || '—'}</span>
        <span style={{ display: 'inline-flex', color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}><ClockIcon /></span>
      </>}
    </button>
    <NdjcFilterBottomSheet open={open && !position} title={title}
      showHeaderAction={false} showHeaderDivider={false} showApplyButton={false} onClose={close}>
      {content}
    </NdjcFilterBottomSheet>
    {open && position && createPortal(<div onPointerDown={event => {
      if (event.target === event.currentTarget) close()
    }} style={{ position: 'fixed', inset: 0, zIndex: 100000 }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{
        position: 'fixed', ...position, width: 'min(320px, calc(100vw - 24px))', maxHeight: 'calc(100dvh - 24px)',
        overflowY: 'auto', boxSizing: 'border-box', padding: 16, borderRadius: 20,
        background: '#f8f8f7', boxShadow: '0 8px 30px rgba(0, 0, 0, 0.16)'
      }}>
        <div style={{ fontWeight: 700, marginBottom: 12, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong }}>{title}</div>
        {content}
      </div>
    </div>, document.body)}
  </div>
}
