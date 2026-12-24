import { hasPushOptIn, savePushOptIn, type PushAudience } from './pushOptInPreference'
import { currentMerchantSession, bindMerchantSessionToRepository } from '../auth/showcaseStoreSession'
import { announcementPreferenceKey, readAnnouncementNotificationPreference, saveAnnouncementNotificationPreference } from './announcementNotificationPreference'
export { readAnnouncementNotificationPreference, subscribeAnnouncementNotificationPreference } from './announcementNotificationPreference'
import { ensureShowcaseGuestSession } from '../auth/showcaseGuestIdentity'
import {
  createShowcaseCloudRepository,
  type PushDeviceUpsert,
  type PushDeviceUnregister,
  type ShowcaseCloudRepository
} from '@/features/feature-showcase-web/showcaseCloudRepository'
import { createShowcaseCloudRepositoryConfig } from '@/features/feature-showcase-web/showcaseCloudConfig'
import {
  readWebPushAvailability,
  readNdjcNotificationPermission,
  requestNdjcNotificationPermission,
  type NdjcPushRegistrationTokenResult
} from '@/pwa/webPushRegistration'

export const NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY = 'ndjc_pwa_device_install_id'
const NDJC_NOTIFICATION_OPT_IN_ENABLED_STORAGE_KEY = 'ndjc_notification_opt_in_enabled'
const NDJC_NOTIFICATION_OPT_IN_DISMISSED_STORAGE_KEY = 'ndjc_notification_opt_in_dismissed'
const NDJC_PUSH_TOKEN_FINGERPRINT_STORAGE_KEY = 'ndjc_pwa_push_token_fingerprint'
const NDJC_PUSH_TOKEN_LAST_REFRESH_STORAGE_KEY = 'ndjc_pwa_push_token_last_refresh_at'

export type ShowcaseNotificationPermissionState = import('@/contracts/showcase-ui/pwa').ShowcaseNotificationPermissionState

export type ShowcaseNotificationRegistrationState = import('@/contracts/showcase-ui/pwa').ShowcaseNotificationRegistrationState

export type ShowcasePushRegistrationSource =
  | 'manual'
  | 'startup'

export type ShowcaseNotificationMessageCode = import('@/contracts/showcase-ui/pwa').ShowcaseNotificationMessageCode

export type ShowcasePushRegistrationResult = {
  success: boolean
  permissionState: ShowcaseNotificationPermissionState
  registrationState: ShowcaseNotificationRegistrationState
  registered: boolean
  messageCode: ShowcaseNotificationMessageCode
  debugMessage?: string | null
}

