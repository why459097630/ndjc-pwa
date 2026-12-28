import { NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'

export const bookingStatusStyles = {
  Pending: { text: '#B45309', background: '#FFF3D6' },
  Confirmed: { text: '#BE185D', background: '#FCE7F3' },
  Completed: { text: '#15803D', background: '#E5F5E9' },
  'No-show': { text: '#6D28D9', background: '#EDE9FE' },
  Cancelled: { text: '#C2410C', background: '#FFEDD5' },
  'Cancelled by customer': { text: '#1D4ED8', background: '#E6F0FF' },
  neutral: { text: '#667085', background: '#F1F3F5' }
} as const

const bookingStatusOrder = ['All', 'Pending', 'Confirmed', 'Completed', 'No-show', 'Cancelled', 'Cancelled by customer']

export function bookingStatusFilterOptions(options: string[]) {
  return [
    ...bookingStatusOrder.filter(status => options.includes(status)),
    ...options.filter(status => !bookingStatusOrder.includes(status))
  ]
}

export const bookingEmployeeStyle = {
  color: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText,
  background: '#6B46A1'
} as const

export function bookingStatusStyle(status: string) {
  const key = status.trim().toLowerCase()
  if (key === 'pending') return bookingStatusStyles.Pending
  if (key === 'confirmed') return bookingStatusStyles.Confirmed
  if (key === 'completed') return bookingStatusStyles.Completed
  if (key === 'no-show' || key === 'no show') return bookingStatusStyles['No-show']
  if (key === 'cancelled' || key === 'merchant canceled') return bookingStatusStyles.Cancelled
  if (key === 'cancelled by customer' || key === 'customer canceled') return bookingStatusStyles['Cancelled by customer']
  return bookingStatusStyles.neutral
}

export function bookingStatusSelectedStyle(status: string) {
  const style = bookingStatusStyle(status)
  if (style === bookingStatusStyles.neutral) return undefined
  return {
    color: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText,
    background: style.text
  }
}

export function bookingStatusBadgeStyle(status: string) {
  const style = bookingStatusStyle(status)
  const useDefaultBadgeColor = style === bookingStatusStyles['No-show'] ||
    style === bookingStatusStyles.Cancelled || style === bookingStatusStyles['Cancelled by customer']
  return {
    ...(useDefaultBadgeColor ? {
      color: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText,
      background: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground
    } : bookingStatusSelectedStyle(status) ?? { color: style.text, background: style.background }),
    border: '1px solid transparent'
  }
}

export function bookingStatusFilterColor(status: string) {
  return status === 'Pending' || status === 'Confirmed' || status === 'Completed'
    ? bookingStatusStyle(status).text
    : undefined
}

export function bookingStatusFilterSelectedBackground(status: string) {
  return status === 'Pending' || status === 'Confirmed' || status === 'Completed'
    ? bookingStatusSelectedStyle(status)?.background
    : undefined
}

export function bookingStatusFilterText(status: string): string {
  if (status === 'Cancelled') return 'Merchant canceled'
  if (status === 'Cancelled by customer') return 'Customer canceled'
  if (status === 'No-show') return 'No show'
  return status
}
