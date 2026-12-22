'use client'

import type { ShowcaseCloudStatusUi } from '@/contracts/showcase-ui/common'
import { APK_EDIT_ITEM_UI, NDJC_GLOBAL_UI_TOKENS, EditItemSectionTitle, EditItemBodySmallText, NdjcPillButton } from '../showcaseCommonComponents'

const { colors, components, rhythm, spacing, shadow } = NDJC_GLOBAL_UI_TOKENS

export function CloudStatusRefreshNotice({ onRetry }: { onRetry: () => void }) {
  return <div role="status" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
    <EditItemBodySmallText>Could not refresh cloud status.</EditItemBodySmallText>
    <NdjcPillButton onClick={onRetry}>Retry</NdjcPillButton>
  </div>
}

function CloudStatusValue({ label, value }: { label: string; value: string }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm }}>
    <EditItemBodySmallText>{label}</EditItemBodySmallText>
    <span style={{ color: colors.textStrong, fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
      lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight, fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</span>
  </div>
}

export function CloudServiceStatusCard({ state, onOpen }: {
  state: ShowcaseCloudStatusUi; onOpen?: () => void
}) {
  const badgeColor = state.statusTone === 'active' ? colors.success :
    state.statusTone === 'warning' ? colors.brandStrong : colors.textMuted
  const badgeBackground = state.statusTone === 'active' ? colors.successSoft :
    state.statusTone === 'warning' ? colors.brandSoft : 'transparent'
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
      borderRadius: components.card.radius, background: colors.cardBackground, boxShadow: shadow.card,
      cursor: onOpen ? 'pointer' : undefined
    }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <EditItemSectionTitle title="Cloud status" />
      {onOpen && <span aria-hidden="true" style={{ color: colors.textMuted, fontSize: 20, lineHeight: 1 }}>›</span>}
    </div>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm }}>
      {state.daysRemainingLabel && <strong style={{ color: colors.textStrong,
        fontSize: APK_EDIT_ITEM_UI.titleFontSize, lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
        letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing }}>{state.daysRemainingLabel}</strong>}
      <span style={{ display: 'inline-flex', alignItems: 'center', padding: `${spacing.xxs}px ${components.badge.paddingX}px`,
        borderRadius: components.badge.radius, background: badgeBackground, color: badgeColor,
        fontSize: components.badge.fontSize, fontWeight: components.badge.fontWeight, lineHeight: 1.25 }}>{state.statusLabel}</span>
    </div>
    {(state.serviceEndAtLabel || state.deleteAtLabel) && <div style={{ display: 'grid', gap: rhythm.fieldToHelper }}>
      {state.serviceEndAtLabel && <CloudStatusValue label="Current expiry" value={state.serviceEndAtLabel} />}
      {state.deleteAtLabel && <CloudStatusValue label="Scheduled deletion" value={state.deleteAtLabel} />}
    </div>}
    <div style={{ borderTop: `1px solid ${colors.divider}`, paddingTop: spacing.lg, display: 'grid', gap: spacing.xs }}>
      <CloudStatusValue label="Customer hub" value={state.storeId} />
    </div>
  </section>
}
