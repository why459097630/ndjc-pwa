'use client'

import { NDJC_TEXT } from '../common/showcaseTextConfig'
import type { ShowcaseCloudStatusUi } from '@/contracts/showcase-ui/common'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, EditItemSectionTitle, EditItemBodySmallText, NdjcPillButton, NdjcStatusBadge } from '../showcaseCommonComponents'
import { NdjcInfoValueRow } from '../common/showcaseEditItem'

const { colors, components, rhythm, spacing } = NDJC_GLOBAL_UI_TOKENS

export function CloudStatusRefreshNotice({ onRetry }: { onRetry: () => void }) {
  return <div role="status" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
    <EditItemBodySmallText>Could not refresh cloud status.</EditItemBodySmallText>
    <NdjcPillButton onClick={onRetry}>Retry</NdjcPillButton>
  </div>
}

export function CloudServiceStatusCard({ state, onOpen }: {
  state: ShowcaseCloudStatusUi; onOpen?: () => void
}) {
  return <section
    role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}
    aria-label={onOpen ? 'Cloud status and renewal' : 'Cloud status'}
    onClick={onOpen}
    onKeyDown={onOpen ? event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen() }
    } : undefined}
    className={onOpen ? 'ndjc-apk-admin-section ndjc-apk-admin-cloud-section' : undefined}
    style={{
      width: '100%', minWidth: 0, boxSizing: 'border-box', display: 'grid', gap: rhythm.sectionTitleToContent,
      padding: `${components.card.paddingTop}px ${components.card.paddingX}px ${components.card.paddingBottom}px`,
      borderRadius: components.card.radius,
      border: '1px solid rgba(224, 242, 254, 0.8)',
      background: [
        'radial-gradient(ellipse at top right, rgba(224, 242, 254, 0.7), transparent 52%)',
        'radial-gradient(ellipse at bottom left, rgba(207, 250, 254, 0.5), transparent 54%)',
        'linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(240, 249, 255, 0.90) 100%)'
      ].join(', '),
      boxShadow: '0 24px 70px rgba(14, 165, 233, 0.10)',
      cursor: onOpen ? 'pointer' : undefined
    }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <EditItemSectionTitle title="Cloud status" />
      {onOpen && <span aria-hidden="true" style={{ color: colors.textMuted, fontSize: NDJC_TEXT.sizes.section, lineHeight: NDJC_TEXT.lineHeights.body }}>›</span>}
    </div>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm }}>
      {state.daysRemainingLabel && <strong style={{ color: colors.textStrong,
        fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
        letterSpacing: NDJC_TEXT.letterSpacing }}>{state.daysRemainingLabel}</strong>}
      <NdjcStatusBadge tone={state.statusTone === 'active' ? 'positive' : state.statusTone === 'warning' ? 'warning' : 'neutral'}>
        {state.statusLabel}
      </NdjcStatusBadge>
    </div>
    {(state.serviceEndAtLabel || state.deleteAtLabel) && <div style={{ display: 'grid', gap: rhythm.fieldToHelper }}>
      {state.serviceEndAtLabel && <NdjcInfoValueRow label="Current expiry" value={state.serviceEndAtLabel} />}
      {state.deleteAtLabel && <NdjcInfoValueRow label="Scheduled deletion" value={state.deleteAtLabel} />}
    </div>}
    <div style={{ borderTop: `1px solid ${colors.divider}`, paddingTop: spacing.lg, display: 'grid', gap: spacing.xs }}>
      <NdjcInfoValueRow label="Customer hub" value={state.storeId} />
    </div>
  </section>
}
