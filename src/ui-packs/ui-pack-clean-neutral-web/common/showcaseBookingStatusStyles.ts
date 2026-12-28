import { NDJC_GLOBAL_UI_TOKENS } from './showcaseTokens'

export const bookingStatusStyles = {
  Pending: { text: '#B45309', background: '#FFF3D6' },
  Confirmed: { text: '#BE185D', background: '#FCE7F3' },
  Completed: { text: '#15803D', background: '#E5F5E9' },
  neutral: { text: '#667085', background: '#F1F3F5' }
} as const

export const bookingEmployeeStyle = {
  color: NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText,
  background: '#6B46A1'
} as const

export function bookingStatusStyle(status: string) {
  const key = status.trim().toLowerCase()
  if (key === 'pending') return bookingStatusStyles.Pending
  if (key === 'confirmed') return bookingStatusStyles.Confirmed
  if (key === 'completed') return bookingStatusStyles.Completed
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
  return {
    ...(bookingStatusSelectedStyle(status) ?? { color: style.text, background: style.background }),
    border: '1px solid transparent'
  }
}

export function bookingStatusFilterColor(status: string) {
  return status === 'All' ? undefined : bookingStatusStyle(status).text
}

export function bookingStatusFilterText(status: string): string {
  if (status === 'Cancelled') return 'Merchant canceled'
  if (status === 'Cancelled by customer') return 'Customer canceled'
  if (status === 'No-show') return 'No show'
  return status
}
