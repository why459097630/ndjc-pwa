export { trimSlashes, normalizePathPart } from '../showcaseCloudConfig'
import type { ShowcaseBookingReminderMode } from '@/contracts/showcase-ui/booking'
import type { ShowcaseImageVariants } from '../showcaseModels'
import type { PushDeviceAudience } from './shared/responseParser'
import { normalizePushNotificationImageUrl } from './shared/responseParser'

export type { DemoDish, ShowcaseImageVariants } from '../showcaseModels'
export type { PushDeviceAudience, PushRequestActor } from './shared/responseParser'
export {
  normalizePushAudience,
  isSupportedPushAudience,
  normalizePushActor,
  normalizePushNotificationImageUrl,
  pushBadgeUrlForPushType
} from './shared/responseParser'
export {
  safeParseJsonObject,
  safeParseJsonArray,
  jsonString,
  jsonNullableString,
  firstNonBlankJsonString,
  jsonNumber,
  jsonNullableNumber,
  jsonBoolean,
  parseStringArray
} from './shared/responseParser'
export {
  parseCloudImageVariants,
  isCloudImageVariantSchemaError,
  stripCloudImageVariantColumns
} from './shared/responseParser'
export {
  nowMillis,
  nowSeconds,
  parseIsoMillis,
  formatIsoUtcMillis
} from '../showcaseDateTime'
export type {
  RepositoryConfigInput,
  RepositoryTableNames,
  RepositoryBucketNames,
  RepositoryEdgeFunctionNames
} from './shared/repositoryConfig'
export {
  DEFAULT_TABLES,
  DEFAULT_BUCKETS,
  DEFAULT_EDGE_FUNCTIONS,
  readEnv,
  resolveSupabaseUrl,
  resolveSupabaseAnonKey
} from './shared/repositoryConfig'
export { decodeJwtPayload, tokenExpiresAt } from './shared/authHelpers'
export {
  SHOWCASE_BUCKETS,
  SHOWCASE_EDGE_FUNCTIONS,
  SHOWCASE_PAGE_SIZE,
  SHOWCASE_TABLES,
  resolveShowcaseSupabaseAnonKey,
  resolveShowcaseSupabaseUrl
} from '../showcaseCloudConfig'
export {
  StoreScopedCloudClient,
  isRawArrayPayload,
  stringifyRequestBody
} from '../showcaseStoreScopedCloudClient'
export type {
  StoreScopedCloudHttpResult as ShowcaseRepositoryHttpResult,
  StoreScopedCloudJson as ShowcaseRepositoryJson,
  StoreScopedCloudRequestOptions as ShowcaseRepositoryRequestOptions
} from '../showcaseStoreScopedCloudClient'
export {
  getFreshShowcaseAccessToken,
  refreshShowcaseAuthSession,
  requireFreshShowcaseAccessToken,
  signInShowcaseAuthWithPassword,
  signOutShowcaseAuth
} from '../auth/showcaseAuthSessionManager'
export {
  buildI18nValue,
  jsonRecord,
  pickI18nText
} from '../showcaseI18n'


export type CloudCategory = {
  id: string
  name: string
  sortOrder: number | null
}

export type CloudDish = {
  id: string | null
  name: string
  description: string | null
  categoryId: string | null
  categoryName: string | null
  price: number
  discountPrice: number | null
  bookingDurationMinutes: number | null
  bookingDepositRequired: boolean
  bookingDepositAmountSet: boolean
  bookingDepositMode: import('@/contracts/showcase-ui/bookingPayments').ServiceDepositMode
  bookingDepositValue: number | null
  bookingDepositQuote?: import('@/contracts/showcase-ui/bookingPayments').BookingDepositQuote
  recommended: boolean
  soldOut: boolean
  hidden: boolean
  imageUrl: string | null
  imageUrls: string[]
  imageVariants?: ShowcaseImageVariants | null
  tags: string[]
  externalLink: string | null
  createdAt: number | null
  updatedAt: number | null
  clickCount: number
}

export type CloudDishFilterRow = {
  categoryName: string | null
  tags: string[]
}

