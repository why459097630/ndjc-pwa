export type StripeAccountProgress = 'needs_information' | 'verifying' | 'ready'

export type StripeAccountSettingsStatus = {
  configured: boolean
  countries: string[]
  current: {
    id: string
    country?: string
    mode?: 'test' | 'live'
    ready: boolean
    progress?: StripeAccountProgress
    detailsSubmitted?: boolean
    needsReconnect?: boolean
  } | null
  pending: {
    id: string
    country: string
    state: 'creating' | 'pending'
    ready: boolean
    progress?: StripeAccountProgress
    mode: 'test' | 'live'
  } | null
}

export type StripeAccountSettingsController = {
  status: StripeAccountSettingsStatus | null
  busy: boolean
  refreshing: boolean
  verified: boolean
  message: string
  reload: () => void
  create: (country: string) => void
  resume: (requestId: string) => void
  continueCurrent: () => void
  manage: () => void
  activate: (requestId: string) => void
  cancel: (requestId: string) => void
}
