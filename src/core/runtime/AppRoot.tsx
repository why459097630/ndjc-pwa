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
  }, [businessLifecycle])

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
      onRegister: () => {
        void registerPushDeviceForCurrentStore('manual')
      },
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