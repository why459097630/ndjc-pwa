'use client'

import { ShowcaseCloudRenewal } from './admin/showcaseCloudRenewalScreen'
import { ShowcaseAdminPaymentSettings } from './booking/showcaseAdminPaymentSettingsScreen'


import {
  DetailScreen,
  LoginScreen,
  PlaceholderScreen,
  ShowcaseAdmin,
  ShowcaseAdminAnnouncementEdit,
  ShowcaseAdminAppointmentManager,
  ShowcaseAdminBookingSettings,
  ShowcaseAdminCategories,
  ShowcaseEmployeeManager,
  ShowcaseAdminItems,
  ShowcaseAnnouncementsScreen,
  ShowcaseAppointmentsScreen,
  ShowcaseChangePassword,
  ShowcaseChatMedia,
  ShowcaseChatSearchResults,
  ShowcaseChatThread,
  ShowcaseCustomerBookingsScreen,
  ShowcaseEditDish,
  ShowcaseFavoritesScreen,
  ShowcaseHome,
  ShowcaseMerchantChatList,
  ShowcaseStoreProfileEdit,
  ShowcaseStoreProfileView
} from './showcaseLayouts'
import {
  NdjcListLoadingStatus,
  NdjcUnifiedBackground,
  NdjcNotificationOptInFloatingButton,
  NdjcNotificationOptInPanel,
  NdjcOfflineStatusBanner,
  NdjcPwaUpdateBanner,
  NdjcStoreUnavailableOverlay,
  ShowcaseBottomBarHost
} from './showcaseCommonComponents'
import type { ShowcaseUiRenderer } from './ShowcaseUiRenderer'

