import type { PushDeviceUnregister, PushDeviceUpsert, PushRequestActor, ShowcaseRepositoryJson, CloudStorePwaProfile } from '../showcaseRepositoryCommon'
import { pickCloudStorePwaAppName, pickCloudStorePwaPushIconUrl } from '../showcaseRepositoryCommon'
import { isSupportedPushAudience, normalizePushActor, normalizePushAudience, pushBadgeUrlForPushType } from '../shared/responseParser'

type PushDeviceRepositoryContext = {
  requireStoreId: (storeId: string | null | undefined) => string
  pushDevicesTable: () => string
  sendPushUrl: () => string
  restUrl: (path: string) => string
  fetchStorePwaProfile: (storeId?: string | null) => Promise<CloudStorePwaProfile | null>
  httpPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  httpAuthPost: (url: string, body: ShowcaseRepositoryJson | string, prefer?: string | null, scopeStoreId?: string | null, scopeClientId?: string | null) => Promise<[number, string | null]>
  setUpsertCode: (code: number | null) => void
  setUpsertBody: (body: string | null) => void
  setPushCode: (code: number | null) => void
  setPushBody: (body: string | null) => void
}

function resolveCurrentPushAppOrigin(): string {
  if (typeof window === 'undefined') return ''

  return String(window.location.origin || '').trim()
}

function resolvePushEnvironmentFromOrigin(originInput: string): string {
  const origin = String(originInput || '').trim()

  if (!origin) return ''

  try {
    const hostname = new URL(origin).hostname.toLowerCase()

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0'
    ) {
      return 'development'
    }

    if (hostname.endsWith('.vercel.app')) {
      return 'preview'
    }

    return 'production'
  } catch {
    return ''
  }
}

export class PushDeviceRepository {
  constructor(private readonly context: PushDeviceRepositoryContext) {}

  async upsertPushDevice(input: PushDeviceUpsert): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const token = String(input.token || '').trim()
    const audience = normalizePushAudience(input.audience)
    const clientId = String(input.clientId || '').trim()
    const merchantId = String(input.merchantId || '').trim()
    const rawConversationId = String(input.conversationId || '').trim()
    const deviceInstallId = String(input.deviceInstallId || '').trim()
    const appOrigin = String(input.appOrigin || resolveCurrentPushAppOrigin()).trim()
    const appEnvironment = String(
      input.appEnvironment || resolvePushEnvironmentFromOrigin(appOrigin)
    ).trim()

    if (!token || !isSupportedPushAudience(audience)) return false
    if (!deviceInstallId) return false

    if ((audience === 'chat_client' || audience === 'appointment_client') && !clientId) {
      return false
    }

    if (audience === 'chat_client' && !rawConversationId) {
      return false
    }

    const conversationId =
      rawConversationId ||
      (audience === 'announcement_subscriber'
        ? '__announcement__'
        : audience === 'chat_merchant'
          ? '__merchant__'
          : audience === 'appointment_merchant'
            ? '__appointment_merchant__'
            : audience === 'appointment_client'
              ? '__appointment_client__'
              : null)

    const nowIso = new Date().toISOString()

    const edgePayload: Record<string, ShowcaseRepositoryJson> = {
      action: 'register_push_device',
      store_id: storeId,
      audience,
      token,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      platform: input.platform || 'web',
      app_version: input.appVersion || null,
      app_origin: appOrigin || null,
      app_environment: appEnvironment || null,
      device_install_id: deviceInstallId,
      updated_at: nowIso,
      last_seen_at: nowIso
    }

    const restPayload: Record<string, ShowcaseRepositoryJson> = {
      store_id: storeId,
      audience,
      token,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      platform: input.platform || 'web',
      app_version: input.appVersion || null,
      app_origin: appOrigin || null,
      app_environment: appEnvironment || null,
      device_install_id: deviceInstallId,
      updated_at: nowIso,
      last_seen_at: nowIso
    }

    const useEdgeFunctionRegistration =
      audience === 'announcement_subscriber' ||
      audience === 'chat_client' ||
      audience === 'appointment_client'

