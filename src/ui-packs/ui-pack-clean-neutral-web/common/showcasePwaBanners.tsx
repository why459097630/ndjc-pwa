'use client'

import { NdjcSecondaryButton } from './showcaseControls'
import { NDJC_UI_COLORS } from './showcaseColorConfig'
import { NDJC_TEXT, NDJC_TEXT_STYLES } from './showcaseTextConfig'
import type {
  ShowcaseNotificationMessageCode,
  ShowcaseNotificationPermissionState,
  ShowcaseNotificationRegistrationState,
  ShowcasePwaInstallState
} from '@/contracts/showcase-ui/pwa'
import { NdjcControlPillButton, NdjcToggleRow } from './showcaseControls'
import { APK_SHELL_UI, NdjcCardBackButton, NdjcWhiteCard } from './showcaseLayout'

export function notificationOptInMessageText(messageCode: ShowcaseNotificationMessageCode): string | null {
  if (messageCode === 'notifications-ios-install-required') {
    return 'Add this hub to your Home Screen, then open it from its icon to enable notifications.'
  }

  if (messageCode === 'notifications-allowed-auto') {
    return 'Notifications are allowed. This device will stay registered automatically.'
  }

  if (messageCode === 'notifications-blocked-site-settings') {
    return 'Notifications are blocked for this site. Enable them from your browser site settings.'
  }

  if (messageCode === 'notifications-unsupported-browser') {
    return 'Notifications are not supported in this browser.'
  }

  if (messageCode === 'offline-reconnect') {
    return 'You are offline. Please reconnect and try again.'
  }

  if (messageCode === 'notifications-blocked-enable-site-settings') {
    return 'Notifications are blocked. Enable them from your browser site settings.'
  }

  if (messageCode === 'notifications-not-enabled-try-later') {
    return 'Notifications were not enabled. You can try again later.'
  }

  if (messageCode === 'push-registration-failed-after-allowed') {
    return 'Notifications were allowed, but push registration failed.'
  }

  if (messageCode === 'device-registration-failed') {
    return 'Device registration failed. Try again later.'
  }

  if (messageCode === 'notifications-partial') {
    return 'Some notifications could not be registered. Please retry.'
  }

  if (messageCode === 'notifications-enabled-device') {
    return null
  }

  if (messageCode === 'notifications-active') {
    return null
  }

  if (messageCode === 'push-registration-failed-check-connection') {
    return 'Push registration failed. Check your connection and try again.'
  }

  return null
}

