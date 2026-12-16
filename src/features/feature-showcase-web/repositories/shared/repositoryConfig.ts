import {
  SHOWCASE_BUCKETS,
  SHOWCASE_EDGE_FUNCTIONS,
  SHOWCASE_TABLES,
  resolveShowcaseSupabaseAnonKey,
  resolveShowcaseSupabaseUrl
} from '../../showcaseCloudConfig'

export type RepositoryConfigInput = {
  supabaseUrl?: string | null
  supabaseAnonKey?: string | null
  edgeFunctionBaseUrl?: string | null
  defaultStoreId?: string | null
  tables?: Partial<RepositoryTableNames>
  buckets?: Partial<RepositoryBucketNames>
  edgeFunctions?: Partial<RepositoryEdgeFunctionNames>
}

export type RepositoryTableNames = {
  dishes: string
  dishImages: string
  categories: string
  storeProfiles: string
  storePwaProfiles: string
  pushDevices: string
  announcements: string
  appointmentSettings: string
  appointmentRequests: string
  stores: string
  chatConversations: string
  chatMessages: string
  chatThreadSummariesView: string
  merchantStoreMemberships: string
}

export type RepositoryBucketNames = {
  dishImages: string
  storeImages: string
  announcementImages: string
  chatImages: string
}

export type RepositoryEdgeFunctionNames = {
  sendPush: string
}

export const DEFAULT_TABLES: RepositoryTableNames = {
  dishes: SHOWCASE_TABLES.dishes,
  dishImages: SHOWCASE_TABLES.dishImages,
  categories: SHOWCASE_TABLES.categories,
  storeProfiles: SHOWCASE_TABLES.storeProfiles,
  storePwaProfiles: SHOWCASE_TABLES.storePwaProfiles,
  pushDevices: SHOWCASE_TABLES.pushDevices,
  announcements: SHOWCASE_TABLES.announcements,
  appointmentSettings: SHOWCASE_TABLES.appointmentSettings,
  appointmentRequests: SHOWCASE_TABLES.appointmentRequests,
  stores: SHOWCASE_TABLES.stores,
  chatConversations: SHOWCASE_TABLES.chatConversations,
  chatMessages: SHOWCASE_TABLES.chatMessages,
  chatThreadSummariesView: SHOWCASE_TABLES.chatThreadSummariesView,
  merchantStoreMemberships: SHOWCASE_TABLES.merchantStoreMemberships
}

export const DEFAULT_BUCKETS: RepositoryBucketNames = {
  dishImages: SHOWCASE_BUCKETS.dishImages,
  storeImages: SHOWCASE_BUCKETS.storeImages,
  announcementImages: SHOWCASE_BUCKETS.announcementImages,
  chatImages: SHOWCASE_BUCKETS.chatImages
}

export const DEFAULT_EDGE_FUNCTIONS: RepositoryEdgeFunctionNames = {
  sendPush: SHOWCASE_EDGE_FUNCTIONS.sendPush
}

export function readEnv(name: string): string {
  const source = typeof process !== 'undefined' ? process.env : undefined
  return source?.[name] || ''
}

export function resolveSupabaseUrl(explicit?: string | null): string {
  return resolveShowcaseSupabaseUrl(explicit)
}

export function resolveSupabaseAnonKey(explicit?: string | null): string {
  return resolveShowcaseSupabaseAnonKey(explicit)
}