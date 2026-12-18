'use client'

import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState
} from '@/contracts/showcase-ui'
import {
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_GLOBAL_UI_TOKENS,
  NdjcUnifiedBackground,
  NdjcAdminEntryButton,
  NdjcAdminPullRefreshContainer,
  APK_ADMIN_UI,
  AdminSpacer,
  AdminTitleText,
  AdminSyncNoticeText,
  AdminCloudTitleText,
  AdminSectionLabel,
  AdminBodySmallText,
  NdjcAdminCloudMark,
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

{state.cloudStatus ? (
  <>
    <AdminSpacer height={10} />

    <section
      role="button"
      tabIndex={0}
      aria-label="Cloud status and renewal"
      onClick={actions.onOpenCloudRenewal}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          actions.onOpenCloudRenewal()
        }
      }}
      className="ndjc-apk-admin-section ndjc-apk-admin-cloud-section"
      style={{
        width: '100%',
        cursor: 'pointer',
        position: 'relative',
        overflow: 'hidden',
        borderRadius: NDJC_GLOBAL_UI_TOKENS.components.card.radius,
        padding: `${NDJC_GLOBAL_UI_TOKENS.components.card.paddingTop}px ${NDJC_GLOBAL_UI_TOKENS.components.card.paddingX}px ${NDJC_GLOBAL_UI_TOKENS.components.card.paddingBottom}px`,
        boxSizing: 'border-box',
        background: NDJC_GLOBAL_UI_TOKENS.colors.cardBackground,
        boxShadow: NDJC_GLOBAL_UI_TOKENS.shadow.card,
        display: 'flex',
        flexDirection: 'column',
        gap: NDJC_GLOBAL_UI_TOKENS.spacing.lg
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', right: 14, top: '50%', opacity: 0.55 }}>›</span>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: NDJC_GLOBAL_UI_TOKENS.spacing.xl,
          top: NDJC_GLOBAL_UI_TOKENS.spacing.lg,
          color: `rgba(${NDJC_GLOBAL_UI_TOKENS.colors.brandStrongRgb}, 0.075)`,
          pointerEvents: 'none'
        }}
      >
        <NdjcAdminCloudMark />
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 12
        }}
      >
        <AdminCloudTitleText>
          Cloud status
        </AdminCloudTitleText>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap'
          }}
        >
          {state.cloudStatus.daysRemainingLabel ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 24,
                padding: '0 10px',
                borderRadius: 999,
                background: `rgba(${APK_SHOWCASE_COLOR_TOKENS.primaryRgb}, 0.08)`,
                color: APK_SHOWCASE_COLOR_TOKENS.primary,
                fontSize: 12,
                lineHeight: 1,
                fontWeight: 650
              }}
            >
              {state.cloudStatus.daysRemainingLabel}
            </span>
          ) : null}

          <AdminBodySmallText color={APK_ADMIN_UI.cloudStatusColor}>
            {state.cloudStatus.statusLabel}
          </AdminBodySmallText>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4
          }}
        >
          <span
            style={{
              color: '#667085',
              fontSize: 12,
              lineHeight: 1.25,
              fontWeight: 500
            }}
          >
            {state.cloudStatus.planLabel} plan
          </span>

          <span
            style={{
              color: APK_ADMIN_UI.cloudPlanColor,
              fontSize: 13,
              lineHeight: 1.35,
              fontWeight: 500,
              overflowWrap: 'anywhere'
            }}
          >
            {state.cloudStatus.storeId}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '58px minmax(0, 1fr)',
            rowGap: 6,
            columnGap: 10,
            alignItems: 'baseline'
          }}
        >
          {state.cloudStatus.serviceEndAtLabel ? (
            <>
              <span
                style={{
                  color: '#98A2B3',
                  fontSize: 12,
                  lineHeight: 1.25,
                  fontWeight: 500
                }}
              >
                Expires
              </span>

              <span
                style={{
                  color: APK_ADMIN_UI.cloudDateColor,
                  fontSize: 12,
                  lineHeight: 1.25,
                  fontWeight: 500
                }}
              >
                {state.cloudStatus.serviceEndAtLabel}
              </span>
            </>
          ) : null}

          {state.cloudStatus.deleteAtLabel ? (
            <>
              <span
                style={{
                  color: '#98A2B3',
                  fontSize: 12,
                  lineHeight: 1.25,
                  fontWeight: 500
                }}
              >
                Deletes
              </span>

              <span
                style={{
                  color: APK_ADMIN_UI.cloudDateColor,
                  fontSize: 12,
                  lineHeight: 1.25,
                  fontWeight: 500
                }}
              >
                {state.cloudStatus.deleteAtLabel}
              </span>
            </>
          ) : null}
        </div>
      </div>
    </section>

    <AdminSpacer height={APK_ADMIN_UI.spacer6} />
  </>
) : null}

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

                <NdjcAdminEntryButton
                  iconName="messages"
                  description={
                    state.unreadMessageCount > 0
                      ? `${state.unreadMessageCount} unread conversations`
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

                <NdjcAdminEntryButton
                  iconName="employees"
                  description="Manage employees and schedules"
                  onClick={actions.onOpenEmployeeManager}
                >
                  Employees
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="settings"
                  description="Configure booking rules and reminders"
                  onClick={actions.onOpenBookingSettings}
                >
                  Booking settings
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton iconName="settings" description="Connect Stripe and manage payouts"
                  onClick={actions.onOpenPaymentSettings}>
                  Payment settings
                </NdjcAdminEntryButton>

                <NdjcAdminEntryButton
                  iconName="appointments"
                  description={
                    state.pendingAppointmentCount > 0
                      ? `${state.pendingAppointmentCount} pending bookings`
                      : 'Manage customer bookings'
                  }
                  onClick={actions.onOpenAppointmentManager}
                >
                  Appointments
                </NdjcAdminEntryButton>
              </section>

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