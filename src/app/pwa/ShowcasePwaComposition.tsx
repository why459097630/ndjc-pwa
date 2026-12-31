'use client'

import { useEffect, useMemo } from 'react'
import type { Assembly } from '@/core/assembly/types'
import { registerModuleRenderer, type ModuleUiRenderer } from '@/core/runtime/moduleScreenRegistry'
import { createPwaUpdateController } from '@/pwa/pwaUpdateController'
import { createPwaInstallController } from '@/pwa/pwaInstallController'
import { requestShowcasePersistentStorage } from '@/pwa/persistentStorage'
import { markShowcaseBoot } from '@/pwa/showcaseBootDiagnostics'
import { PushDiagnosticsPanel } from '@/pwa/PushDiagnosticsPanel'
import {
  dispatchShowcaseAppLifecycleEvent,
  recordShowcaseOnlineState
} from '@/pwa/showcaseAppLifecycle'
import {
  inspectShowcaseNotificationPermission,
  registerShowcasePushDeviceForCurrentStore,
  readShowcaseNotificationSettings,
  setShowcaseNotificationsEnabled,
  setShowcaseActivityNotificationsEnabled,
  retryShowcaseNotificationCleanup,
  subscribeAnnouncementNotificationPreference,
  type ShowcaseNotificationMessageCode,
  type ShowcaseNotificationPermissionState,
  type ShowcaseNotificationRegistrationState
} from '@/features/feature-showcase-web/push/showcasePushRegistrationService'
import { subscribeNotificationDevicePreference } from '@/features/feature-showcase-web/push/notificationDevicePreference'
import { showcaseFeatureAssembly } from '@/features/feature-showcase-web/showcaseFeatureAssembly'
import { CleanNeutralShowcaseUiRenderer } from '@/ui-packs/ui-pack-clean-neutral-web/CleanNeutralShowcaseUiRenderer'
import { AppRoot } from '@/core/runtime/AppRoot'
import type {
  AppRootBusinessLifecyclePort,
  AppRootRuntimePort,
  AppRootUiPresentationPort
} from '@/core/runtime/appRootPorts'

// This mark follows evaluation of the composition's static imports.
markShowcaseBoot('composition-module-evaluated')

const showcaseModuleRenderer: ModuleUiRenderer = {
  Render: ({ routeId, navigator, assembly }) => showcaseFeatureAssembly.AppRoot({
    routeId,
    storeId: assembly.storeId,
    appName: assembly.appName,
    privacyUrl: assembly.privacyUrl,
    merchantEmail: assembly.merchantEmail,
    registerSwipeBackHandler: navigator.registerSwipeBackHandler,
    ui: CleanNeutralShowcaseUiRenderer
  })
}

registerModuleRenderer('feature-showcase-web', 'ui-pack-showcase-greenpink-web', showcaseModuleRenderer)
registerModuleRenderer('feature-showcase-web', 'ui-pack-clean-neutral-web', showcaseModuleRenderer)

const NDJC_SHOWCASE_SCREEN_CHANGE_EVENT = 'ndjc:showcase-screen-change'
const NDJC_SHOWCASE_CURRENT_SCREEN_KEY = '__ndjc_showcase_current_screen__'

const NOTIFICATION_OPT_IN_VISIBLE_SHOWCASE_SCREENS = new Set<string>([
  'Home',
  'Announcements',
  'Favorites',
  'StoreProfileView',
  'CustomerBookings',
  'Detail',
  'Admin'
])

function getCurrentShowcaseScreen(): string {
  if (typeof window === 'undefined') return ''

  return String(
    window[NDJC_SHOWCASE_CURRENT_SCREEN_KEY as keyof Window] || ''
  ).trim()
}

