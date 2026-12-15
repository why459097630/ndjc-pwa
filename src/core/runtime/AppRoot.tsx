'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Assembly } from '@/core/assembly/types'
import { NDJCAppHost } from './host'
import type { Hooks } from './hooks'
import { ResolveCoreScreen } from './moduleScreenRegistry'
import type {
  AppRootBusinessLifecyclePort,
  AppRootPwaInstallState,
  AppRootPwaUpdatePort,
  AppRootRuntimePort,
  AppRootUiPresentationPort
} from './appRootPorts'

type NdjcBeforeInstallPromptChoice = {
  outcome: 'accepted' | 'dismissed'
  platform: string
}

type NdjcBeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<NdjcBeforeInstallPromptChoice>
}

const NDJC_PWA_LAST_STANDALONE_SEEN_AT_KEY = 'ndjc:pwa-last-standalone-seen-at'
const NDJC_PWA_LAST_PROMPT_SEEN_AT_KEY = 'ndjc:pwa-last-prompt-seen-at'

function canUseDevelopmentDefaultStoreId(): boolean {
  return process.env.NODE_ENV !== 'production'
}

function isShowcaseRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false

  const navigatorWithStandalone = window.navigator as Navigator & {
    standalone?: boolean
  }

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  )
}

function isShowcaseIosDevice(): boolean {
  if (typeof window === 'undefined') return false

  const userAgent = window.navigator.userAgent || ''
  const platform = window.navigator.platform || ''
  const maxTouchPoints = window.navigator.maxTouchPoints || 0

  return (
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (platform === 'MacIntel' && maxTouchPoints > 1)
  )
}

function isShowcaseSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false

  const userAgent = window.navigator.userAgent || ''

  return (
    /Safari/i.test(userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent)
  )
}

function writeShowcasePwaStorageValue(key: string, value: string): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(key, value)
  } catch {
  }
}

function inspectShowcasePwaInstallState(hasInstallPrompt: boolean): AppRootPwaInstallState {
  if (typeof window === 'undefined') return 'unknown'

  const now = Date.now()

  if (isShowcaseRunningStandalone()) {
    writeShowcasePwaStorageValue(NDJC_PWA_LAST_STANDALONE_SEEN_AT_KEY, String(now))
    return 'standalone'
  }

  if (hasInstallPrompt) {
    writeShowcasePwaStorageValue(NDJC_PWA_LAST_PROMPT_SEEN_AT_KEY, String(now))
    return 'installable'
  }

  if (isShowcaseIosDevice()) {
    return isShowcaseSafariBrowser() ? 'ios-manual' : 'safari-required'
  }

  return 'browser'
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
  businessLifecycle,
  ui
}: {
  assembly: Assembly
  runtime: AppRootRuntimePort
  pwaUpdate: AppRootPwaUpdatePort
  businessLifecycle: AppRootBusinessLifecyclePort<TPermissionState, TRegistrationState, TMessageCode>
  ui: AppRootUiPresentationPort<TPermissionState, TRegistrationState, TMessageCode>
}) {
  const [pwaUpdateState, setPwaUpdateState] = useState(pwaUpdate.getSnapshot())
  const [notificationOptInVisible, setNotificationOptInVisible] = useState(false)
  const [notificationOptInPanelOpen, setNotificationOptInPanelOpen] = useState(false)
  const [notificationOptInBusy, setNotificationOptInBusy] = useState(false)
  const [notificationOptInMessageCode, setNotificationOptInMessageCode] = useState<TMessageCode | null>(businessLifecycle.initialNotificationState.messageCode)
  const [notificationOptInDebugMessage, setNotificationOptInDebugMessage] = useState<string | null>(null)
  const [notificationRegistered, setNotificationRegistered] = useState(false)
  const [notificationPermissionState, setNotificationPermissionState] = useState<TPermissionState>(businessLifecycle.initialNotificationState.permissionState)
  const [notificationRegistrationState, setNotificationRegistrationState] = useState<TRegistrationState>(businessLifecycle.initialNotificationState.registrationState)
  const [notificationDisplayScreen, setNotificationDisplayScreen] = useState('')
const [pwaInstallPromptEvent, setPwaInstallPromptEvent] = useState<NdjcBeforeInstallPromptEvent | null>(null)
const [pwaInstallState, setPwaInstallState] = useState<AppRootPwaInstallState>('unknown')
const [pwaInstallBusy, setPwaInstallBusy] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const inspected = businessLifecycle.inspectNotificationPermission()

    setNotificationPermissionState(inspected.permissionState)
    setNotificationOptInVisible(true)
    setNotificationOptInMessageCode(inspected.messageCode)
    setNotificationOptInDebugMessage(null)
  }, [businessLifecycle])

useEffect(() => {
  if (typeof window === 'undefined') return

  let latestInstallPromptEvent: NdjcBeforeInstallPromptEvent | null = null

  const refreshPwaInstallState = () => {
    setPwaInstallState(inspectShowcasePwaInstallState(Boolean(latestInstallPromptEvent)))
  }

  setPwaInstallState(inspectShowcasePwaInstallState(false))

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault()
    const installPromptEvent = event as NdjcBeforeInstallPromptEvent

    latestInstallPromptEvent = installPromptEvent
    setPwaInstallPromptEvent(installPromptEvent)
    setPwaInstallState(inspectShowcasePwaInstallState(true))
  }

  const handleAppInstalled = () => {
    latestInstallPromptEvent = null
    setPwaInstallPromptEvent(null)
    setPwaInstallBusy(false)
    setPwaInstallState(inspectShowcasePwaInstallState(false))
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      refreshPwaInstallState()
    }
  }

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleAppInstalled)
  window.addEventListener('focus', refreshPwaInstallState)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  return () => {
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.removeEventListener('appinstalled', handleAppInstalled)
    window.removeEventListener('focus', refreshPwaInstallState)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
}, [])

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

    setNotificationOptInBusy(true)

    try {
      const result = await businessLifecycle.registerPushDeviceForCurrentStore({
        runtimeStoreId,
        source
      })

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
      setNotificationOptInBusy(false)
    }
  }

  useEffect(() => {
    void registerPushDeviceForCurrentStore('startup')
  }, [runtimeStoreId, businessLifecycle])

async function promptInstallCurrentPwa(): Promise<void> {
  if (!pwaInstallPromptEvent) {
    setPwaInstallState(inspectShowcasePwaInstallState(false))
    return
  }

  setPwaInstallBusy(true)

  try {
    await pwaInstallPromptEvent.prompt()
    const choice = await pwaInstallPromptEvent.userChoice

    setPwaInstallPromptEvent(null)

    if (choice.outcome === 'accepted') {
      setPwaInstallState(inspectShowcasePwaInstallState(false))
    } else {
      setPwaInstallState(inspectShowcasePwaInstallState(false))
    }
  } finally {
    setPwaInstallBusy(false)
  }
}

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

      setPwaInstallState(inspectShowcasePwaInstallState(Boolean(pwaInstallPromptEvent)))
      pwaUpdate.onForeground()
      void runtime.requestPersistentStorage()
    },
    onBackground: () => {
      businessLifecycle.recordOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine)
      businessLifecycle.dispatchAppLifecycleEvent('background')
    }
  }), [pwaInstallPromptEvent, runtime, pwaUpdate, businessLifecycle])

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
      installState: pwaInstallState,
      installBusy: pwaInstallBusy,
      onRegister: () => {
        void registerPushDeviceForCurrentStore('manual')
      },
      onInstall: () => {
        void promptInstallCurrentPwa()
      },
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