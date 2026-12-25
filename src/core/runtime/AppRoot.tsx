'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Assembly } from '@/core/assembly/types'
import { NDJCAppHost } from './host'
import type { Hooks } from './hooks'
import { ResolveCoreScreen } from './moduleScreenRegistry'
import type {
  AppRootBusinessLifecyclePort,
  AppRootPwaInstallPort,
  AppRootPwaUpdatePort,
  AppRootRuntimePort,
  AppRootUiPresentationPort
} from './appRootPorts'

function canUseDevelopmentDefaultStoreId(): boolean {
  return process.env.NODE_ENV !== 'production'
}

function normalizeStoreId(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return text && text.toLowerCase() !== 'null' ? text : null
}

function resolveRuntimeStoreId(assemblyStoreId: unknown): string {
  const explicitStoreId = normalizeStoreId(assemblyStoreId)

  if (explicitStoreId) {
    return explicitStoreId
  }

  if (canUseDevelopmentDefaultStoreId()) {
    const developmentStoreId = normalizeStoreId(process.env.NEXT_PUBLIC_APP_DEFAULT_STORE_ID)

    if (developmentStoreId) {
      return developmentStoreId
    }
  }

  throw new Error('storeId is required for PWA runtime.')
}

export function AppRoot<
  TPermissionState extends string,
  TRegistrationState extends string,
  TMessageCode extends string
>({
  assembly,
  runtime,
  pwaUpdate,
  pwaInstall,
  businessLifecycle,
  ui
}: {
  assembly: Assembly
  runtime: AppRootRuntimePort
  pwaUpdate: AppRootPwaUpdatePort
  pwaInstall: AppRootPwaInstallPort
  businessLifecycle: AppRootBusinessLifecyclePort<TPermissionState, TRegistrationState, TMessageCode>
  ui: AppRootUiPresentationPort<TPermissionState, TRegistrationState, TMessageCode>
}) {
  const [pwaUpdateState, setPwaUpdateState] = useState(pwaUpdate.getSnapshot())
  const [pwaInstallState, setPwaInstallState] = useState(pwaInstall.getSnapshot())
  const [notificationOptInVisible, setNotificationOptInVisible] = useState(false)
  const [notificationOptInPanelOpen, setNotificationOptInPanelOpen] = useState(false)
  const [notificationOptInBusy, setNotificationOptInBusy] = useState(false)
  const [notificationOptInMessageCode, setNotificationOptInMessageCode] = useState<TMessageCode | null>(businessLifecycle.initialNotificationState.messageCode)
  const [notificationOptInDebugMessage, setNotificationOptInDebugMessage] = useState<string | null>(null)
  const [notificationRegistered, setNotificationRegistered] = useState(false)
  const [notificationPermissionState, setNotificationPermissionState] = useState<TPermissionState>(businessLifecycle.initialNotificationState.permissionState)
  const [notificationRegistrationState, setNotificationRegistrationState] = useState<TRegistrationState>(businessLifecycle.initialNotificationState.registrationState)
  const [notificationDisplayScreen, setNotificationDisplayScreen] = useState('')
  const notificationAudience = businessLifecycle.getNotificationAudience(notificationDisplayScreen)
  const registrationAttempt = useRef(0)
  const [notificationSettings, setNotificationSettings] = useState({ enabled: false, announcementEnabled: true, cleanupPending: false })
  const [notificationSettingsError, setNotificationSettingsError] = useState<string | null>(null)
  const [activityRetryValue, setActivityRetryValue] = useState<boolean | null>(null)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const inspected = businessLifecycle.inspectNotificationPermission()

    setNotificationPermissionState(inspected.permissionState)
    setNotificationOptInVisible(true)
    setNotificationOptInMessageCode(inspected.messageCode)
    setNotificationOptInDebugMessage(null)
  }, [businessLifecycle])

