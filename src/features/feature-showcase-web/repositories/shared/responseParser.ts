import { parseImageVariantMap } from '../../showcaseImageVariantMap'
import type { ShowcaseImageVariants } from '../../showcaseModels'
import type { StoreScopedCloudJson as ShowcaseRepositoryJson } from '../../showcaseStoreScopedCloudClient'

export function safeParseJsonObject(text: string | null): Record<string, unknown> | null {
  if (!text) return null
  try {
    const value = JSON.parse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>
    }
    return null
  } catch {
    return null
  }
}

export function safeParseJsonArray(text: string | null): unknown[] {
  if (!text) return []
  try {
    const value = JSON.parse(text)
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export function jsonString(value: Record<string, unknown>, key: string, fallback = ''): string {
  const raw = value[key]
  if (typeof raw === 'string') return raw
  if (typeof raw === 'number') return String(raw)
  if (typeof raw === 'boolean') return raw ? 'true' : 'false'
  return fallback
}

export function jsonNullableString(value: Record<string, unknown>, key: string): string | null {
  const raw = value[key]
  if (raw == null) return null
  if (typeof raw === 'string') return raw || null
  if (typeof raw === 'number') return String(raw)
  if (typeof raw === 'boolean') return raw ? 'true' : 'false'
  return null
}
export function firstNonBlankJsonString(value: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const next = jsonNullableString(value, key)
    if (next && next.trim()) return next.trim()
  }

  return null
}
export function jsonNumber(value: Record<string, unknown>, key: string, fallback = 0): number {
  const raw = value[key]
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

export function jsonNullableNumber(value: Record<string, unknown>, key: string): number | null {
  const raw = value[key]
  if (raw == null) return null
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string') {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function jsonBoolean(value: Record<string, unknown>, key: string, fallback = false): boolean {
  const raw = value[key]
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw !== 0
  if (typeof raw === 'string') {
    const next = raw.trim().toLowerCase()
    if (next === 'true') return true
    if (next === 'false') return false
    if (next === '1') return true
    if (next === '0') return false
  }
  return fallback
}

export function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(item => String(item || '').trim()).filter(Boolean)
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []

    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map(item => String(item || '').trim()).filter(Boolean)
      }
    } catch {
      return trimmed
        .split(',')
        .map(item => item.trim())
        .filter(Boolean)
    }
  }

  return []
}

export function parseCloudImageVariants(value: unknown): ShowcaseImageVariants | null {
  let raw: unknown = value

  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null

    try {
      raw = JSON.parse(trimmed)
    } catch {
      return null
    }
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const record = raw as Record<string, unknown>
  const variants: ShowcaseImageVariants = {
    originalUrl: jsonNullableString(record, 'originalUrl') || jsonNullableString(record, 'original_url'),
    largeUrl: jsonNullableString(record, 'largeUrl') || jsonNullableString(record, 'large_url'),
    mediumUrl: jsonNullableString(record, 'mediumUrl') || jsonNullableString(record, 'medium_url'),
    thumbUrl: jsonNullableString(record, 'thumbUrl') || jsonNullableString(record, 'thumb_url'),
    blurDataUrl: jsonNullableString(record, 'blurDataUrl') || jsonNullableString(record, 'blur_data_url'),
    ...(parseImageVariantMap(record.byUrl) ? { byUrl: parseImageVariantMap(record.byUrl) } : {})
  }

  if (
    !variants.originalUrl &&
    !variants.largeUrl &&
    !variants.mediumUrl &&
    !variants.thumbUrl &&
    !variants.blurDataUrl
  ) {
    return null
  }

  return variants
}

export function isCloudImageVariantSchemaError(body: string | null | undefined): boolean {
  const text = String(body || '').toLowerCase()

  return text.includes('image_variants') ||
    text.includes('cover_image_variants') ||
    text.includes('logo_image_variants') ||
    text.includes("could not find the 'image_variants' column") ||
    text.includes("could not find the 'cover_image_variants' column") ||
    text.includes("could not find the 'logo_image_variants' column") ||
    text.includes('column image_variants does not exist') ||
    text.includes('column cover_image_variants does not exist') ||
    text.includes('column logo_image_variants does not exist')
}

export function stripCloudImageVariantColumns<T extends Record<string, ShowcaseRepositoryJson>>(payload: T): T {
  const next = { ...payload }

  delete next.image_variants
  delete next.cover_image_variants
  delete next.logo_image_variants

  return next as T
}

export type PushDeviceAudience =
  | 'announcement_subscriber'
  | 'chat_client'
  | 'chat_merchant'
  | 'appointment_client'
  | 'appointment_merchant'

export type PushRequestActor = 'public' | 'merchant'

export function normalizePushAudience(value: string | null | undefined): string {
  const audience = String(value || '').trim().toLowerCase()

  if (audience === 'merchant') return 'chat_merchant'
  if (audience === 'customer') return 'announcement_subscriber'
  if (audience === 'client') return 'chat_client'
  if (audience === 'appointment') return 'appointment_client'
  if (audience === 'booking') return 'appointment_client'
  if (audience === 'booking_client') return 'appointment_client'
  if (audience === 'appointment_customer') return 'appointment_client'
  if (audience === 'appointment_merchant') return 'appointment_merchant'
  if (audience === 'booking_merchant') return 'appointment_merchant'

  if (audience === 'chat_merchant') return 'chat_merchant'
  if (audience === 'chat_client') return 'chat_client'
  if (audience === 'announcement_subscriber') return 'announcement_subscriber'
  if (audience === 'appointment_client') return 'appointment_client'
  if (audience === 'appointment_merchant') return 'appointment_merchant'

  return audience
}

export function isSupportedPushAudience(value: string): value is PushDeviceAudience {
  return (
    value === 'announcement_subscriber' ||
    value === 'chat_client' ||
    value === 'chat_merchant' ||
    value === 'appointment_client' ||
    value === 'appointment_merchant'
  )
}

export function normalizePushActor(value: string | null | undefined): PushRequestActor {
  const actor = String(value || '').trim().toLowerCase()
  return actor === 'merchant' ? 'merchant' : 'public'
}

export function normalizePushNotificationImageUrl(value: unknown): string {
  const url = String(value || '').trim()

  if (!url) return ''
  if (url.startsWith('/')) return url
  if (url.startsWith('https://')) return url
  if (url.startsWith('http://')) return url

  return ''
}

export function pushBadgeUrlForPushType(value: unknown): string {
  const type = String(value || '').trim().toLowerCase()

  if (type === 'chat' || type === 'message' || type === 'chat_message') {
    return '/icons/push/chat-badge.svg'
  }

  if (
    type === 'appointment' ||
    type === 'booking' ||
    type === 'appointment_created' ||
    type === 'appointment_cancelled' ||
    type === 'appointment_status'
  ) {
    return '/icons/push/appointment-badge.svg'
  }

  if (type === 'announcement' || type === 'announcements') {
    return '/icons/push/announcement-badge.svg'
  }

  return '/icons/maskable-192.png'
}