export function NdjcPwaUpdateBanner({
  refreshing,
  onRefresh,
  onDismiss
}: {
  refreshing: boolean
  onRefresh: () => void
  onDismiss: () => void
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: 14,
        right: 14,
        top: 'calc(8px + env(safe-area-inset-top))',
        zIndex: 1000002,
        minWidth: 0,
        maxWidth: 'calc(100% - 28px)',
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        overflow: 'hidden',
        boxSizing: 'border-box'
      }}
    >
      <style>
        {`
          .ndjc-pwa-update-banner {
            border: 1px solid rgba(17, 24, 39, 0.07) !important;
            background: rgba(255, 255, 255, 0.98) !important;
          }

          .ndjc-pwa-update-banner::before,
          .ndjc-pwa-update-banner::after {
            display: none !important;
            content: none !important;
          }

          .ndjc-pwa-update-secondary-button {
            width: 72px !important;
            min-width: 72px !important;
            max-width: 72px !important;
            min-height: 32px !important;
            height: 32px !important;
            padding: 0 10px !important;
            border-radius: 999px !important;
            background: #f3f4f6 !important;
            color: #374151 !important;
            border: 1px solid rgba(17, 24, 39, 0.08) !important;
            box-shadow: none !important;
            font-size: 12px !important;
            line-height: 1 !important;
            font-weight: 850 !important;
            white-space: nowrap !important;
            overflow: visible !important;
            text-overflow: clip !important;
          }

          .ndjc-pwa-update-primary-button {
            width: 72px !important;
            min-width: 72px !important;
            max-width: 72px !important;
            min-height: 32px !important;
            height: 32px !important;
            padding: 0 10px !important;
            border-radius: 999px !important;
            font-size: 12px !important;
            line-height: 1 !important;
            font-weight: 900 !important;
            white-space: nowrap !important;
            overflow: visible !important;
            text-overflow: clip !important;
          }

          .ndjc-pwa-update-secondary-button:active,
          .ndjc-pwa-update-primary-button:active {
            transform: scale(0.98);
          }
        `}
      </style>

      <NdjcWhiteCard
        className="ndjc-pwa-update-banner"
        style={{
          width: '100%',
          maxWidth: 425,
          minWidth: 0,
          borderRadius: 18,
          padding: '9px 10px',
          pointerEvents: 'auto',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.10)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          boxSizing: 'border-box'
        }}
      >
        <div
          style={{
            width: '100%',
            minWidth: 0,
            maxWidth: '100%',
            display: 'grid',
            gridTemplateColumns: '28px minmax(0, 1fr) auto',
            gap: 9,
            alignItems: 'center',
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#F3F4F6',
              color: '#2A2F35',
              boxShadow: 'inset 0 0 0 1px rgba(17, 24, 39, 0.08)',
              lineHeight: NDJC_TEXT.lineHeights.label,
              flexShrink: 0
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              focusable="false"
              style={{
                display: 'block',
                transform: 'translateY(0.25px)'
              }}
            >
              <path
                d="M12.85 6.85A4.9 4.9 0 0 0 4.15 4.2L3.35 5"
                stroke="#2A2F35"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M3.25 2.9V5h2.1"
                stroke="#2A2F35"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M3.15 9.15a4.9 4.9 0 0 0 8.7 2.65l.8-.8"
                stroke="#2A2F35"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12.75 13.1V11h-2.1"
                stroke="#2A2F35"
                strokeWidth="1.55"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div style={{ minWidth: 0, maxWidth: '100%', overflow: 'hidden' }}>
            <h2
              style={{
                margin: 0,
                color: NDJC_UI_COLORS.titleText,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                ...NDJC_TEXT_STYLES.sectionTitle
              }}
            >
              Update ready
            </h2>

            <p
              style={{
                margin: '3px 0 0',
                color: 'rgba(17, 24, 39, 0.58)',
                fontSize: NDJC_TEXT.sizes.small,
                lineHeight: NDJC_TEXT.lineHeights.small,
                fontWeight: NDJC_TEXT.weights.medium,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              Refresh to complete the update.
            </p>
          </div>

          <div
            style={{
              width: 151,
              minWidth: 0,
              maxWidth: 151,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 7,
              flexShrink: 0,
              overflow: 'hidden',
              boxSizing: 'border-box'
            }}
          >
            <NdjcSecondaryButton
              className="ndjc-pwa-update-secondary-button"

              onClick={onDismiss}
              disabled={refreshing}
            >
              Later
            </NdjcSecondaryButton>

            <NdjcControlPillButton
              className="ndjc-pwa-update-primary-button"
              active
              tone="adminAction"
              onClick={onRefresh}
              disabled={refreshing}
            >
              {refreshing ? 'Updating...' : 'Refresh'}
            </NdjcControlPillButton>
          </div>
        </div>
      </NdjcWhiteCard>
    </div>
  )
}

export function NdjcNotificationOptInPanel({
  open,
  busy,
  permissionState,
  registrationState,
  messageCode,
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
}: {
  audience: 'customer' | 'merchant'
  open: boolean
  busy: boolean
  registered: boolean
  permissionState: ShowcaseNotificationPermissionState
  registrationState: ShowcaseNotificationRegistrationState
  messageCode: ShowcaseNotificationMessageCode
  debugMessage?: string | null
  installState: ShowcasePwaInstallState
  installBusy: boolean
  notificationsEnabled: boolean
  activityNotificationsEnabled: boolean
  cleanupPending: boolean
  settingsError: string | null
  onSetNotifications: (enabled: boolean) => void
  onSetActivityNotifications: (enabled: boolean) => void
  onRetry: () => void
  onInstall: () => void
  onClose: () => void
}) {
  const blocked = permissionState === 'denied'
  const failed = registrationState === 'failed'
  const title = 'Notifications'
  const description = 'Enable notifications to receive chat, booking, and announcement updates.'
  const notificationMessage = messageCode === 'notifications-allowed-auto'
    ? null
    : notificationOptInMessageText(messageCode)
  const notificationError = notificationMessage ||
    (blocked ? 'Allow notifications in browser settings to receive chat, booking, and announcement updates.'
      : failed && !cleanupPending ? 'Device registration failed. Retry to receive chat, booking, and announcement updates.' : null)
  const statusLabel = notificationsEnabled && registrationState === 'registered'
    ? 'On'
    : blocked
      ? 'Blocked'
      : failed
        ? 'Failed'
        : 'Off'
  const canEnable = !blocked && permissionState !== 'unsupported' &&
    messageCode !== 'notifications-ios-install-required' && messageCode !== 'notifications-unsupported-browser'
  const installInstallable = installState === 'installable'
  const installVisible = installState !== 'standalone' && installState !== 'unknown'
  const installTitle = installState === 'ios-manual' || installState === 'safari-required'
    ? 'Add to Home Screen'
    : installState === 'mac-safari-manual' ? 'Add to Dock' : 'Install app'
  const installStatusLabel = installInstallable ? 'Ready' : 'Guide'
  const installDescription = installInstallable
    ? 'Install this hub for quick access from your device.'
    : installState === 'ios-manual'
      ? 'Tap Share, then Add to Home Screen. Open the new icon to enable notifications.'
      : installState === 'safari-required'
        ? 'Use Share and Add to Home Screen if available. Otherwise open this page in Safari. Open the new icon to enable notifications.'
        : installState === 'mac-safari-manual'
          ? 'In Safari, choose File → Add to Dock. Open the web app from the Dock to set up its notifications.'
          : installState === 'android-manual'
            ? 'Open your browser menu and choose Install app or Add to Home screen if available.'
            : installState === 'desktop-manual'
              ? 'In Chrome, look for Install app in the browser menu. In Edge, choose Apps → Install this site as an app.'
              : 'Look for Install app or Add to Home Screen in your browser menu if available.'
  const installActionLabel = installBusy ? 'Opening...' : 'Add'

  return (
    <div
      aria-hidden={!open}
      onClick={open ? onClose : undefined}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999998,
        pointerEvents: open ? 'auto' : 'none',
        background: 'transparent'
      }}
    >
      <div
        onClick={(event) => {
          event.stopPropagation()
        }}
        style={{
          position: 'absolute',
          right: 'max(16px, calc((100% - 480px) / 2 + 16px))',
          bottom: open ? 'calc(121px + env(safe-area-inset-bottom))' : -1000,
          zIndex: 999999,
          width: 'calc(100% - 32px)',
          maxWidth: 280,
          minWidth: 0,
          pointerEvents: open ? 'auto' : 'none',
          transition: 'bottom 180ms ease, opacity 160ms ease, transform 160ms ease',
          opacity: open ? 1 : 0,
          transform: open ? 'translateY(0)' : 'translateY(8px)',
          boxSizing: 'border-box'
        }}
      >
        <NdjcWhiteCard
          className="ndjc-notification-opt-in-panel"
        style={{
          borderRadius: 20,
          padding: '10px 10px 9px',
          border: '1px solid rgba(17, 24, 39, 0.08)',
          background: NDJC_UI_COLORS.cardBackground,
          boxShadow: '0 14px 38px rgba(15, 23, 42, 0.18)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          boxSizing: 'border-box'
        }}
      >
        <style>
          {`
            .ndjc-notification-opt-in-panel {
              box-sizing: border-box;
            }

            .ndjc-notification-opt-in-panel::before,
            .ndjc-notification-opt-in-panel::after {
              display: none !important;
              content: none !important;
            }

            .ndjc-notification-action-button {
              min-height: 32px !important;
              height: 32px !important;
              border-radius: 999px !important;
              font-size: 13px !important;
              font-weight: 900 !important;
            }
          `}
        </style>

        <div
          style={{
            display: 'grid',
            gap: 10
          }}
        >
          <div
            style={{
              display: 'grid',
              gap: 2
            }}
          >
            <h2
              style={{
                margin: 0,
                color: NDJC_UI_COLORS.titleText,
                ...NDJC_TEXT_STYLES.sectionTitle
              }}
            >
              App setup
            </h2>
            <p
              style={{
                margin: 0,
                color: 'rgba(17, 24, 39, 0.58)',
                fontSize: NDJC_TEXT.sizes.small,
                lineHeight: NDJC_TEXT.lineHeights.small,
                fontWeight: NDJC_TEXT.weights.bold
              }}
            >
              Set up alerts and quick access for this app.
            </p>
          </div>

          <section
            style={{
              borderRadius: 16,
              padding: 10,
              background: 'rgba(248, 250, 252, 0.78)',
              border: '1px solid rgba(15, 23, 42, 0.07)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.72)'
            }}
          >
            <div
              style={{
                display: 'grid',
                gap: 8,
                minWidth: 0
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div
                  aria-hidden="true"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, rgba(248, 250, 252, 0.98), rgba(241, 245, 249, 0.92))',
                    color: '#2A2F35',
                    boxShadow: 'inset 0 0 0 1px rgba(17, 24, 39, 0.08), 0 6px 14px rgba(15, 23, 42, 0.08)',
                    flexShrink: 0,
                    position: 'relative'
                  }}
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                    style={{
                      display: 'block'
                    }}
                  >
                    <path
                      d="M12 3.75c-3.05 0-5.45 2.45-5.45 5.55v2.3c0 1.28-.45 2.52-1.28 3.49L4.35 16.2c-.54.64-.08 1.62.76 1.62h13.78c.84 0 1.3-.98.76-1.62l-.92-1.11a5.37 5.37 0 0 1-1.28-3.49V9.3c0-3.1-2.4-5.55-5.45-5.55Z"
                      stroke="currentColor"
                      strokeWidth="2.15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9.7 19.25c.42.75 1.22 1.25 2.3 1.25s1.88-.5 2.3-1.25"
                      stroke="currentColor"
                      strokeWidth="2.15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M15.75 6.05c.72.62 1.18 1.52 1.25 2.55"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      opacity="0.55"
                    />
                  </svg>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    minWidth: 0,
                    flex: 1
                  }}
                >
                  <h2
                    style={{
                      margin: 0,
                      color: NDJC_UI_COLORS.titleText,
                      minWidth: 0,
                      ...NDJC_TEXT_STYLES.sectionTitle
                    }}
                  >
                    {title}
                  </h2>

                  <span
                    style={{
                      height: 21,
                      padding: '1px 8px 0',
                      borderRadius: 999,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      background: registrationState === 'registered'
                        ? 'rgba(236, 253, 245, 0.92)'
                        : blocked || failed
                          ? 'rgba(255, 241, 242, 0.92)'
                          : '#ffffff',
                      color: registrationState === 'registered'
                        ? '#047857'
                        : blocked || failed
                          ? '#be123c'
                          : '#475569',
                      border: registrationState === 'registered'
                        ? '1px solid rgba(4, 120, 87, 0.14)'
                        : blocked || failed
                          ? '1px solid rgba(190, 18, 60, 0.14)'
                          : '1px solid rgba(71, 85, 105, 0.14)',
                      fontSize: NDJC_TEXT.sizes.small,
                      lineHeight: NDJC_TEXT.lineHeights.small,
                      fontWeight: NDJC_TEXT.weights.heavy,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      boxSizing: 'border-box'
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: 999,
                        background: registrationState === 'registered'
                          ? '#10b981'
                          : blocked || failed
                            ? '#fb7185'
                            : '#94a3b8',
                        flexShrink: 0
                      }}
                    />
                    {statusLabel}
                  </span>
                </div>
              </div>

              <p
                style={{
                  margin: 0,
                  color: 'rgba(17, 24, 39, 0.66)',
                  fontSize: NDJC_TEXT.sizes.small,
                  lineHeight: NDJC_TEXT.lineHeights.small,
                  fontWeight: NDJC_TEXT.weights.medium
                }}
              >
                {description}
              </p>

              {!busy && notificationError ? (
                <p role="status" style={{ margin: 0, fontSize: NDJC_TEXT.sizes.small, lineHeight: NDJC_TEXT.lineHeights.small, color: 'inherit' }}>
                  {notificationError}
                </p>
              ) : null}

              <NdjcToggleRow label="Push notifications" wrapLabel checked={notificationsEnabled}
                enabled={!busy && (notificationsEnabled || canEnable)}
                onChange={onSetNotifications} />
              <NdjcToggleRow label="Update notifications" wrapLabel checked={activityNotificationsEnabled}
                enabled={!busy && notificationsEnabled}
                onChange={onSetActivityNotifications} />
              {!busy && (!blocked || cleanupPending) && (settingsError || (cleanupPending && failed)) ? (
                <p role="status" style={{ margin: 0, fontSize: NDJC_TEXT.sizes.small, color: 'inherit' }}>
                  {settingsError || 'Notification changes could not be synced. Please retry.'}
                </p>
              ) : null}
              <NdjcSecondaryButton onClick={() => {
                const url = new URL(window.location.href)
                url.searchParams.set('ndjc_push_debug', '1')
                window.location.assign(url.toString())
              }}>Push diagnostics</NdjcSecondaryButton>
              {!busy && (!blocked || cleanupPending) && (Boolean(settingsError) || (cleanupPending && failed) || (failed && notificationsEnabled)) ? (
                <NdjcSecondaryButton onClick={onRetry}>Retry</NdjcSecondaryButton>
              ) : null}
            </div>
          </section>

          {installVisible ? (
          <section
            style={{
              borderRadius: 16,
              padding: 10,
              background: 'rgba(248, 250, 252, 0.78)',
              border: '1px solid rgba(15, 23, 42, 0.07)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.72)'
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '32px minmax(0, 1fr)',
                gap: '8px 10px',
                alignItems: 'start'
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'linear-gradient(135deg, rgba(248, 250, 252, 0.98), rgba(241, 245, 249, 0.92))',
                  color: '#2A2F35',
                  boxShadow: 'inset 0 0 0 1px rgba(17, 24, 39, 0.08), 0 6px 14px rgba(15, 23, 42, 0.08)',
                  flexShrink: 0,
                  position: 'relative',
                  marginTop: 1
                }}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  focusable="false"
                  style={{
                    display: 'block'
                  }}
                >
                  <rect
                    x="7"
                    y="2.75"
                    width="10"
                    height="18.5"
                    rx="2.5"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <path
                    d="M10.25 17.75h3.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                  <path
                    d="M9.5 6.25h5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    opacity="0.6"
                  />
                </svg>


              </div>

              <div
                style={{
                  display: 'contents'
                }}
              >
                <div
                  style={{
                    gridColumn: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    minWidth: 0
                  }}
                >
                  <h2
                    style={{
                      margin: 0,
                      color: NDJC_UI_COLORS.titleText,
                      minWidth: 0,
                      ...NDJC_TEXT_STYLES.sectionTitle
                    }}
                  >
                    {installTitle}
                  </h2>

                  <span
                    style={{
                      height: 21,
                      padding: '1px 8px 0',
                      borderRadius: 999,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      background: NDJC_UI_COLORS.cardBackground,
                      color: NDJC_UI_COLORS.bodyText,
                      border: '1px solid rgba(71, 85, 105, 0.14)',
                      fontSize: NDJC_TEXT.sizes.small,
                      lineHeight: NDJC_TEXT.lineHeights.small,
                      fontWeight: NDJC_TEXT.weights.heavy,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      boxSizing: 'border-box'
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: 999,
                        background: '#374151',
                        flexShrink: 0
                      }}
                    />
                    {installStatusLabel}
                  </span>
                </div>

                <p
                  style={{
                    gridColumn: '1 / -1',
                    margin: 0,
                    color: 'rgba(17, 24, 39, 0.66)',
                    fontSize: NDJC_TEXT.sizes.small,
                    lineHeight: NDJC_TEXT.lineHeights.small,
                    fontWeight: NDJC_TEXT.weights.medium
                  }}
                >
                  {installDescription}
                </p>

                {installInstallable ? (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      display: 'flex',
                      justifyContent: 'flex-end'
                    }}
                  >
                    <div style={{ width: 116 }}>
                      <NdjcControlPillButton
                        active
                        tone="adminAction"
                        fullWidth
                        onClick={onInstall}
                        disabled={installBusy}
                      >
                        {installActionLabel}
                      </NdjcControlPillButton>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
          ) : null}
        </div>
        </NdjcWhiteCard>
      </div>
    </div>
  )
}

