import type { ShowcaseCloudStatusUi } from './common'

export type CloudRenewalPeriod = '30d' | '90d' | '180d'

export type CloudRenewalUiState = {
  policyUrls: { terms: string; refund: string } | null
  storeId: string
  cloudStatusCard: ShowcaseCloudStatusUi | null
  cloudStatusRefreshFailed?: boolean
  availability: 'scheduled' | 'payment' | 'unavailable' | 'unknown'
  renewalStartLabel: string
  renewalBasisText: string
  selectedPriceLabel: string | null
  estimatedEndLabel: string
  options: Array<{ id: CloudRenewalPeriod; label: string; priceLabel: string; dailyPriceLabel: string; isBestValue: boolean; description: string }>
  selected: CloudRenewalPeriod
  refreshingPrices: boolean
  hasPrices: boolean
  busy: boolean
  canCheckout: boolean
  canCancel: boolean
  message: string | null
  error: string | null
  hasPending: boolean
  paymentAction: 'checkout' | 'resume' | 'processing' | 'failed' | 'retry'
}

export type CloudRenewalActions = {
  onRetryCloudStatus?: () => void
  onBack: () => void
  onBackToHome: () => void
  onSelect: (id: CloudRenewalPeriod) => void
  onCheckout: () => void
  onRetry: () => void
  onResume: () => void
  onCancel: () => void
}
