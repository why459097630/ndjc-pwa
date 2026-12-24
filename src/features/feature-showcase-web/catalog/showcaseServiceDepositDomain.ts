import { formatDepositAmount, parseDepositRuleValue, previewDepositMinor, type ServiceDepositMode,
  type DepositMode } from '../../../contracts/showcase-ui/bookingPayments'

export type ServiceDepositDraft = { mode: ServiceDepositMode; storedValue: number | null; input: string | null }
export const defaultServiceDepositDraft = (): ServiceDepositDraft => ({ mode: 'default', storedValue: null, input: null })

export function serviceDepositDraftFromItem(item?: { bookingDepositMode?: ServiceDepositMode; bookingDepositValue?: number | null } | null): ServiceDepositDraft {
  const mode = item?.bookingDepositMode ?? 'default'
  return { mode, storedValue: mode === 'default' ? null : item?.bookingDepositValue ?? null, input: null }
}

export function serviceDepositInput(draft: ServiceDepositDraft, currency: string): string {
  if (draft.input !== null) return draft.input
  if (draft.storedValue === null) return ''
  return draft.mode === 'percent' ? String(draft.storedValue) : formatDepositAmount(draft.storedValue, currency)
}

export function resolveServiceDeposit(draft: ServiceDepositDraft, currency: string): { mode: ServiceDepositMode; value: number | null } {
  if (draft.mode === 'default') return { mode: 'default', value: null }
  return { mode: draft.mode, value: parseDepositRuleValue(serviceDepositInput(draft, currency), draft.mode, currency) }
}

export function serviceDepositPreview(draft: ServiceDepositDraft, currency: string, price: number,
  defaultMode: DepositMode, defaultValue: number): number | null {
  const rule = resolveServiceDeposit(draft, currency)
  const mode = rule.mode === 'default' ? defaultMode : rule.mode
  const value = rule.mode === 'default' ? defaultValue : rule.value
  return value === null ? null : previewDepositMinor(price, mode, value, currency)
}
