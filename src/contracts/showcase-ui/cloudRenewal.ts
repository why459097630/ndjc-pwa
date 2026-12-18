export type CloudRenewalPeriod = '30d' | '90d' | '180d'

export type CloudRenewalUiState = {
  storeId: string
  statusLabel: string
  currentEndLabel: string
  deleteAtLabel: string
  estimatedEndLabel: string
  options: Array<{ id: CloudRenewalPeriod; label: string; priceLabel: string }>
  selected: CloudRenewalPeriod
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