    if (useEdgeFunctionRegistration) {
      const url = this.context.sendPushUrl()
      const scopeClientId = clientId || null

      const [code, body] = await this.context.httpPost(
        url,
        edgePayload,
        null,
        storeId,
        scopeClientId
      )

      this.context.setUpsertCode(code)
      this.context.setUpsertBody(body)

      return code >= 200 && code <= 299
    }

    const upsertUrl = this.context.restUrl(
      `${this.context.pushDevicesTable()}?on_conflict=store_id,device_install_id,audience,conversation_scope`
    )

    const [code, body] = await this.context.httpAuthPost(
      upsertUrl,
      restPayload,
      'resolution=merge-duplicates,return=minimal',
      storeId
    )

    this.context.setUpsertCode(code)
    this.context.setUpsertBody(body)

    return code >= 200 && code <= 299
  }

  async unregisterPushDevice(input: PushDeviceUnregister): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const audience = normalizePushAudience(input.audience)
    const token = String(input.token || '').trim()
    const conversationId = String(input.conversationId || '').trim()
    const clientId = String(input.clientId || '').trim()
    const merchantId = String(input.merchantId || '').trim()
    const deviceInstallId = String(input.deviceInstallId || '').trim()

    if (!isSupportedPushAudience(audience)) return false
    if (!deviceInstallId && !token) return false

    const payload: Record<string, ShowcaseRepositoryJson> = {
      action: 'unregister_push_device',
      store_id: storeId,
      audience,
      token: token || null,
      conversation_id: conversationId || null,
      client_id: clientId || null,
      merchant_id: merchantId || null,
      device_install_id: deviceInstallId || null
    }

    const url = this.context.sendPushUrl()
    const scopeClientId = clientId || null
    const shouldUseMerchantAuth =
      audience === 'chat_merchant' ||
      audience === 'appointment_merchant'

    const [code, body] = shouldUseMerchantAuth
      ? await this.context.httpAuthPost(
          url,
          payload,
          null,
          storeId,
          scopeClientId
        )
      : await this.context.httpPost(
          url,
          payload,
          null,
          storeId,
          scopeClientId
        )

    this.context.setUpsertCode(code)
    this.context.setUpsertBody(body)

    return code >= 200 && code <= 299
  }

  private async dispatchPush(
    payload: Record<string, ShowcaseRepositoryJson>,
    options: {
      storeId: string
      actor: PushRequestActor
      scopeClientId?: string | null
    }
  ): Promise<boolean> {
    this.context.setPushCode(null)
    this.context.setPushBody(null)

    try {
      const storeId = this.context.requireStoreId(options.storeId)
      const scopeClientId = String(options.scopeClientId || '').trim() || null
      const url = this.context.sendPushUrl()
      const pushAppOrigin = resolveCurrentPushAppOrigin()
      const pushAppEnvironment = resolvePushEnvironmentFromOrigin(pushAppOrigin)
      const preparedPayload = await this.buildPushPayloadWithNotificationImages(payload, storeId)
      const preparedData = preparedPayload.data

      const nextPayload: Record<string, ShowcaseRepositoryJson> = {
        ...preparedPayload,
        target_app_origin: pushAppOrigin || null,
        targetAppOrigin: pushAppOrigin || null,
        target_environment: pushAppEnvironment || null,
        targetEnvironment: pushAppEnvironment || null,
        data: preparedData && typeof preparedData === 'object' && !Array.isArray(preparedData)
          ? {
              ...(preparedData as Record<string, ShowcaseRepositoryJson>),
              target_app_origin: pushAppOrigin || '',
              targetAppOrigin: pushAppOrigin || '',
              target_environment: pushAppEnvironment || '',
              targetEnvironment: pushAppEnvironment || ''
            }
          : preparedData
      }

      console.log('[NDJC_PUSH] dispatchPush request prepared.', {
        storeId,
        actor: options.actor,
        scopeClientId,
        url,
        type: nextPayload.type,
        push_type: nextPayload.push_type,
        audience: nextPayload.audience,
        target_audience: nextPayload.target_audience,
        appointment_id: nextPayload.appointment_id,
        open_as: nextPayload.open_as,
        target_client_id: nextPayload.target_client_id,
        target_app_origin: nextPayload.target_app_origin,
        target_environment: nextPayload.target_environment
      })

      const [code, body] = options.actor === 'merchant'
        ? await this.context.httpAuthPost(url, nextPayload, null, storeId)
        : await this.context.httpPost(url, nextPayload, null, storeId, scopeClientId)

      this.context.setPushCode(code)
      this.context.setPushBody(body)

      console.log('[NDJC_PUSH] dispatchPush response received.', {
        storeId,
        actor: options.actor,
        scopeClientId,
        code,
        body
      })

      return code >= 200 && code <= 299
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Unknown dispatchPush error')

      this.context.setPushCode(0)
      this.context.setPushBody(message)

      console.error('[NDJC_PUSH] dispatchPush threw before receiving send_push response.', {
        actor: options.actor,
        storeId: options.storeId,
        scopeClientId: options.scopeClientId || null,
        message,
        payload
      })

      return false
    }
  }

  private async buildPushPayloadWithNotificationImages(
    payload: Record<string, ShowcaseRepositoryJson>,
    storeId: string
  ): Promise<Record<string, ShowcaseRepositoryJson>> {
    const pushType = String(payload.push_type || payload.type || '').trim().toLowerCase()
    const badgeUrl = pushBadgeUrlForPushType(pushType)
    let iconUrl = ''
    let appName = 'NDJC'

    try {
      const profile = await this.context.fetchStorePwaProfile(storeId)
      iconUrl = pickCloudStorePwaPushIconUrl(profile)
      appName = pickCloudStorePwaAppName(profile)
    } catch {
      iconUrl = ''
      appName = 'NDJC'
    }

    const payloadTitle = String(payload.title || '').trim()
    const nextPayload: Record<string, ShowcaseRepositoryJson> = {
      ...payload,
      title: payloadTitle || appName,
      notification_app_name: appName,
      app_name: appName,
      notification_badge: badgeUrl,
      badge: badgeUrl
    }

    if (iconUrl) {
      nextPayload.notification_icon = iconUrl
      nextPayload.icon = iconUrl
    }

    const rawData = payload.data

    if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
      const data = rawData as Record<string, ShowcaseRepositoryJson>
      const dataTitle = String(data.title || '').trim()

      nextPayload.data = {
        ...data,
        title: dataTitle || payloadTitle || appName,
        notification_app_name: appName,
        app_name: appName,
        notification_badge: badgeUrl,
        badge: badgeUrl
      }

      if (iconUrl) {
        nextPayload.data.notification_icon = iconUrl
        nextPayload.data.icon = iconUrl
      }
    } else {
      nextPayload.data = {
        notification_app_name: appName,
        app_name: appName,
        notification_badge: badgeUrl,
        badge: badgeUrl
      }

      if (iconUrl) {
        nextPayload.data.notification_icon = iconUrl
        nextPayload.data.icon = iconUrl
      }
    }

    return nextPayload
  }

  async dispatchChatPush(input: {
    storeId?: string | null
    conversationId: string
    messageId: string
    title: string
    body: string
    senderRole: string
    targetAudience?: string | null
    openAs?: string | null
    targetClientId?: string | null
    senderClientId?: string | null
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const senderRole = String(input.senderRole || '').trim().toLowerCase()
    const actor: PushRequestActor = senderRole === 'merchant' ? 'merchant' : 'public'
    const normalizedTargetAudience = normalizePushAudience(input.targetAudience)
    const targetAudience = normalizedTargetAudience || (
      actor === 'merchant'
        ? 'chat_client'
        : 'chat_merchant'
    )
    const openAs = String(input.openAs || '').trim() || (
      targetAudience === 'chat_merchant'
        ? 'merchant'
        : 'client'
    )
    const scopeClientId = actor === 'public'
      ? String(input.senderClientId || input.targetClientId || '').trim()
      : null

    return this.dispatchPush({
      type: 'chat_message',
      push_type: 'chat_message',
      audience: targetAudience,
      target_audience: targetAudience,
      store_id: storeId,
      conversation_id: input.conversationId,
      message_id: input.messageId,
      title: input.title,
      body: input.body,
      actor,
      sender_role: input.senderRole,
      open_as: openAs,
      target_client_id: input.targetClientId || null,
      sender_client_id: input.senderClientId || null,
      data: {
        type: 'chat_message',
        push_type: 'chat_message',
        store_id: storeId,
        storeId,
        conversation_id: input.conversationId,
      message_id: input.messageId,
        conversationId: input.conversationId,
        audience: targetAudience,
        target_audience: targetAudience,
        open_as: openAs,
        openAs,
        target_client_id: input.targetClientId || '',
        targetClientId: input.targetClientId || '',
        sender_client_id: input.senderClientId || '',
        senderClientId: input.senderClientId || ''
      }
    }, {
      storeId,
      actor,
      scopeClientId
    })
  }

  async dispatchAppointmentPush(input: {
    storeId?: string | null
    appointmentId: string
    title: string
    body: string
    bodyPreview?: string | null
    targetAudience?: string | null
    openAs?: string | null
    targetClientId?: string | null
    scopeClientId?: string | null
    actor?: string | null
    pushType?: string | null
    appointmentStatus?: string | null
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const actor = normalizePushActor(input.actor || 'merchant')
    const requestedPushType = String(input.pushType || '').trim().toLowerCase()
    const pushType = requestedPushType === 'appointment_created' ||
      requestedPushType === 'appointment_status' ||
      requestedPushType === 'appointment_cancelled'
      ? requestedPushType
      : actor === 'public'
        ? 'appointment_created'
        : 'appointment_status'
    const appointmentStatus = String(input.appointmentStatus || '').trim()
    const normalizedTargetAudience = normalizePushAudience(input.targetAudience)
    const targetAudience = normalizedTargetAudience || (
      actor === 'public'
        ? 'appointment_merchant'
        : 'appointment_client'
    )
    const openAs = String(input.openAs || '').trim() || (
      actor === 'public'
        ? 'merchant'
        : 'client'
    )
    const scopeClientId = actor === 'public'
      ? String(input.scopeClientId || input.targetClientId || '').trim()
      : null

    return this.dispatchPush({
      type: pushType,
      push_type: pushType,
      audience: targetAudience,
      target_audience: targetAudience,
      store_id: storeId,
      appointment_id: input.appointmentId,
      appointment_status: appointmentStatus || null,
      appointmentStatus: appointmentStatus || null,
      open_as: openAs,
      target_client_id: input.targetClientId || null,
      scope_client_id: input.scopeClientId || null,
      actor,
      title: input.title,
      body: input.body,
      body_preview: input.bodyPreview || input.body,
      data: {
        type: pushType,
        push_type: pushType,
        store_id: storeId,
        storeId,
        appointment_id: input.appointmentId,
        appointmentId: input.appointmentId,
        appointment_status: appointmentStatus || '',
        appointmentStatus: appointmentStatus || '',
        status: appointmentStatus || '',
        audience: targetAudience,
        target_audience: targetAudience,
        open_as: openAs,
        openAs,
        target_client_id: input.targetClientId || '',
        targetClientId: input.targetClientId || ''
      }
    }, {
      storeId,
      actor,
      scopeClientId
    })
  }

  async dispatchAnnouncementPush(input: {
    storeId?: string | null
    announcementId: string
    bodyPreview: string
  }): Promise<boolean> {
    const storeId = this.context.requireStoreId(input.storeId)
    const bodyPreview = String(input.bodyPreview || '').trim() || 'Tap to view the latest update'

    return this.dispatchPush({
      type: 'announcement',
      push_type: 'announcement',
      audience: 'announcement_subscriber',
      target_audience: 'announcement_subscriber',
      store_id: storeId,
      announcement_id: input.announcementId,
      actor: 'merchant',
      open_as: 'client',
      title: 'New announcement',
      body: bodyPreview,
      data: {
        type: 'announcement',
        push_type: 'announcement',
        store_id: storeId,
        storeId,
        announcement_id: input.announcementId,
        announcementId: input.announcementId,
        audience: 'announcement_subscriber',
        target_audience: 'announcement_subscriber',
        open_as: 'client',
        openAs: 'client'
      }
    }, {
      storeId,
      actor: 'merchant',
      scopeClientId: null
    })
  }
}