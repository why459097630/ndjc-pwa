'use client'

import React from 'react'
import type { CloudRenewalActions, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton,
  EditItemSectionCard, EditItemSectionTitle
} from '../showcaseCommonComponents'

export function ShowcaseCloudRenewal({ state, actions }: { state: CloudRenewalUiState; actions: CloudRenewalActions }) {
  return (
    <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
      <section style={{
        width: '100%', height: '100%', overflowY: 'auto', boxSizing: 'border-box',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`
      }}>
        <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: APK_EDIT_ITEM_UI.sectionCardGap }}>
          <h1 style={{ margin: 0, color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
            fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight }}>Cloud renewal</h1>
          <EditItemSectionCard>
            <section style={{ display: 'grid', gap: 8 }}>
              <EditItemSectionTitle title="Cloud status" subtitle={state.storeId} />
              <p style={{ margin: 0 }}>Status · {state.statusLabel}</p>
              <p style={{ margin: 0 }}>Current expiry · {state.currentEndLabel}</p>
              <p style={{ margin: 0 }}>Scheduled deletion · {state.deleteAtLabel}</p>
              {state.options.length > 0 && <p style={{ margin: 0 }}>Estimated new expiry · {state.estimatedEndLabel}</p>}
            </section>
          </EditItemSectionCard>
          {state.options.length > 0 && <EditItemSectionCard>
            <section style={{ display: 'grid', gap: 12 }}>
              <EditItemSectionTitle title="Renewal period" subtitle="Choose how long to extend cloud service." />
              {state.options.map(option => <label key={option.id} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: 12,
                borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                border: `1px solid ${state.selected === option.id ? NDJC_GLOBAL_UI_TOKENS.colors.brandStrong : '#d8dddd'}`
              }}>
                <input type="radio" name="renewal-period" checked={state.selected === option.id}
                  disabled={state.busy || state.hasPending} onChange={() => actions.onSelect(option.id)} />
                <span style={{ flex: 1 }}>{option.label}</span><strong>{option.priceLabel}</strong>
              </label>)}
            </section>
          </EditItemSectionCard>}
          {state.error && <p role="alert" style={{ margin: 0 }}>{state.error}</p>}
          {state.message && <p role="status" style={{ margin: 0 }}>{state.message}</p>}
          {state.hasPending ? <>
            <NdjcPillButton disabled={state.busy} onClick={actions.onCheck}>Check payment</NdjcPillButton>
            <NdjcPillButton disabled={state.busy} onClick={actions.onResume}>Resume PayPal</NdjcPillButton>
            <button type="button" disabled={state.busy} onClick={actions.onDiscard}>Clear saved checkout</button>
          </> : <>
            <NdjcPillButton disabled={!state.canCheckout} onClick={actions.onCheckout}>
              {state.busy ? 'Please wait…' : 'Continue with PayPal'}
            </NdjcPillButton>
            {state.error && <button type="button" disabled={state.busy} onClick={actions.onRetry}>Retry</button>}
          </>}
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
