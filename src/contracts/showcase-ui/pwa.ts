import type { PwaInstallState } from '../pwa'

export type ShowcaseNotificationPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'unsupported'

export type ShowcaseNotificationRegistrationState =
  | 'idle'
  | 'registered'
  | 'failed'

export type ShowcaseNotificationMessageCode =
  | 'notifications-ios-install-required'
  | 'notifications-allowed-auto'
  | 'notifications-blocked-site-settings'
  | 'notifications-unsupported-browser'
  | 'offline-reconnect'
  | 'notifications-blocked-enable-site-settings'
  | 'notifications-not-enabled-try-later'
  | 'push-registration-failed-after-allowed'
  | 'device-registration-failed'
  | 'notifications-enabled-device'
  | 'notifications-active'
  | 'notifications-cleanup-pending'
  | 'notifications-partial'
  | 'push-registration-failed-check-connection'
  | null

export type ShowcasePwaInstallState = PwaInstallState

export type ShowcaseOfflineStatusUi = {
  isOffline: boolean
  bannerMessage: string | null
}