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
  | 'push-registration-failed-check-connection'
  | null

export type ShowcasePwaInstallState =
  | 'unknown'
  | 'standalone'
  | 'installable'
  | 'ios-manual'
  | 'safari-required'
  | 'browser'
  | 'unsupported'

export type ShowcaseOfflineStatusUi = {
  isOffline: boolean
  bannerMessage: string | null
}