export function createPwaDeviceInstallId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `web_${crypto.randomUUID()}`
  }

  return `web_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

export function getOrCreatePwaDeviceInstallId(): string {
  if (typeof window === 'undefined') {
    return createPwaDeviceInstallId()
  }

  const existing = window.localStorage.getItem(NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY)
  if (existing && existing.trim()) {
    return existing.trim()
  }

  const created = createPwaDeviceInstallId()
  window.localStorage.setItem(NDJC_PWA_DEVICE_INSTALL_ID_STORAGE_KEY, created)
  return created
}

export function upsertShowcasePushDevice(
  repository: Pick<ShowcaseCloudRepository, 'upsertPushDevice'>,
  registrationToken: NdjcPushRegistrationTokenResult,
  input: Omit<PushDeviceUpsert, 'token' | 'platform' | 'appVersion'>
): Promise<boolean> {
  return repository.upsertPushDevice({
    ...input,
    token: registrationToken.token,
    platform: registrationToken.platform,
    appVersion: registrationToken.appVersion,
    deviceInstallId: input.deviceInstallId || getOrCreatePwaDeviceInstallId()
  })
}

export async function unregisterShowcaseMerchantPushDevices(
  repository: Pick<ShowcaseCloudRepository, 'unregisterPushDevice'>,
  input: Pick<PushDeviceUnregister, 'storeId' | 'deviceInstallId'>
): Promise<boolean> {
  const deviceInstallId = input.deviceInstallId || getOrCreatePwaDeviceInstallId()
  const chatUnregistered = await repository.unregisterPushDevice({
    storeId: input.storeId,
    audience: 'chat_merchant',
    conversationId: '__merchant__',
    deviceInstallId
  })
  const appointmentUnregistered = await repository.unregisterPushDevice({
    storeId: input.storeId,
    audience: 'appointment_merchant',
    conversationId: '__appointment_merchant__',
    deviceInstallId
  })

  return chatUnregistered || appointmentUnregistered
}

function createPushTokenFingerprint(token: string): string {
  const normalized = String(token || '').trim()

  if (!normalized) {
    return ''
  }

  return [
    normalized.length,
    normalized.slice(0, 16),
    normalized.slice(-16)
  ].join(':')
}

function resolveBrowserNotificationPermission(): ShowcaseNotificationPermissionState {
  return readNdjcNotificationPermission()
}

function formatPushRegistrationDebugMessage(input: {
  message: string
  name: string | null
  code: string | null
  permission: NotificationPermission | 'unsupported'
  isSecureContext: boolean
  serviceWorkerMode?: string | null
  serviceWorkerScope: string | null
  serviceWorkerActive: boolean
  serviceWorkerScriptURL: string | null
  userAgent: string
}): string {
  const lines = [
    'Push registration debug',
    `Error: ${input.message}`,
    `Name: ${input.name || 'unknown'}`,
    `Code: ${input.code || 'unknown'}`,
    `Permission: ${input.permission}`,
    `Secure context: ${input.isSecureContext ? 'yes' : 'no'}`,
    `Service worker mode: ${input.serviceWorkerMode || 'unknown'}`,
    `Service worker active: ${input.serviceWorkerActive ? 'yes' : 'no'}`,
    `Service worker scope: ${input.serviceWorkerScope || 'none'}`,
    `Service worker script: ${input.serviceWorkerScriptURL || 'none'}`,
    `User agent: ${input.userAgent || 'unknown'}`
  ]

  return lines.join('\n')
}

export function inspectShowcaseNotificationPermission(): {
  permissionState: ShowcaseNotificationPermissionState
  messageCode: ShowcaseNotificationMessageCode
} {
  const permissionState = resolveBrowserNotificationPermission()

  if (permissionState === 'granted') {
    return {
      permissionState,
      messageCode: 'notifications-allowed-auto'
    }
  }

  if (permissionState === 'denied') {
    return {
      permissionState,
      messageCode: 'notifications-blocked-site-settings'
    }
  }

  if (permissionState === 'unsupported') {
    return {
      permissionState,
      messageCode: 'notifications-unsupported-browser'
    }
  }

  return {
    permissionState,
    messageCode: null
  }
}

export async function updateShowcaseAnnouncementSubscription(storeId: string, enabled: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) return false
  try {
    if (enabled && await requestNdjcNotificationPermission() !== 'granted') return false
    const guest = await ensureShowcaseGuestSession()
    const repository = createShowcaseCloudRepository(createShowcaseCloudRepositoryConfig(storeId))
    const deviceInstallId = getOrCreatePwaDeviceInstallId()
    if (!enabled) {
      const ok = await repository.unregisterPushDevice({
        storeId, audience: 'announcement_subscriber', conversationId: '__announcement__',
        clientId: guest.user.id, deviceInstallId
      })
      if (ok) saveAnnouncementNotificationPreference(storeId, false)
      return ok
    }
    const { getNdjcPushRegistrationTokenForCurrentBrowser } = await import('@/pwa/webPushRegistration')
    const token = await getNdjcPushRegistrationTokenForCurrentBrowser()
    if (!token) return false
    const ok = await upsertShowcasePushDevice(repository, token, {
      storeId, audience: 'announcement_subscriber', conversationId: '__announcement__',
      clientId: guest.user.id, deviceInstallId
    })
    if (ok) saveAnnouncementNotificationPreference(storeId, true)
    return ok
  } catch { return false }
}

export async function registerShowcasePushDeviceForCurrentStore({
  runtimeStoreId,
  source,
  audience = 'customer'
}: {
  runtimeStoreId: string
  source: ShowcasePushRegistrationSource
  audience?: PushAudience
}): Promise<ShowcasePushRegistrationResult> {
  if (typeof window === 'undefined') {
    return {
      success: false,
      permissionState: 'unsupported',
      registrationState: 'failed',
      registered: false,
      messageCode: 'notifications-unsupported-browser'
    }
  }

  if (readWebPushAvailability() === 'ios-install-required') {
    return { success: false, permissionState: readNdjcNotificationPermission(), registrationState: 'idle',
      registered: false, messageCode: 'notifications-ios-install-required' }
  }

  if (readWebPushAvailability() === 'unsupported') {
    return { success: false, permissionState: readNdjcNotificationPermission(), registrationState: 'failed',
      registered: false, messageCode: 'notifications-unsupported-browser' }
  }

  if (!('Notification' in window)) {
    return {
      success: false,
      permissionState: 'unsupported',
      registrationState: 'failed',
      registered: false,
      messageCode: 'notifications-unsupported-browser'
    }
  }

  if (window.navigator.onLine === false) {
    return {
      success: false,
      permissionState: Notification.permission,
      registrationState: 'failed',
      registered: false,
      messageCode: source === 'manual' ? 'offline-reconnect' : null
    }
  }

  const merchant = audience === 'merchant' ? currentMerchantSession() : null
  if (audience === 'merchant' && (!merchant || merchant.storeId !== runtimeStoreId)) {
    return { success: false, permissionState: Notification.permission, registrationState: 'idle',
      registered: false, messageCode: null }
  }
  const optedIn = hasPushOptIn(runtimeStoreId, audience, merchant?.authUserId)
  const announcementOptedIn = audience === 'customer' && readAnnouncementNotificationPreference(runtimeStoreId) === true
  if (source === 'startup' && ((!optedIn && !announcementOptedIn) || Notification.permission !== 'granted')) {
    return { success: false, permissionState: Notification.permission, registrationState: 'idle',
      registered: false, messageCode: null }
  }

  try {
    const permission = Notification.permission === 'granted'
      ? 'granted'
      : source === 'manual'
        ? await requestNdjcNotificationPermission()
        : Notification.permission

    if (permission !== 'granted') {
      return {
        success: false,
        permissionState: permission,
        registrationState: 'failed',
        registered: false,
        messageCode: permission === 'denied'
          ? 'notifications-blocked-enable-site-settings'
          : 'notifications-not-enabled-try-later'
      }
    }

    const {
      getLastNdjcWebPushRegistrationFailure,
      getNdjcPushRegistrationTokenForCurrentBrowser,
      runNdjcPushRegistrationComparisonDiagnostics
    } = await import('@/pwa/webPushRegistration')
    const registrationToken = await getNdjcPushRegistrationTokenForCurrentBrowser()

    if (!registrationToken) {
      const failure = getLastNdjcWebPushRegistrationFailure()
      const debugMessages = [
        failure ? formatPushRegistrationDebugMessage(failure) : null,
        source === 'manual'
          ? await runNdjcPushRegistrationComparisonDiagnostics().catch(error => [
              'Push registration comparison diagnostics',
              `Error: ${error instanceof Error ? error.message : String(error)}`,
              `Name: ${error instanceof Error ? error.name || 'unknown' : 'unknown'}`
            ].join('\n'))
          : null
      ]
      const debugMessage = debugMessages
        .filter((message): message is string => Boolean(message && message.trim()))
        .join('\n\n')

      return {
        success: false,
        permissionState: 'granted',
        registrationState: 'failed',
        registered: false,
        messageCode: 'push-registration-failed-after-allowed',
        debugMessage: debugMessage || null
      }
    }

    const token = registrationToken.token
    const tokenFingerprint = createPushTokenFingerprint(token)

    const deviceInstallId = getOrCreatePwaDeviceInstallId()
    const repository = createShowcaseCloudRepository(
      createShowcaseCloudRepositoryConfig(runtimeStoreId)
    )
    if (audience === 'merchant' && merchant) {
      bindMerchantSessionToRepository(repository)
      const chat = await upsertShowcasePushDevice(repository, registrationToken, {
        storeId: runtimeStoreId, audience: 'chat_merchant', conversationId: '__merchant__',
        merchantId: merchant.authUserId, deviceInstallId
      })
      const booking = await upsertShowcasePushDevice(repository, registrationToken, {
        storeId: runtimeStoreId, audience: 'appointment_merchant', conversationId: '__appointment_merchant__',
        merchantId: merchant.authUserId, deviceInstallId
      })
      if (chat && booking) savePushOptIn(runtimeStoreId, 'merchant', merchant.authUserId)
      let guestBooking = false
      let guestChat = true
      const registerAnnouncements = readAnnouncementNotificationPreference(runtimeStoreId) === true ||
        (source === 'manual' && window.localStorage.getItem(announcementPreferenceKey(runtimeStoreId)) !== '0')
      let guestAnnouncements = !registerAnnouncements
      if (chat && booking) {
        try {
          const guest = await ensureShowcaseGuestSession()
          guestBooking = await upsertShowcasePushDevice(repository, registrationToken, {
            storeId: runtimeStoreId, audience: 'appointment_client', conversationId: '__appointment_client__',
            clientId: guest.user.id, deviceInstallId
          })
          if (guestBooking) savePushOptIn(runtimeStoreId, 'customer')
          if (guestBooking) {
            const conversation = await repository.findChatConversation({ storeId: runtimeStoreId, clientId: guest.user.id })
            if (conversation) guestChat = await upsertShowcasePushDevice(repository, registrationToken, {
              storeId: runtimeStoreId, audience: 'chat_client', conversationId: conversation.id,
              clientId: guest.user.id, deviceInstallId
            })
          }
          if (registerAnnouncements) {
            guestAnnouncements = await upsertShowcasePushDevice(repository, registrationToken, {
              storeId: runtimeStoreId, audience: 'announcement_subscriber', conversationId: '__announcement__',
              clientId: guest.user.id, deviceInstallId
            })
            if (guestAnnouncements) saveAnnouncementNotificationPreference(runtimeStoreId, true)
          }
        } catch { /* Merchant registration remains valid if guest registration fails. */ }
      }
      const complete = chat && booking && guestBooking && guestChat && guestAnnouncements
      return { success: complete, permissionState: 'granted',
        registrationState: complete ? 'registered' : 'failed', registered: chat || booking,
        messageCode: complete ? 'notifications-enabled-device' : chat || booking ? 'notifications-partial' : 'device-registration-failed' }
    }
    const showcaseClientId = (await ensureShowcaseGuestSession()).user.id
    const preference = readAnnouncementNotificationPreference(runtimeStoreId)
    const enableAnnouncements = preference === true ||
      (source === 'manual' && window.localStorage.getItem(announcementPreferenceKey(runtimeStoreId)) !== '0')
    const registeredAnnouncements = enableAnnouncements && await upsertShowcasePushDevice(repository, registrationToken, {
      storeId: runtimeStoreId, audience: 'announcement_subscriber', conversationId: '__announcement__',
      clientId: showcaseClientId, deviceInstallId
    })
    if (registeredAnnouncements) saveAnnouncementNotificationPreference(runtimeStoreId, true)
    const registerAppointments = source === 'manual' ||
      hasPushOptIn(runtimeStoreId, 'customer')
    const registeredAppointments = registerAppointments && await upsertShowcasePushDevice(repository, registrationToken, {
      storeId: runtimeStoreId, audience: 'appointment_client', conversationId: '__appointment_client__',
      clientId: showcaseClientId, deviceInstallId
    })
    const registered = registeredAnnouncements || registeredAppointments
    if (registered && !registerAppointments && source === 'startup') {
      return { success: true, permissionState: 'granted', registrationState: 'idle',
        registered: false, messageCode: null }
    }
    if (!registered) {
      return {
        success: false, permissionState: 'granted', registrationState: 'failed',
        registered: false, messageCode: 'device-registration-failed'
      }
    }
    window.localStorage.setItem(NDJC_PUSH_TOKEN_FINGERPRINT_STORAGE_KEY, tokenFingerprint)
    window.localStorage.setItem(NDJC_PUSH_TOKEN_LAST_REFRESH_STORAGE_KEY, String(Date.now()))
    if (registeredAppointments && source === 'manual') savePushOptIn(runtimeStoreId, 'customer')
    if (registeredAppointments) window.localStorage.setItem(NDJC_NOTIFICATION_OPT_IN_ENABLED_STORAGE_KEY, '1')
    window.localStorage.removeItem(NDJC_NOTIFICATION_OPT_IN_DISMISSED_STORAGE_KEY)

    const partial = (enableAnnouncements && !registeredAnnouncements) ||
      (registerAppointments && !registeredAppointments)
    return {
      success: !partial,
      permissionState: 'granted',
      registrationState: partial ? 'failed' : 'registered',
      registered: true,
      messageCode: partial ? 'notifications-partial' : source === 'manual'
        ? 'notifications-enabled-device'
        : 'notifications-active'
    }
  } catch (error) {
    const debugMessage = error instanceof Error
      ? [
          'Push registration debug',
          `Error: ${error.message}`,
          `Name: ${error.name || 'unknown'}`,
          'Code: unknown',
          `Permission: ${resolveBrowserNotificationPermission()}`
        ].join('\n')
      : [
          'Push registration debug',
          `Error: ${String(error)}`,
          'Name: unknown',
          'Code: unknown',
          `Permission: ${resolveBrowserNotificationPermission()}`
        ].join('\n')

    return {
      success: false,
      permissionState: resolveBrowserNotificationPermission(),
      registrationState: 'failed',
      registered: false,
      messageCode: 'push-registration-failed-check-connection',
      debugMessage
    }
  }
}