useEffect(() => {
  const unsubscribe = pwaInstall.subscribe(setPwaInstallState)
  setPwaInstallState(pwaInstall.getSnapshot())

  return unsubscribe
}, [pwaInstall])

  useEffect(() => {
    const unsubscribe = pwaUpdate.subscribe(setPwaUpdateState)
    setPwaUpdateState(pwaUpdate.getSnapshot())

    return unsubscribe
  }, [pwaUpdate])

  const runtimeStoreId = useMemo(
    () => resolveRuntimeStoreId(assembly.storeId),
    [assembly.storeId]
  )

  const activeAssembly = useMemo(() => ({
    moduleId: assembly.modules[0] || '__default__',
    uiPackId: assembly.uiPack || '__default__',
    storeId: runtimeStoreId,
    appName: assembly.appName ?? null,
    privacyUrl: assembly.privacyUrl ?? null,
    merchantEmail: assembly.merchantEmail ?? null
  }), [
    assembly.modules,
    assembly.uiPack,
    assembly.appName,
    assembly.privacyUrl,
    assembly.merchantEmail,
    runtimeStoreId
  ])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const unsubscribe = businessLifecycle.subscribeToScreenChanges(screenName => {
      setNotificationDisplayScreen(screenName)
    })

    const currentScreen = businessLifecycle.getCurrentScreen()

    if (currentScreen) {
      setNotificationDisplayScreen(currentScreen)
    }

    return unsubscribe
  }, [businessLifecycle])

  const notificationOptInAllowedOnCurrentScreen = businessLifecycle.canShowNotificationOptInOnScreen(notificationDisplayScreen)

  useEffect(() => {
    if (!notificationOptInAllowedOnCurrentScreen) {
      setNotificationOptInPanelOpen(false)
    }
  }, [notificationOptInAllowedOnCurrentScreen])

  async function registerPushDeviceForCurrentStore(source: 'manual' | 'startup'): Promise<boolean> {
    if (source === 'manual') {
      setNotificationOptInMessageCode(null)
      setNotificationOptInDebugMessage(null)
    }

    const attempt = ++registrationAttempt.current
    setNotificationOptInBusy(true)

    try {
      const result = await businessLifecycle.registerPushDeviceForCurrentStore({
        runtimeStoreId,
        audience: notificationAudience,
        source
      })

      if (attempt !== registrationAttempt.current) return false
      setNotificationPermissionState(result.permissionState)
      setNotificationRegistrationState(result.registrationState)
      setNotificationRegistered(result.registered)
      setNotificationOptInMessageCode(result.messageCode)
      setNotificationOptInDebugMessage(result.debugMessage || null)

      if (result.success) {
        setNotificationOptInVisible(true)

        if (source === 'manual') {
          setNotificationOptInPanelOpen(false)
        }
      }

      return result.success
    } finally {
      if (attempt === registrationAttempt.current) setNotificationOptInBusy(false)
    }
  }

  useEffect(() => {
    const update = (external = false) => {
      const settings = businessLifecycle.readNotificationSettings(runtimeStoreId)
      setNotificationSettings(settings)
      if (external) {
        registrationAttempt.current += 1
        setNotificationOptInBusy(false)
        if (settings.enabled) void registerPushDeviceForCurrentStore('startup')
        else {
          setNotificationRegistered(false)
          setNotificationRegistrationState(businessLifecycle.initialNotificationState.registrationState)
        }
      }
    }
    update()
    return businessLifecycle.subscribeNotificationSettings(runtimeStoreId, update)
  }, [businessLifecycle, runtimeStoreId, notificationAudience])

  async function changeNotifications(enabled: boolean): Promise<void> {
    const attempt = ++registrationAttempt.current
    setNotificationOptInBusy(true)
    setNotificationSettingsError(null)
    setActivityRetryValue(null)
    try {
      const result = await businessLifecycle.setNotificationsEnabled(runtimeStoreId, enabled, notificationAudience)
      if (attempt !== registrationAttempt.current) return
      setNotificationPermissionState(result.permissionState)
      setNotificationRegistrationState(result.registrationState)
      setNotificationRegistered(result.registered)
      setNotificationOptInMessageCode(result.messageCode)
      setNotificationOptInDebugMessage(result.debugMessage || null)
      if (!result.success) setNotificationSettingsError('Notification settings could not be fully updated. Please retry.')
    } catch {
      setNotificationSettingsError('Notification settings could not be updated. Please retry.')
    } finally {
      if (attempt === registrationAttempt.current) setNotificationOptInBusy(false)
    }
  }

  async function changeActivityNotifications(enabled: boolean): Promise<void> {
    setNotificationOptInBusy(true)
    setNotificationSettingsError(null)
    setActivityRetryValue(null)
    try {
      if (!await businessLifecycle.setActivityNotificationsEnabled(runtimeStoreId, enabled)) {
        setActivityRetryValue(enabled)
        setNotificationSettingsError('Update notification settings could not be updated. Please retry.')
      }
    } catch {
      setActivityRetryValue(enabled)
      setNotificationSettingsError('Update notification settings could not be updated. Please retry.')
    } finally {
      setNotificationOptInBusy(false)
    }
  }

  async function retryNotificationSettings(): Promise<void> {
    if (notificationSettings.cleanupPending) {
      setNotificationOptInBusy(true)
      await businessLifecycle.retryNotificationCleanup(runtimeStoreId)
      setNotificationSettings(businessLifecycle.readNotificationSettings(runtimeStoreId))
      setNotificationOptInBusy(false)
      if (!businessLifecycle.readNotificationSettings(runtimeStoreId).cleanupPending) {
        setNotificationSettingsError(null)
        setActivityRetryValue(null)
        if (!businessLifecycle.readNotificationSettings(runtimeStoreId).enabled) {
          setNotificationRegistered(false)
          setNotificationRegistrationState(businessLifecycle.initialNotificationState.registrationState)
          setNotificationOptInMessageCode(null)
        } else if (!notificationRegistered) {
          await changeNotifications(true)
        }
      }
    } else if (activityRetryValue !== null) {
      await changeActivityNotifications(activityRetryValue)
    } else {
      await changeNotifications(true)
    }
  }

  const hasNotificationScreen = businessLifecycle.canShowNotificationOptInOnScreen(notificationDisplayScreen)
  useEffect(() => {
    if (!hasNotificationScreen) { setNotificationOptInBusy(false); return }
    setNotificationRegistered(false)
    setNotificationRegistrationState(businessLifecycle.initialNotificationState.registrationState)
    setNotificationOptInMessageCode(null)
    void registerPushDeviceForCurrentStore('startup')
    return () => { registrationAttempt.current += 1 }
  }, [runtimeStoreId, businessLifecycle, notificationAudience, hasNotificationScreen])

  useEffect(() => {
    if (!hasNotificationScreen || notificationOptInBusy) return
    const refreshPermission = () => {
      if (document.visibilityState !== 'visible') return
      const inspected = businessLifecycle.inspectNotificationPermission()
      if (inspected.permissionState !== notificationPermissionState) {
        void registerPushDeviceForCurrentStore('startup')
      }
    }
    window.addEventListener('focus', refreshPermission)
    document.addEventListener('visibilitychange', refreshPermission)
    return () => {
      window.removeEventListener('focus', refreshPermission)
      document.removeEventListener('visibilitychange', refreshPermission)
    }
  }, [hasNotificationScreen, notificationAudience, notificationPermissionState, notificationOptInBusy, businessLifecycle, runtimeStoreId])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const recordCurrentOnlineState = () => {
      businessLifecycle.recordOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine)
    }

    const handleOnline = () => {
      businessLifecycle.recordOnlineState(true)
      void businessLifecycle.retryNotificationCleanup(runtimeStoreId)
    }

    const handleOffline = () => {
      businessLifecycle.recordOnlineState(false)
    }

    recordCurrentOnlineState()

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [businessLifecycle, runtimeStoreId])

  const runtimeHooks = useMemo<Hooks>(() => ({
    onAppStart: () => {
      businessLifecycle.recordOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine)
      businessLifecycle.dispatchAppLifecycleEvent('app-start')

      pwaUpdate.onAppStart()
      void runtime.requestPersistentStorage()
    },
    onForeground: () => {
      businessLifecycle.recordOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine)
      businessLifecycle.dispatchAppLifecycleEvent('foreground')

      pwaInstall.onForeground()
      pwaUpdate.onForeground()
      void runtime.requestPersistentStorage()
    },
    onBackground: () => {
      businessLifecycle.recordOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine)
      businessLifecycle.dispatchAppLifecycleEvent('background')
    }
  }), [runtime, pwaUpdate, pwaInstall, businessLifecycle])

  return (
    <>
      {pwaUpdateState.updateAvailable && !pwaUpdateState.dismissed
        ? ui.PwaUpdateBanner({
            refreshing: pwaUpdateState.refreshing,
            onRefresh: pwaUpdate.activate,
            onDismiss: pwaUpdate.dismiss
          })
        : null}

{notificationOptInVisible && notificationOptInAllowedOnCurrentScreen
  ? ui.NotificationOptInPanel({
      open: notificationOptInPanelOpen,
      busy: notificationOptInBusy,
      registered: notificationRegistered,
      permissionState: notificationPermissionState,
      registrationState: notificationRegistrationState,
      messageCode: notificationOptInMessageCode,
      debugMessage: notificationOptInDebugMessage,
      audience: notificationAudience,
      installState: pwaInstallState.installState,
      installBusy: pwaInstallState.installBusy,
      notificationsEnabled: notificationSettings.enabled,
      activityNotificationsEnabled: notificationSettings.announcementEnabled,
      cleanupPending: notificationSettings.cleanupPending,
      settingsError: notificationSettingsError,
      onSetNotifications: enabled => { void changeNotifications(enabled) },
      onSetActivityNotifications: enabled => { void changeActivityNotifications(enabled) },
      onRetry: () => { void retryNotificationSettings() },
      onInstall: pwaInstall.promptInstall,
      onClose: () => {
        setNotificationOptInPanelOpen(false)
      }
    })
  : null}

      {notificationOptInVisible && notificationOptInAllowedOnCurrentScreen
        ? ui.NotificationOptInFloatingButton({
            open: notificationOptInPanelOpen,
            permissionState: notificationPermissionState,
            registrationState: notificationRegistrationState,
            onToggle: () => setNotificationOptInPanelOpen(value => !value)
          })
        : null}

      <NDJCAppHost
        assembly={{
          ...assembly,
          storeId: runtimeStoreId
        }}
        hooks={runtimeHooks}
        resolveScreen={(routeId, navigator) => (
          <ResolveCoreScreen routeId={routeId} navigator={navigator} assembly={activeAssembly} />
        )}
      />
    </>
  )
}