export type CloudStoreProfile = {
  storeId: string
  title: string
  subtitle: string
  description: string
  address: string
  hours: string
  mapUrl: string
  extraContactsJson: string
  servicesJson: string
  coverUrl: string
  logoUrl: string
  coverImageVariants?: ShowcaseImageVariants | null
  logoImageVariants?: ShowcaseImageVariants | null
  businessStatus: string
  updatedAt: number | null
  version?: string | null
  defaultTexts?: {
    title: string
    subtitle: string
    description: string
    address: string
    hours: string
    businessStatus: string
  }
}

export type CloudStorePwaProfile = {
  storeId: string
  appName: string
  merchantEmail: string
  shortName: string
  description: string
  sourceIconUrl?: string
  notificationIconUrl: string
  icon192Url: string
  icon512Url: string
  maskable192Url: string
  maskable512Url: string
  appleTouchIconUrl: string
  themeColor: string
  backgroundColor: string
  updatedAt: number | null
}

export type CloudAnnouncement = {
  revision?: number | null
  id: string
  storeId: string
  coverUrl: string | null
  coverImageVariants?: ShowcaseImageVariants | null
  body: string
  status: string
  updatedAt: number | null
  createdAt: number | null
  viewCount: number
}

export type CloudBookingAvailability = {
  timeZone: string
  durationMinutes: number
  days: { date: string; available: boolean; reason: string; times: { time: string; available: boolean }[] }[]
}

export type CloudAppointmentSettings = {
  version?: string | null
  storeId: string
  enabled: boolean
  bookingWindowDays: number
  availableStartTime: string
  availableEndTime: string
  breakStartTime?: string | null
  breakEndTime?: string | null
  slotIntervalMinutes: number
  closedDays: string[]
  minimumNotice: string
  defaultDurationMinutes?: number
  storeTimeZone?: string | null
  employeeBookingEnabled?: boolean
  reminderMode?: ShowcaseBookingReminderMode
  updatedAt: number | null
}

export type CloudAppointmentRequest = {
  id: string
  depositStatusUnavailable?: boolean
  deposit?: import('@/contracts/showcase-ui/bookingPayments').BookingDepositSummary
  storeId: string
  clientId: string
  customerName: string
  customerContact: string
  serviceTitle: string
  preferredDate: string
  preferredTime: string
  bookingStartLocal?: string | null
  bookingEndLocal?: string | null
  bookingDurationMinutes?: number
  employeeId?: string | null
  employeeName?: string | null
  bookingTimeZone?: string | null
  updatedAt?: string | null
  note: string
  sourceDishId: string | null
  sourcePriceSnapshot: string | null
  sourceImageUrlSnapshot: string | null
  sourceCategorySnapshot: string | null
  sourceRecommendedSnapshot: boolean
  status: string
  cancelledBy: string | null
  cancelledAt: number | null
  createdAt: number | null
}

export type CloudAppointmentFilterRow = {
  preferredDate: string
  serviceTitle: string
  status: string
  cancelledBy: string | null
}

export type MerchantAuthSession = {
  accessToken: string
  refreshToken: string | null
  authUserId: string
  loginName: string
  expiresAt: number
  storeId?: string | null
}

export type MerchantStoreMembership = {
  storeId: string
  authUserId: string
  loginName: string | null
}

export type MerchantBinding = MerchantStoreMembership

export type CloudStoreServiceStatus = {
  storeId: string
  planType: string
  serviceStatus: string
  serviceEndAt: string | null
  deleteAt: string | null
  isWriteAllowed: boolean
}

export type CategoryWriteResult = {
  ok: boolean
  errorMessage: string | null
  errorCode: number
  errorBody: string | null
}

export type CategoryMutationResult = CategoryWriteResult & {
  category: CloudCategory | null
  reason: 'in_use' | 'duplicate' | 'stale' | 'uncertain' | 'failed' | null
}

export type PushDeviceUpsert = {
  storeId: string
  audience: PushDeviceAudience | string
  token: string
  conversationId?: string | null
  clientId?: string | null
  merchantId?: string | null
  platform?: string
  appVersion?: string | null
  appOrigin?: string | null
  appEnvironment?: string | null
  deviceInstallId?: string | null
}

