import type {
  ShowcaseScreenName,
  ShowcaseStoreUnavailableUiState
} from '@/contracts/showcase-ui/common'
import type {
  ShowcaseDetailActions,
  ShowcaseDetailUiState,
  ShowcaseEditDishActions,
  ShowcaseEditDishUiState,
  ShowcaseFavoritesActions,
  ShowcaseFavoritesUiState,
  ShowcaseHomeActions,
  ShowcaseHomeUiState
} from '@/contracts/showcase-ui/catalog'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAppointmentsActions,
  ShowcaseAppointmentsUiState,
  ShowcaseCustomerBookingsActions,
  ShowcaseCustomerBookingsUiState
} from '@/contracts/showcase-ui/booking'
import type {
  ShowcaseChatActions,
  ShowcaseChatMediaActions,
  ShowcaseChatUiState,
  ShowcaseMerchantChatListActions
} from '@/contracts/showcase-ui/chat'
import type {
  ShowcaseAnnouncementEditActions,
  ShowcaseAnnouncementEditUiState,
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState
} from '@/contracts/showcase-ui/announcement'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState,
  ShowcaseChangePasswordActions,
  ShowcaseChangePasswordUiState,
  ShowcaseLoginActions,
  ShowcaseLoginUiState,
  ShowcaseStoreProfileActions,
  ShowcaseStoreProfileUiState
} from '@/contracts/showcase-ui/admin'
import type { ShowcaseEmployeeManagerActions } from '@/contracts/showcase-ui/employees'
import type {
  ShowcaseOfflineStatusUi
} from '@/contracts/showcase-ui/pwa'
export * from './ui-wiring/showcaseCommonWiring'
export * from './ui-wiring/showcaseCatalogWiring'
export * from './ui-wiring/showcaseAdminWiring'
export * from './ui-wiring/showcaseChatWiring'
export * from './ui-wiring/showcaseBookingWiring'
export * from './ui-wiring/showcaseAnnouncementWiring'
export * from './ui-wiring/showcaseActionsWiring'

import { createDefaultShowcaseUiState } from './ui-wiring/showcaseUiState'
import {
  buildScreenWiringState,
  type ShowcaseUiWiring,
  type ShowcaseUiWiringActions,
  type ShowcaseUiWiringInput
} from './ui-wiring/showcaseCommonWiring'
import {
  buildDetailWiringState,
  buildFavoritesWiringState,
  buildHomeWiringState,
  buildStoreProfileWiringState
} from './ui-wiring/showcaseCatalogWiring'
import {
  buildAdminWiringState,
  buildEditDishWiringState
} from './ui-wiring/showcaseAdminWiring'
import {
  buildChatMediaWiringState,
  buildChatWiringState,
  buildMerchantChatListWiringState
} from './ui-wiring/showcaseChatWiring'
import {
  buildAdminAppointmentsWiringState,
  buildAppointmentsWiringState,
  buildCustomerBookingsWiringState
} from './ui-wiring/showcaseBookingWiring'
import {
  buildAnnouncementEditWiringState,
  buildAnnouncementsWiringState
} from './ui-wiring/showcaseAnnouncementWiring'
import {
  createNoopAdminActions,
  createNoopAdminAppointmentsActions,
  createNoopAnnouncementEditActions,
  createNoopAnnouncementsActions,
  createNoopAppointmentsActions,
  createNoopBottomNavigationActions,
  createNoopChatActions,
  createNoopChatMediaActions,
  createNoopCustomerBookingsActions,
  createNoopDetailActions,
  createNoopEditDishActions,
  createNoopFavoritesActions,
  createNoopHomeActions,
  createNoopLoginActions,
  createNoopMerchantChatListActions,
  createNoopStoreProfileActions
} from './ui-wiring/showcaseActionsWiring'

export function createDefaultShowcaseUiWiringActions(
  overrides: Partial<ShowcaseUiWiringActions> = {}
): ShowcaseUiWiringActions {
  return {
    bottomNavigation: createNoopBottomNavigationActions(overrides.bottomNavigation),
    home: createNoopHomeActions(overrides.home),
    login: createNoopLoginActions(overrides.login),
    admin: createNoopAdminActions(overrides.admin),
    detail: createNoopDetailActions(overrides.detail),
    editDish: createNoopEditDishActions(overrides.editDish),
    storeProfile: createNoopStoreProfileActions(overrides.storeProfile),
    favorites: createNoopFavoritesActions(overrides.favorites),
    merchantChatList: createNoopMerchantChatListActions(overrides.merchantChatList),
    chat: createNoopChatActions(overrides.chat),
    chatMedia: createNoopChatMediaActions(overrides.chatMedia),
    appointments: createNoopAppointmentsActions(overrides.appointments),
    adminAppointments: createNoopAdminAppointmentsActions(overrides.adminAppointments),
    customerBookings: createNoopCustomerBookingsActions(overrides.customerBookings),
    announcements: createNoopAnnouncementsActions(overrides.announcements),
    announcementEdit: createNoopAnnouncementEditActions(overrides.announcementEdit)
  }
}

