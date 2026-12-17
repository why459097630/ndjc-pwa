'use client'

import React from 'react'
import type { ShowcaseRescheduleActions, ShowcaseRescheduleUiState } from '@/contracts/showcase-ui'
import { NdjcBaseDialog, NdjcPillButton } from '../showcaseCommonComponents'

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
        <label style={{ display: 'grid', gap: 6 }}>
          Date
          <select
            value={state.dateOptions.some(option => option.value === state.date) ? state.date : ''}
            disabled={state.submitting || !state.dateOptions.length}
            onChange={event => actions.onRescheduleDateChange(event.target.value)}
          >
            <option value="" disabled>Select a date</option>
            {state.dateOptions.map(option => (
              <option key={option.value} value={option.value} disabled={!option.available}>
                {option.title} · {option.subtitle}
              </option>
            ))}
          </select>
        </label>
        <div>Available times</div>
        <section style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {state.timeOptions.map(time => (
            <NdjcPillButton key={time} selected={state.time === time} disabled={state.submitting}
              onClick={() => actions.onRescheduleTimeChange(time)}>
              {time}
            </NdjcPillButton>
          ))}
        </section>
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
