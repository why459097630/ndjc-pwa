export type CloudRenewalPeriod = '30d' | '90d' | '180d'

export type CloudRenewalUiState = {
  policyUrls: { terms: string; refund: string } | null
  storeId: string
  remainingLabel: string | null
  availability: 'scheduled' | 'payment' | 'unavailable' | 'unknown'
  renewalStartLabel: string
  renewalBasisText: string
  selectedPriceLabel: string | null
  statusLabel: string
  currentEndLabel: string
  deleteAtLabel: string
  estimatedEndLabel: string
  options: Array<{ id: CloudRenewalPeriod; label: string; priceLabel: string; dailyPriceLabel: string; isBestValue: boolean; description: string }>
  selected: CloudRenewalPeriod
  refreshingPrices: boolean
  hasPrices: boolean
  busy: boolean
  canCheckout: boolean
  message: string | null
  error: string | null
  hasPending: boolean
}

export type CloudRenewalActions = {
  onBack: () => void
  onBackToHome: () => void
  onSelect: (id: CloudRenewalPeriod) => void
  onCheckout: () => void
  onRetry: () => void
  onCheck: () => void
  onResume: () => void
  onDiscard: () => void
}