function subscribeToShowcaseScreenChanges(listener: (screenName: string) => void): () => void {
  const handleShowcaseScreenChange = (event: Event) => {
    const detail = event instanceof CustomEvent ? event.detail : null
    const screenName = String(detail?.screen || '').trim()

    if (screenName) {
      listener(screenName)
    }
  }

  window.addEventListener(NDJC_SHOWCASE_SCREEN_CHANGE_EVENT, handleShowcaseScreenChange)

  return () => {
    window.removeEventListener(NDJC_SHOWCASE_SCREEN_CHANGE_EVENT, handleShowcaseScreenChange)
  }
}

function canShowNotificationOptInOnScreen(screenName: string): boolean {
  return NOTIFICATION_OPT_IN_VISIBLE_SHOWCASE_SCREENS.has(screenName)
}

const showcaseRuntime: AppRootRuntimePort = {
  requestPersistentStorage: async () => {
    await requestShowcasePersistentStorage()
  }
}

const showcaseBusinessLifecycle: AppRootBusinessLifecyclePort<
  ShowcaseNotificationPermissionState,
  ShowcaseNotificationRegistrationState,
  Exclude<ShowcaseNotificationMessageCode, null>
> = {
  initialNotificationState: {
    permissionState: 'default',
    registrationState: 'idle',
    messageCode: null
  },
  inspectNotificationPermission: inspectShowcaseNotificationPermission,
  getNotificationAudience: screen => screen === 'Admin' ? 'merchant' : 'customer',
  registerPushDeviceForCurrentStore: registerShowcasePushDeviceForCurrentStore,
  readNotificationSettings: readShowcaseNotificationSettings,
  subscribeNotificationSettings: (storeId, update) => {
    const device = subscribeNotificationDevicePreference(storeId, update)
    const activity = subscribeAnnouncementNotificationPreference(storeId, update)
    return () => { device(); activity() }
  },
  setNotificationsEnabled: setShowcaseNotificationsEnabled,
  setActivityNotificationsEnabled: setShowcaseActivityNotificationsEnabled,
  retryNotificationCleanup: retryShowcaseNotificationCleanup,
  recordOnlineState: recordShowcaseOnlineState,
  dispatchAppLifecycleEvent: dispatchShowcaseAppLifecycleEvent,
  getCurrentScreen: getCurrentShowcaseScreen,
  subscribeToScreenChanges: subscribeToShowcaseScreenChanges,
  canShowNotificationOptInOnScreen
}

const showcaseUiPresentation: AppRootUiPresentationPort<
  ShowcaseNotificationPermissionState,
  ShowcaseNotificationRegistrationState,
  Exclude<ShowcaseNotificationMessageCode, null>
> = {
  PwaUpdateBanner: CleanNeutralShowcaseUiRenderer.PwaUpdateBanner,
  NotificationOptInPanel: CleanNeutralShowcaseUiRenderer.NotificationOptInPanel,
  NotificationOptInFloatingButton: CleanNeutralShowcaseUiRenderer.NotificationOptInFloatingButton
}

export function ShowcasePwaComposition({ assembly, diagnosticsStoreId }: { assembly: Assembly; diagnosticsStoreId?: string }) {
  const pwaUpdate = useMemo(() => createPwaUpdateController(), [])
  const pwaInstall = useMemo(() => createPwaInstallController(), [])

  useEffect(() => {
    return () => {
      pwaUpdate.dispose()
    }
  }, [pwaUpdate])

  useEffect(() => {
    pwaInstall.start()

    return () => {
      pwaInstall.dispose()
    }
  }, [pwaInstall])

  return (
    <>
      <AppRoot<
        ShowcaseNotificationPermissionState,
        ShowcaseNotificationRegistrationState,
        Exclude<ShowcaseNotificationMessageCode, null>
      >
        assembly={assembly}
        runtime={showcaseRuntime}
        pwaUpdate={pwaUpdate}
        pwaInstall={pwaInstall}
        businessLifecycle={showcaseBusinessLifecycle}
        ui={showcaseUiPresentation}
      />
      {diagnosticsStoreId && <PushDiagnosticsPanel storeId={diagnosticsStoreId} />}
    </>
  )
}
