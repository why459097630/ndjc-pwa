import type { ShowcaseCloudRepository } from './showcaseCloudRepositoryCore'

export type {
  AuthRequestKind,
  CategoryWriteResult,
  CategoryMutationResult,
  ChatConversation,
  ChatMessage,
  ChatThreadSummary,
  CloudAnnouncement,
  CloudAppointmentFilterRow,
  CloudAppointmentRequest,
  CloudAppointmentSettings,
  CloudCategory,
  CloudDish,
  CloudDishFilterRow,
  CloudStoreProfile,
  CloudStorePwaProfile,
  CloudStoreServiceStatus,
  MerchantAuthSession,
  MerchantBinding,
  MerchantStoreMembership,
  PushDeviceAudience,
  PushDeviceUnregister,
  PushDeviceUpsert,
  PushRequestActor,
  RepositoryBucketNames,
  RepositoryConfigInput,
  RepositoryEdgeFunctionNames,
  RepositoryTableNames,
  ShowcaseRepositoryHttpResult,
  ShowcaseRepositoryJson,
  ShowcaseRepositoryRequestOptions,
  UploadBytesInput
} from './showcaseRepositoryCommon'

export type ShowcaseCatalogRepository = Pick<
  ShowcaseCloudRepository,
  | 'fetchCategoryMap'
  | 'fetchDishImagesByDishIds'
  | 'enrichDishesWithImages'
  | 'fetchDishesPaged'
  | 'fetchDishesByIds'
  | 'searchDishes'
  | 'fetchDishesFilteredPage'
  | 'fetchDishFilterRows'
  | 'mutateCategory'
  | 'getCategoryIdByName'
  | 'hasAnyDishReferencingCategoryId'
  | 'replaceDishImages'
  | 'deleteDishImageByUrl'
  | 'upsertDishFromDemo'
  | 'upsertDishSchemeA'
  | 'deleteDishById'
  | 'deleteCategoryByName'
  | 'setCategorySortOrder'
  | 'reorderCategories'
  | 'incrementDishClickCount'
>

export type ShowcaseBookingRepository = Pick<
  ShowcaseCloudRepository,
  | 'fetchAppointmentSettings'
  | 'upsertAppointmentSettings'
  | 'submitAppointmentRequest'
  | 'fetchAppointmentRequests'
  | 'fetchAppointmentFilterRows'
  | 'fetchAppointmentCalendarDates'
  | 'fetchAppointmentRequestsForMerchant'
  | 'fetchAppointmentRequestsForClient'
>

export type ShowcaseChatRepository = Pick<
  ShowcaseCloudRepository,
  | 'upsertChatConversation'
  | 'findChatConversation'
  | 'findOrCreateChatConversation'
  | 'fetchChatMessages'
  | 'insertChatMessage'
  | 'touchChatConversation'
  | 'markChatMessagesRead'
  | 'markUserMessagesRead'
  | 'fetchChatThreadSummaries'
  | 'updateChatThreadPinned'
  | 'deleteChatThread'
  | 'dispatchChatPush'
>

export type ShowcaseContentRepository = Pick<
  ShowcaseCloudRepository,
  | 'fetchStoreProfile'
  | 'fetchStorePwaProfile'
  | 'upsertStoreProfile'
  | 'deleteStoreProfileImageByUrl'
  | 'fetchAnnouncements'
  | 'upsertAnnouncement'
  | 'publishAnnouncement'
  | 'deleteAnnouncement'
  | 'deleteAnnouncements'
  | 'incrementAnnouncementViewCount'
>

export type ShowcaseSystemRepository = Pick<
  ShowcaseCloudRepository,
  | 'upsertPushDevice'
  | 'unregisterPushDevice'
  | 'dispatchAnnouncementPush'
  | 'signInMerchant'
  | 'signOutMerchant'
  | 'fetchMerchantStoreMemberships'
  | 'fetchMerchantBindingForCurrentStore'
  | 'fetchMerchantBindingForStoreAndAuthUser'
  | 'updateMerchantPassword'
  | 'verifyMerchantCurrentPassword'
  | 'updateMerchantLoginName'
  | 'fetchStoreServiceStatus'
  | 'isStoreWriteAllowed'
  | 'updateStoreServiceStatus'
>

export type ShowcaseStorageRepository = Pick<
  ShowcaseCloudRepository,
  | 'uploadDishImageBytes'
  | 'uploadStoreImageBytes'
  | 'uploadAnnouncementImageBytes'
  | 'uploadChatImageBytes'
>
