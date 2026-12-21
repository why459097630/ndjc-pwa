export type BookingPaymentCurrency = 'usd' | 'eur' | 'gbp' | 'jpy' | 'cad' | 'aud'
export type BookingPaymentSettings = { enabled: boolean; currency: BookingPaymentCurrency; cancel_notice_hours: number }
export type BookingPaymentService = { dish_id: string; amount_minor: number }
export type BookingPaymentStatus = {
  configured: boolean; connected: boolean; chargesEnabled?: boolean; payoutsEnabled?: boolean
  detailsSubmitted?: boolean; mode?: 'test' | 'live'; needsReconnect?: boolean; country?: string
  settingsVersion?: string | null
  tooManyDishes?: boolean
  settings?: BookingPaymentSettings | null
  services?: BookingPaymentService[]
  dishes?: { id: string; name: string }[]
}
export type BookingPaymentAction = (action: string, payload?: Record<string, unknown>) => Promise<unknown>
export type BookingDepositSummary = {
  state: 'awaiting' | 'paid' | 'expired' | 'refund_pending' | 'refunded' | 'retained' | 'refund_failed' | 'partially_refunded'
  amountMinor: number
  cancelNoticeHours?: number
  refundedMinor: number
  currency: string
}
export type PaymentSettingsActions = {
  depositSettings: DepositSettingsController
  paymentAction: BookingPaymentAction
  readOnly?: boolean
  onBack: () => void
  onBackToHome: () => void
}
export function currencyScale(currency: string) { return currency === 'jpy' ? 1 : 100 }
export function parseDepositAmount(input: string, currency: string): number | null {
  const value = input.trim()
  if (!(currencyScale(currency) === 1 ? /^\d+$/ : /^\d+(?:\.\d{1,2})?$/).test(value)) return null
  const amount = Math.round(Number(value) * currencyScale(currency))
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 99999999 ? amount : null
}
export function formatDepositAmount(amount: number, currency: string) {
  return (amount / currencyScale(currency)).toFixed(currencyScale(currency) === 1 ? 0 : 2)
}

export type DepositItem = { id: string; name: string; amount_minor: number | null; required: boolean }
export type DepositSettingsController = {
  status: BookingPaymentStatus | null
  ready: boolean
  canEnable: boolean
  busy: boolean
  message: string
  enabled: boolean
  currency: BookingPaymentCurrency
  hours: string
  setEnabled: (value: boolean) => void
  setCurrency: (value: BookingPaymentCurrency) => void
  setHours: (value: string) => void
  validateGlobals: () => boolean
  saveGlobals: (options?: { quiet?: boolean }) => Promise<boolean>
  reload: () => void
  items: DepositItem[]
  search: string
  setSearch: (value: string) => void
  hasMore: boolean
  loadMore: () => void
  amounts: Record<string, string>
  setAmount: (id: string, value: string) => void
  saveAmount: (id: string, clear?: boolean) => void
}

export type BookingDepositQuote = { required: false } | {
  required: true
  amount_minor: number | null
  currency: BookingPaymentCurrency
  cancel_notice_hours: number
  available: boolean
}
