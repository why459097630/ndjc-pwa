import type { ReactNode } from 'react'
import type { PwaInstallSnapshot, PwaInstallState } from '@/contracts/pwa'

export type AppRootPwaInstallState = PwaInstallState

export type AppRootPwaInstallPort = {
  getSnapshot: () => PwaInstallSnapshot
  subscribe: (listener: (state: PwaInstallSnapshot) => void) => () => void
  start: () => void
  onForeground: () => void
  promptInstall: () => void
  dispose: () => void
}

export type AppRootPwaUpdateState = {
  updateAvailable: boolean
  refreshing: boolean
  dismissed: boolean
}

export type AppRootPwaUpdatePort = {
  getSnapshot: () => AppRootPwaUpdateState
  subscribe: (listener: (state: AppRootPwaUpdateState) => void) => () => void
  onAppStart: () => void
  onForeground: () => void
  activate: () => void
  dismiss: () => void
}

export type AppRootRuntimePort = {
  requestPersistentStorage: () => Promise<void>
}

export type AppRootPushRegistrationSource = 'manual' | 'startup'
export type AppRootLifecyclePhase = 'app-start' | 'foreground' | 'background'

export type AppRootPushRegistrationResult<
  TPermissionState extends string,
  TRegistrationState extends string,
  TMessageCode extends string
> = {
  success: boolean
  permissionState: TPermissionState
  registrationState: TRegistrationState
  registered: boolean
  messageCode: TMessageCode | null
  debugMessage?: string | null
}

export type AppRootBusinessLifecyclePort<
  TPermissionState extends string,
  TRegistrationState extends string,
  TMessageCode extends string
> = {
  initialNotificationState: {
    permissionState: TPermissionState
    registrationState: TRegistrationState
    messageCode: TMessageCode | null
  }
  inspectNotificationPermission: () => {
    permissionState: TPermissionState
    messageCode: TMessageCode | null
  }
  getNotificationAudience: (screenName: string) => 'customer' | 'merchant'
  registerPushDeviceForCurrentStore: (input: {
    runtimeStoreId: string
    audience: 'customer' | 'merchant'
    source: AppRootPushRegistrationSource
  }) => Promise<AppRootPushRegistrationResult<TPermissionState, TRegistrationState, TMessageCode>>
  readNotificationSettings: (storeId: string) => { enabled: boolean; announcementEnabled: boolean; cleanupPending: boolean }
  subscribeNotificationSettings: (storeId: string, update: (external?: boolean) => void) => () => void
  setNotificationsEnabled: (storeId: string, enabled: boolean, audience: 'customer' | 'merchant') => Promise<AppRootPushRegistrationResult<TPermissionState, TRegistrationState, TMessageCode>>
  setActivityNotificationsEnabled: (storeId: string, enabled: boolean) => Promise<boolean>
  retryNotificationCleanup: (storeId: string) => Promise<void>
  recordOnlineState: (online: boolean) => void
  dispatchAppLifecycleEvent: (phase: AppRootLifecyclePhase) => void
  getCurrentScreen: () => string
  subscribeToScreenChanges: (listener: (screenName: string) => void) => () => void
  canShowNotificationOptInOnScreen: (screenName: string) => boolean
}

export type AppRootUiPresentationPort<
  TPermissionState extends string,
  TRegistrationState extends string,
  TMessageCode extends string
> = {
  PwaUpdateBanner: (input: {
    refreshing: boolean
    onRefresh: () => void
    onDismiss: () => void
  }) => ReactNode
  NotificationOptInPanel: (input: {
    audience: 'customer' | 'merchant'
    open: boolean
    busy: boolean
    registered: boolean
    permissionState: TPermissionState
    registrationState: TRegistrationState
    messageCode: TMessageCode | null
    debugMessage?: string | null
    installState: AppRootPwaInstallState
    installBusy: boolean
    notificationsEnabled: boolean
    activityNotificationsEnabled: boolean
    cleanupPending: boolean
    settingsError: string | null
    onSetNotifications: (enabled: boolean) => void
    onSetActivityNotifications: (enabled: boolean) => void
    onRetry: () => void
    onInstall: () => void
    onClose: () => void
  }) => ReactNode
  NotificationOptInFloatingButton: (input: {
    open: boolean
    permissionState: TPermissionState
    registrationState: TRegistrationState
    onToggle: () => void
  }) => ReactNode
}