export type PushDeviceUnregister = {
  storeId: string
  audience: PushDeviceAudience | string
  token?: string | null
  conversationId?: string | null
  clientId?: string | null
  merchantId?: string | null
  deviceInstallId?: string | null
}

export type ChatConversation = {
  id: string
  storeId: string
  clientId: string | null
  merchantAuthUserId: string | null
  customerName: string | null
  customerContact: string | null
  customerSeq: number | null
  createdAt: number | null
  updatedAt: number | null
}

export type ChatMessage = {
  id: string
  storeId: string
  conversationId: string
  senderRole: string
  senderId: string | null
  body: string
  imageUrls: string[]
  productDishId: string | null
  quotedMessageId: string | null
  createdAt: number | null
  readAt: number | null
  localStatus?: 'sending' | 'sent' | 'failed' | string | null
}

export type ChatThreadSummary = {
  conversationId: string
  storeId: string
  clientId: string | null
  title: string
  lastMessage: string
  lastMessageAt: number | null
  unreadCount: number
  pinned: boolean
  customerSeq: number | null
}

export type UploadBytesInput = {
  storeId: string
  clientId?: string | null
  pathPrefix: string
  fileName: string
  contentType: string
  bytes: Blob | ArrayBuffer | Uint8Array
}

export type AuthRequestKind =
  | 'anonymous'
  | 'merchant'

export const LOCAL_DEVELOPMENT_STORE_ID = 'store_showcase_trial_000001'

export function canUseDevelopmentDefaultStoreId(): boolean {
  return process.env.NODE_ENV !== 'production'
}

export function normalizeStoreId(storeId: string | null | undefined, fallback: string | null): string {
  const value = String(storeId || '').trim()
  if (value) return value

  const defaultValue = String(fallback || '').trim()
  if (defaultValue) return defaultValue

  if (canUseDevelopmentDefaultStoreId()) {
    return LOCAL_DEVELOPMENT_STORE_ID
  }

  throw new Error('storeId is required for cloud repository operation.')
}

export function createUuidLikeId(): string {
  const fallback = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, value => {
    const random = Math.floor(Math.random() * 16)
    const next = value === 'x' ? random : (random & 0x3) | 0x8
    return next.toString(16)
  })

  try {
    const randomUUID = globalThis.crypto?.randomUUID
    if (typeof randomUUID === 'function') {
      return randomUUID.call(globalThis.crypto)
    }
  } catch {
    return fallback
  }

  return fallback
}
export function pickCloudStorePwaPushIconUrl(profile: CloudStorePwaProfile | null): string {
  if (!profile) return ''

  return normalizePushNotificationImageUrl(profile.sourceIconUrl) ||
    normalizePushNotificationImageUrl(profile.notificationIconUrl) ||
    normalizePushNotificationImageUrl(profile.icon192Url) ||
    normalizePushNotificationImageUrl(profile.icon512Url)
}

export function pickCloudStorePwaAppName(profile: CloudStorePwaProfile | null): string {
  const appName = String(profile?.appName || '').trim()

  return appName || 'NDJC'
}

export function buildCategoryWriteErrorMessage(actionLabel: string, code: number, body: string | null): string {
  const text = String(body || '').trim()

  if (code === 0) {
    return `${actionLabel} failed. Merchant session missing or network error.`
  }

  if (code === 401) {
    return `${actionLabel} failed. Merchant session expired. Please sign in again.`
  }

  if (code === 403) {
    return `${actionLabel} failed. Permission denied for current store.`
  }

  if (
    text.toLowerCase().includes('row-level security') ||
    text.toLowerCase().includes('permission denied') ||
    text.toLowerCase().includes('violates row-level security policy')
  ) {
    return `${actionLabel} failed. Store permission check was rejected by cloud policy.`
  }

  if (text.toLowerCase().includes('jwt') && text.toLowerCase().includes('expired')) {
    return `${actionLabel} failed. Merchant session expired. Please sign in again.`
  }

  return `${actionLabel} failed. Cloud code=${code}.`
}

