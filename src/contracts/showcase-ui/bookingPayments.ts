export type BookingPaymentCurrency = 'usd' | 'eur' | 'gbp' | 'jpy' | 'cad' | 'aud'
export type DepositMode = 'fixed' | 'percent'
export type ServiceDepositMode = 'default' | DepositMode
export type BookingPaymentSettings = { enabled: boolean; currency: BookingPaymentCurrency; cancel_notice_hours: number; default_mode?: DepositMode; default_value?: number }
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
  expiresAt?: string
  refundedMinor: number
  currency: string
}
export type PaypalAccountController = {
  status: { configured: boolean; testStore: boolean; connected: boolean; pending: boolean; mode: 'sandbox' } | null
  busy: boolean
  message: string
  reload: () => void
  connect: () => void
  refresh: () => void
}

export type PaymentSettingsActions = {
  paypal: PaypalAccountController
  accounts: import('./stripeAccountSettings').StripeAccountSettingsController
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
  mode: DepositMode
  value: string
  setMode: (value: DepositMode) => void
  setValue: (value: string) => void
  hasUnsavedChanges: boolean
  validationIssue: { field: 'depositValue' | 'depositHours'; message: string } | null
  validateGlobals: () => boolean
  saveGlobals: (options?: { quiet?: boolean }) => Promise<boolean>
  reload: () => void

}

export type BookingDepositQuote = { required: false } | {
  required: true
  amount_minor: number | null
  currency: BookingPaymentCurrency
  cancel_notice_hours: number
  available: boolean
}

export function parseBookingDepositQuote(value: unknown): BookingDepositQuote {
  if (!value || typeof value !== 'object') throw new Error('Invalid quote')
  const q = value as Record<string, unknown>
  if (q.required === false) return { required: false }
  if (q.required !== true || typeof q.available !== 'boolean' ||
      !['usd','eur','gbp','jpy','cad','aud'].includes(String(q.currency)) ||
      !Number.isInteger(q.cancel_notice_hours) || Number(q.cancel_notice_hours) < 0 || Number(q.cancel_notice_hours) > 168 ||
      !(q.amount_minor === null && !q.available || Number.isSafeInteger(q.amount_minor) && Number(q.amount_minor) > 0)) {
    throw new Error('Invalid quote')
  }
  return q as BookingDepositQuote
}

// Cached catalog records can predate deposit quotes. Unknown data must stay unknown.
export function readBookingDepositQuote(value: unknown): BookingDepositQuote | undefined {
  try { return parseBookingDepositQuote(value) } catch { return undefined }
}

export function parseDepositRuleValue(value: string, mode: DepositMode, currency: string): number | null {
  if (mode === 'fixed') return parseDepositAmount(value, currency)
  if (!/^\d+$/.test(value.trim())) return null
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null
}

export function previewDepositMinor(price: number, mode: DepositMode, value: number, currency: string): number | null {
  const priceMinor = Math.round(price * currencyScale(currency))
  const amount = mode === 'fixed' ? value : Math.round(priceMinor * value / 100)
  return Number.isSafeInteger(priceMinor) && Number.isSafeInteger(amount) && amount > 0 &&
    amount <= priceMinor && amount <= 99999999 ? amount : null
}

export class BookingDepositQuoteChangedError extends Error {
  constructor() { super('Deposit quote has changed') }
}
