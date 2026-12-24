'use client'

import React from 'react'
import type { ShowcaseRescheduleActions, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'
import { NdjcBaseDialog, NdjcPillButton, NdjcSelectField } from '../showcaseCommonComponents'
import { NDJC_GLOBAL_UI_TOKENS } from '../common/showcaseTokens'

export function ShowcaseRescheduleDialog({ state, actions }: {
  state: ShowcaseRescheduleUiState | null | undefined
  actions: ShowcaseRescheduleActions
}) {
  if (!state) return null

  const canSubmit = Boolean(state.date && state.time && state.timeOptions.includes(state.time))
  return (
    <NdjcBaseDialog
      title="Reschedule booking"
      confirmText="Save new time"
      cancelText="Cancel"
      confirmEnabled={canSubmit}
      confirmLoading={state.submitting}
      onConfirm={() => { void actions.onSubmitReschedule() }}
      onCancel={actions.onCloseReschedule}
      onDismissRequest={actions.onCloseReschedule}
    >
      <section style={{ display: 'grid', gap: 12 }}>
          <NdjcSelectField label="Date"
            value={state.dateOptions.some(option => option.value === state.date) ? state.date : ''}
            disabled={state.submitting || !state.dateOptions.length}
            onChange={actions.onRescheduleDateChange}
          >
            <option value="" disabled>Select a date</option>
            {state.dateOptions.map(option => (
              <option key={option.value} value={option.value} disabled={!option.available}>
                {option.title} · {option.subtitle}
              </option>
            ))}
          </NdjcSelectField>
        <p style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted, fontSize: 12 }}>
          Contact the customer using the booking details or PWA chat and get their agreement before saving.
          If a deposit was paid, explain that the refund deadline will change.
        </p>
        <div>Available times</div>
        <section style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {state.timeOptions.map(time => (
            <NdjcPillButton key={time} selected={state.time === time} disabled={state.submitting}
              onClick={() => actions.onRescheduleTimeChange(time)}>
              {time}
            </NdjcPillButton>
          ))}
        </section>
        {state.refundDeadlinePreview && <p role="status" style={{ margin: 0, fontSize: 12, color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted }}>
          {state.refundDeadlinePreview}{state.refundDeadlinePassed ? ' · This deadline has already passed.' : ''}
        </p>}
        {state.date && !state.timeOptions.length && !state.message ? <p>No available times for this date.</p> : null}
        {state.message ? <p role="status">{state.message}</p> : null}
        {state.failed ? (
          <button type="button" disabled={state.submitting} onClick={actions.onRefreshReschedule}>
            Retry availability
          </button>
        ) : null}
      </section>
    </NdjcBaseDialog>
  )
}