export function NdjcNotificationOptInFloatingButton({
  open,
  permissionState,
  registrationState,
  onToggle
}: {
  open: boolean
  permissionState: ShowcaseNotificationPermissionState
  registrationState: ShowcaseNotificationRegistrationState
  onToggle: () => void
}) {
  const registered = registrationState === 'registered'
  const blocked = permissionState === 'denied'
  const failed = registrationState === 'failed'
  const hasProblem = failed || blocked
  const ariaLabel = open ? 'Close app setup' : 'Open app setup'
  const iconTint = '#111111'

  const notificationIcon = open ? (
    <span
      aria-hidden="true"
      style={{
        display: 'block',
        color: 'currentColor',
        fontSize: APK_SHELL_UI.backButtonIconSize,
        lineHeight: NDJC_TEXT.lineHeights.label,
        fontWeight: NDJC_TEXT.weights.heavy,
        transform: 'translateY(-1px)'
      }}
    >
      ×
    </span>
  ) : (
    <span
      aria-hidden="true"
      style={{
        position: 'relative',
        width: APK_SHELL_UI.backButtonIconSize,
        height: APK_SHELL_UI.backButtonIconSize,
        display: 'grid',
        placeItems: 'center',
        color: 'currentColor',
        lineHeight: NDJC_TEXT.lineHeights.label
      }}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
        style={{
          display: 'block'
        }}
      >
        <path
          d="M12 3.25c-3.35 0-5.95 2.68-5.95 6.05v2.3c0 1.16-.41 2.29-1.16 3.17l-.92 1.1c-.83.98-.13 2.48 1.15 2.48h13.76c1.28 0 1.98-1.5 1.15-2.48l-.92-1.1a4.9 4.9 0 0 1-1.16-3.17V9.3c0-3.37-2.6-6.05-5.95-6.05Z"
          fill="currentColor"
        />
        <path
          d="M9.3 19.25c.47 1.08 1.42 1.75 2.7 1.75s2.23-.67 2.7-1.75H9.3Z"
          fill="currentColor"
        />
      </svg>

      {registered ? (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 8,
            height: 8,
            borderRadius: 999,
            background: '#10b981',
            boxShadow: '0 0 0 2px #ffffff'
          }}
        />
      ) : null}

      {hasProblem ? (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 8,
            height: 8,
            borderRadius: 999,
            background: '#be123c',
            boxShadow: '0 0 0 2px #ffffff'
          }}
        />
      ) : null}
    </span>
  )

  return (
    <div
      className="ndjc-notification-opt-in-floating-button"
      style={{
        position: 'fixed',
        left: 'calc(50vw + min(50vw, 240px) - 50px - 16px)',
        bottom: 'calc(63px + env(safe-area-inset-bottom))',
        zIndex: 1000000,
        width: 50,
        height: 50,
        pointerEvents: 'auto'
      }}
    >
      <NdjcCardBackButton
        onClick={onToggle}
        label={ariaLabel}
        icon={notificationIcon}
        iconOnly={false}
        iconTint={iconTint}
      />
    </div>
  )
}