export function createShowcaseUiWiring(input: ShowcaseUiWiringInput = {}): ShowcaseUiWiring {
  const uiState = input.uiState || createDefaultShowcaseUiState()
  const screen = buildScreenWiringState(uiState)
  const home = buildHomeWiringState(uiState)
  const admin = buildAdminWiringState(uiState)
  const detail = buildDetailWiringState(uiState)
  const editDish = buildEditDishWiringState(uiState)
  const favorites = buildFavoritesWiringState(uiState)
  const storeProfile = buildStoreProfileWiringState(uiState)
  const merchantChatList = buildMerchantChatListWiringState(uiState)
  const chat = buildChatWiringState(uiState)
  const chatMedia = buildChatMediaWiringState(uiState)
  const appointments = buildAppointmentsWiringState(uiState)
  const adminAppointments = buildAdminAppointmentsWiringState(uiState)
  const customerBookings = buildCustomerBookingsWiringState(uiState)
  const announcements = buildAnnouncementsWiringState(uiState)
  const announcementEdit = buildAnnouncementEditWiringState(uiState)

  return {
    uiState,
    screen,
    bottomNavigation: screen.bottomNavigation,
    syncCloud: screen.syncCloud,
    home,
    admin,
    detail,
    editDish,
    favorites,
    storeProfile,
    merchantChatList,
    chat,
    chatMedia,
    appointments,
    adminAppointments,
    customerBookings,
    announcements,
    announcementEdit,
    actions: createDefaultShowcaseUiWiringActions(input.actions || {})
  }
}

export type ShowcaseUiModel = {
  screen: ShowcaseScreenName
  showcaseWiring: ShowcaseUiWiring
  offlineStatus: ShowcaseOfflineStatusUi
  storeUnavailableState: ShowcaseStoreUnavailableUiState
  handleShowcaseBack: () => boolean

  homeState: ShowcaseHomeUiState
  homeActions: ShowcaseHomeActions

  loginState: ShowcaseLoginUiState
  loginActions: ShowcaseLoginActions

  cloudRenewal: {
    state: import('@/contracts/showcase-ui/cloudRenewal').CloudRenewalUiState
    actions: import('@/contracts/showcase-ui/cloudRenewal').CloudRenewalActions
  }
  adminState: ShowcaseAdminUiState
  adminActions: ShowcaseAdminActions

  editDishState: ShowcaseEditDishUiState
  editDishActions: ShowcaseEditDishActions

  detailState: ShowcaseDetailUiState
  detailActions: ShowcaseDetailActions

  storeProfileState: ShowcaseStoreProfileUiState
  storeProfileActions: ShowcaseStoreProfileActions

  changePasswordState: ShowcaseChangePasswordUiState
  changePasswordActions: ShowcaseChangePasswordActions

  favoritesState: ShowcaseFavoritesUiState
  favoritesActions: ShowcaseFavoritesActions

  appointmentsState: ShowcaseAppointmentsUiState
  appointmentsActions: ShowcaseAppointmentsActions

  customerBookingsState: ShowcaseCustomerBookingsUiState
  customerBookingsActions: ShowcaseCustomerBookingsActions

  adminAppointmentsState: ShowcaseAdminAppointmentsUiState
  paymentSettingsActions: import('@/contracts/showcase-ui/bookingPayments').PaymentSettingsActions
  employeeManagerActions: ShowcaseEmployeeManagerActions
  adminAppointmentsActions: ShowcaseAdminAppointmentsActions

  announcementsState: ShowcaseAnnouncementsUiState
  announcementsActions: ShowcaseAnnouncementsActions

  announcementEditState: ShowcaseAnnouncementEditUiState
  announcementEditActions: ShowcaseAnnouncementEditActions

  chatState: ShowcaseChatUiState
  chatActions: ShowcaseChatActions

  chatMediaActions: ShowcaseChatMediaActions

  merchantChatListActions: ShowcaseMerchantChatListActions
}