export const CleanNeutralShowcaseUiRenderer: ShowcaseUiRenderer = {
  Startup: () => (
    <NdjcUnifiedBackground>
      <NdjcListLoadingStatus text="Loading store…" />
    </NdjcUnifiedBackground>
  ),

  OfflineStatusBanner: ({ message }) => (
    <NdjcOfflineStatusBanner message={message} />
  ),

  StoreUnavailableOverlay: ({ state, children }) => (
    <NdjcStoreUnavailableOverlay state={state}>
      {children}
    </NdjcStoreUnavailableOverlay>
  ),

  PwaUpdateBanner: ({ refreshing, onRefresh, onDismiss }) => (
    <NdjcPwaUpdateBanner
      refreshing={refreshing}
      onRefresh={onRefresh}
      onDismiss={onDismiss}
    />
  ),

  NotificationOptInPanel: ({
    audience,
    open,
    busy,
    registered,
    permissionState,
    registrationState,
    messageCode,
    debugMessage,
    installState,
    installBusy,
    notificationsEnabled,
    activityNotificationsEnabled,
    cleanupPending,
    settingsError,
    onSetNotifications,
    onSetActivityNotifications,
    onRetry,
    onInstall,
    onClose
  }) => (
    <NdjcNotificationOptInPanel
      audience={audience}
      open={open}
      busy={busy}
      registered={registered}
      permissionState={permissionState}
      registrationState={registrationState}
      messageCode={messageCode}
      debugMessage={debugMessage}
      installState={installState}
      installBusy={installBusy}
      notificationsEnabled={notificationsEnabled}
      activityNotificationsEnabled={activityNotificationsEnabled}
      cleanupPending={cleanupPending}
      settingsError={settingsError}
      onSetNotifications={onSetNotifications}
      onSetActivityNotifications={onSetActivityNotifications}
      onRetry={onRetry}
      onInstall={onInstall}
      onClose={onClose}
    />
  ),

  NotificationOptInFloatingButton: ({ open, permissionState, registrationState, onToggle }) => (
    <NdjcNotificationOptInFloatingButton
      open={open}
      permissionState={permissionState}
      registrationState={registrationState}
      onToggle={onToggle}
    />
  ),

  Home: ({ state, actions }) => (
    <ShowcaseHome state={state} actions={actions} />
  ),

  BottomBarHost: ({
    children,
    actions,
    activeTab = null,
    showAppointments = false,
    showChatDot = false,
    showBookingsDot = false,
    showAnnouncementsDot = false
  }) => (
    <ShowcaseBottomBarHost
      actions={actions}
      activeTab={activeTab}
      showAppointments={showAppointments}
      showChatDot={showChatDot}
      showBookingsDot={showBookingsDot}
      showAnnouncementsDot={showAnnouncementsDot}
    >
      {children}
    </ShowcaseBottomBarHost>
  ),

  Login: ({ state, actions }) => (
    <LoginScreen state={state} actions={actions} />
  ),

  AdminCloudRenewal: ({ state, actions }) => <ShowcaseCloudRenewal state={state} actions={actions} />,
  Admin: ({ state, actions }) => (
    <ShowcaseAdmin state={state} actions={actions} />
  ),

  AdminItems: ({ state, actions }) => (
    <ShowcaseAdminItems state={state} actions={actions} />
  ),

  AdminCategories: ({ state, actions }) => (
    <ShowcaseAdminCategories state={state} actions={actions} />
  ),

  Detail: ({ state, actions }) => (
    <DetailScreen state={state} actions={actions} />
  ),

  EditDish: ({ state, actions }) => (
    <ShowcaseEditDish state={state} actions={actions} />
  ),

  StoreProfileView: ({ state, actions }) => (
    <ShowcaseStoreProfileView state={state} actions={actions} />
  ),

  StoreProfileEdit: ({ state, actions }) => (
    <ShowcaseStoreProfileEdit state={state} actions={actions} />
  ),

  ChangePassword: ({ state, actions }) => (
    <ShowcaseChangePassword state={state} actions={actions} />
  ),

  ChatThread: ({ state, actions }) => (
    <ShowcaseChatThread state={state} actions={actions} />
  ),

  ChatMedia: ({ state, actions }) => (
    <ShowcaseChatMedia state={state} actions={actions} />
  ),

  Favorites: ({ state, actions }) => (
    <ShowcaseFavoritesScreen state={state} actions={actions} />
  ),

  Appointments: ({ state, actions }) => (
    <ShowcaseAppointmentsScreen state={state} actions={actions} />
  ),

  CustomerBookings: ({ state, actions }) => (
    <ShowcaseCustomerBookingsScreen state={state} actions={actions} />
  ),

  Announcements: ({ state, actions }) => (
    <ShowcaseAnnouncementsScreen state={state} actions={actions} />
  ),

  AdminEmployeeManager: ({ actions }) => (
    <ShowcaseEmployeeManager actions={actions} />
  ),

  AdminPaymentSettings: ({ actions }) => <ShowcaseAdminPaymentSettings actions={actions} />,

  AdminBookingSettings: ({ state, actions }) => (
    <ShowcaseAdminBookingSettings state={state} actions={actions} />
  ),

  AdminAppointmentManager: ({ state, actions }) => (
    <ShowcaseAdminAppointmentManager state={state} actions={actions} />
  ),

  AdminAnnouncementEdit: ({ state, actions }) => (
    <ShowcaseAdminAnnouncementEdit state={state} actions={actions} />
  ),

  MerchantChatList: ({ threads, searchQuery, initialLoading, refreshing, pagination, actions }) => (
    <ShowcaseMerchantChatList
      threads={threads}
      searchQuery={searchQuery}
      initialLoading={initialLoading}
      refreshing={refreshing}
      pagination={pagination}
      actions={actions}
    />
  ),

  ChatSearchResults: ({ state, actions }) => (
    <ShowcaseChatSearchResults state={state} actions={actions} />
  ),

  Placeholder: ({ title, actions }) => (
    <PlaceholderScreen title={title} actions={actions} />
  )
}