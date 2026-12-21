'use client'

import React from 'react'
import type { CloudRenewalActions, CloudRenewalUiState } from '@/contracts/showcase-ui/cloudRenewal'
import {
  APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, NdjcUnifiedBackground, NdjcPillButton,
  EditItemHeaderText, EditItemSectionCard, EditItemSectionTitle, EditItemBodySmallText
} from '../showcaseCommonComponents'

function StatusValue({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
      <EditItemBodySmallText>{label}</EditItemBodySmallText>
      <span style={{ color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
        fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize, lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
        fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight, overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  )
}

export function ShowcaseCloudRenewal({ state, actions }: { state: CloudRenewalUiState; actions: CloudRenewalActions }) {
  const rhythm = NDJC_GLOBAL_UI_TOKENS.rhythm
  return (
    <NdjcUnifiedBackground topNav={{ onBack: actions.onBack, onHome: actions.onBackToHome }}>
      <section style={{
        width: '100%', height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
        padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`
      }}>
        <section style={{ width: '100%', maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
          margin: '0 auto', display: 'grid', gap: rhythm.titleToFirstSection }}>
          <EditItemHeaderText title="Cloud renewal" subtitle="Review your cloud service and extend its subscription." />
          <div style={{ display: 'grid', gap: rhythm.sectionToSection }}>
            <EditItemSectionCard>
              <EditItemSectionTitle title="Cloud status" subtitle={state.storeId ? 'Store · ' + state.storeId : undefined} />
              <div style={{ display: 'grid', gap: rhythm.fieldToField }}>
                <StatusValue label="Status" value={state.statusLabel} />
                <StatusValue label="Current expiry" value={state.currentEndLabel} />
                <StatusValue label="Scheduled deletion" value={state.deleteAtLabel} />
              </div>
            </EditItemSectionCard>
            {state.options.length > 0 && <EditItemSectionCard>
              <EditItemSectionTitle title="Renewal period" subtitle="Choose how long to extend cloud service." />
              <div role="radiogroup" aria-label="Renewal period" style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
                {state.options.map(option => {
                  const selected = state.selected === option.id
                  return <label key={option.id} style={{
                    display: 'flex', alignItems: 'center', gap: rhythm.fieldToHelper, padding: '12px 16px',
                    borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
                    background: selected ? 'rgba(45, 50, 52, 0.08)' : 'rgba(255, 255, 255, 0.5)',
                    color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong, cursor: state.busy || state.hasPending ? 'default' : 'pointer'
                  }}>
                    <input type="radio" name="renewal-period" checked={selected}
                      disabled={state.busy || state.hasPending} onChange={() => actions.onSelect(option.id)}
                      style={{ margin: 0, accentColor: NDJC_GLOBAL_UI_TOKENS.colors.brandStrong }} />
                    <span style={{ flex: 1 }}>{option.label}</span><strong>{option.priceLabel}</strong>
                  </label>
                })}
              </div>
            </EditItemSectionCard>}
            {state.options.length > 0 && <EditItemSectionCard>
              <EditItemSectionTitle title="Renewal summary" />
              <StatusValue label="Estimated new expiry" value={state.estimatedEndLabel} />
            </EditItemSectionCard>}
          </div>
          <div style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
            {state.error && <p role="alert" style={{ margin: 0, color: APK_EDIT_ITEM_UI.error80 }}>{state.error}</p>}
            {state.message && <p role="status" style={{ margin: 0 }}>{state.message}</p>}
            {state.hasPending ? <>
              <NdjcPillButton disabled={state.busy} onClick={actions.onCheck}>Check payment</NdjcPillButton>
              <NdjcPillButton disabled={state.busy} onClick={actions.onResume}>Resume PayPal</NdjcPillButton>
              <button type="button" disabled={state.busy} onClick={actions.onDiscard}
                style={{ border: 0, background: 'transparent', padding: 8, cursor: 'pointer' }}>
                <EditItemBodySmallText>Clear saved checkout</EditItemBodySmallText>
              </button>
            </> : <>
              <NdjcPillButton disabled={!state.canCheckout} onClick={actions.onCheckout}>
                {state.busy ? 'Please wait…' : 'Continue with PayPal'}
              </NdjcPillButton>
              {state.error && <NdjcPillButton disabled={state.busy} onClick={actions.onRetry}>Retry</NdjcPillButton>}
            </>}
          </div>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
