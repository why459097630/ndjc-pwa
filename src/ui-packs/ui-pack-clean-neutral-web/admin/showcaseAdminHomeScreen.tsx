'use client'

import { CloudServiceStatusCard, CloudStatusRefreshNotice } from './cloudServiceStatusCard'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState
} from '@/contracts/showcase-ui'
import {
  NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground,
  NdjcAdminEntryButton,
  NdjcAdminPullRefreshContainer,
  APK_ADMIN_UI,
  AdminSpacer,
  AdminTitleText,
  AdminSyncNoticeText,
  AdminSectionLabel,
  AdminStatusMessageText
} from '../showcaseCommonComponents'

export function ShowcaseAdmin({
  state,
  actions
}: {
  state: ShowcaseAdminUiState
  actions: ShowcaseAdminActions
}) {
  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-admin-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <NdjcAdminPullRefreshContainer
        isRefreshing={state.syncOverviewState === 'Syncing'}
        onRefresh={actions.onRefresh}
      >
        <section
          className="ndjc-apk-admin-scroll-column"
          style={{
            width: '100%',
            height: '100%',
            minHeight: 0,
            overflowY: 'auto',
            padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px`,
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <section
            className="ndjc-apk-admin-root-panel"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              alignSelf: 'center',
              boxSizing: 'border-box'
            }}
          >
            <section
              className="ndjc-apk-admin-card-column"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: APK_ADMIN_UI.cardGap
              }}
            >
              <section
                className="ndjc-admin-title-sync-block"
                style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  flexShrink: 0
                }}
              >
                <AdminTitleText>
                  Admin
                </AdminTitleText>

                {state.syncOverviewState !== 'Syncing' && state.syncNoticeLabel ? (
                  <AdminSyncNoticeText>
                    {state.syncNoticeLabel}
                  </AdminSyncNoticeText>
                ) : (
                  <div style={{ height: 0, flexShrink: 0 }} aria-hidden="true" />
                )}
              </section>

              <AdminSpacer height={10} />
              <CloudServiceStatusCard state={state.cloudStatus} onOpen={actions.onOpenCloudRenewal} />
              {state.cloudStatusRefreshFailed && <CloudStatusRefreshNotice onRetry={actions.onRetryCloudStatus} />}
              <AdminSpacer height={APK_ADMIN_UI.spacer6} />


              <AdminSpacer height={18} />

              <section
                className="ndjc-apk-admin-action-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Quick action
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="add"
                  description="Create a new product or service"
                  onClick={actions.onAddNewDish}
                >
                  Add Item
                </NdjcAdminEntryButton>
              </section>

              <AdminSpacer height={22} />

              <section
                className="ndjc-apk-admin-catalog-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Catalog
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="items"
                  description="Manage products, prices and visibility"
                  onClick={actions.onOpenItemsManager}
                >
                  Items
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="categories"
                  description="Organize your catalog"
                  onClick={actions.onOpenCategoriesManager}
                >
                  Categories
                </NdjcAdminEntryButton>
              </section>

              <AdminSpacer height={22} />

              <section
                className="ndjc-apk-admin-bookings-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Bookings
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="appointments"
                  description={
                    state.pendingAppointmentCount > 0
                      ? `${state.pendingAppointmentCount} pending ${state.pendingAppointmentCount === 1 ? 'booking' : 'bookings'}`
                      : 'Manage customer bookings'
                  }
                  onClick={actions.onOpenAppointmentManager}
                >
                  Appointments
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="settings"
                  description="Configure booking rules and reminders"
                  onClick={actions.onOpenBookingSettings}
                >
                  Booking settings
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="employees"
                  description="Manage employees and schedules"
                  onClick={actions.onOpenEmployeeManager}
                >
                  Employees
                </NdjcAdminEntryButton>
              </section>

              <AdminSpacer height={22} />

              <section
                className="ndjc-apk-admin-communication-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Communication
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="messages"
                  description={
                    state.unreadMessageCount > 0
                      ? `${state.unreadMessageCount} unread ${state.unreadMessageCount === 1 ? 'conversation' : 'conversations'}`
                      : 'Customer conversations'
                  }
                  onClick={actions.onOpenMerchantChatList}
                >
                  Messages
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="announcements"
                  description="Post updates and promotions"
                  onClick={actions.onOpenAnnouncementPublisher}
                >
                  Announcements
                </NdjcAdminEntryButton>
              </section>

              <AdminSpacer height={22} />

              <section
                className="ndjc-apk-admin-store-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Store
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="store"
                  description="Profile, opening hours and contact"
                  onClick={actions.onOpenStoreProfile}
                >
                  Store settings
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton iconName="payments" description="Connect Stripe and manage payouts"
                  onClick={actions.onOpenPaymentSettings}>
                  Payment settings
                </NdjcAdminEntryButton>
              </section>

              <AdminSpacer height={22} />

              <AdminSpacer height={22} />

              <section
                className="ndjc-apk-admin-account-group"
                style={{
                  width: '100%',
                  marginLeft: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <AdminSectionLabel>
                  Account
                </AdminSectionLabel>

                <NdjcAdminEntryButton
                  iconName="password"
                  description="Update merchant password"
                  onClick={actions.onOpenChangePassword}
                >
                  Password
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="signOut"
                  description="Leave merchant mode"
                  onClick={actions.onLogout}
                >
                  Sign out
                </NdjcAdminEntryButton>
              </section>
            </section>
          </section>

          {state.statusMessage ? (
            <>
              <AdminSpacer height={APK_ADMIN_UI.statusSpacer} />

              <AdminStatusMessageText>
                {state.statusMessage}
              </AdminStatusMessageText>
            </>
          ) : null}
        </section>
      </NdjcAdminPullRefreshContainer>
    </NdjcUnifiedBackground>
  )
}
