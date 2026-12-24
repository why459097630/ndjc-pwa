'use client'

import { createElement, Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ensureShowcaseGuestSession } from './auth/showcaseGuestIdentity'
import { markShowcaseBoot } from '@/pwa/showcaseBootDiagnostics'
import type { ShowcaseUiRenderer } from '@/contracts/showcase-ui'
import { useShowcaseViewModel } from './useShowcaseViewModel'
import type {
  ShowcaseScreenName,
  ShowcaseStoreUnavailableUiState,
  ShowcaseUiModel
} from './showcaseUiContract'

const NDJC_SHOWCASE_SCREEN_CHANGE_EVENT = 'ndjc:showcase-screen-change'
const NDJC_SHOWCASE_CURRENT_SCREEN_KEY = '__ndjc_showcase_current_screen__'
const NDJC_SHOWCASE_HISTORY_GUARD_STATE_KEY = '__ndjc_showcase_history_guard__'

export type ShowcaseHostInput = {
  routeId?: string | null
  storeId?: string | null
  appName?: string | null
  privacyUrl?: string | null
  merchantEmail?: string | null
  initialScreen?: ShowcaseScreenName | null
  registerSwipeBackHandler?: (handler: () => boolean) => () => void
  ui: ShowcaseUiRenderer
}

function isShowcaseRootScreen(screen: ShowcaseScreenName): boolean {
  return screen === 'Home'
}

function readCurrentHistoryState(): Record<string, unknown> {
  if (typeof window === 'undefined') return {}

  const state = window.history.state

  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return {}
  }

  return state as Record<string, unknown>
}

function pushShowcaseHistoryGuard(): void {
  if (typeof window === 'undefined') return

  const currentState = readCurrentHistoryState()

  if (currentState[NDJC_SHOWCASE_HISTORY_GUARD_STATE_KEY] === true) {
    return
  }

  window.history.pushState(
    {
      ...currentState,
      [NDJC_SHOWCASE_HISTORY_GUARD_STATE_KEY]: true
    },
    '',
    window.location.href
  )
}

function useShowcaseSwipeBackHandler(
  handler: (() => boolean) | null,
  registerSwipeBackHandler: ShowcaseHostInput['registerSwipeBackHandler']
): void {
  useEffect(() => {
    if (!handler || !registerSwipeBackHandler) return

    return registerSwipeBackHandler(handler)
  }, [handler, registerSwipeBackHandler])
}

function useShowcaseSystemBackGuard(input: {
  screen: ShowcaseScreenName
  onBack: () => boolean
}): void {
  const screenRef = useRef(input.screen)
  const onBackRef = useRef(input.onBack)
  const forwardingExitRef = useRef(false)

  useEffect(() => {
    screenRef.current = input.screen
  }, [input.screen])

  useEffect(() => {
    onBackRef.current = input.onBack
  }, [input.onBack])

  useEffect(() => {
    if (typeof window === 'undefined') return

    if (!isShowcaseRootScreen(input.screen)) {
      pushShowcaseHistoryGuard()
    }
  }, [input.screen])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handlePopState = () => {
      if (forwardingExitRef.current) {
        return
      }

      const currentScreen = screenRef.current

      if (isShowcaseRootScreen(currentScreen)) {
        forwardingExitRef.current = true

        window.setTimeout(() => {
          window.history.back()
        }, 0)

        return
      }

      const handledByBusinessBack = onBackRef.current() === true

      if (!handledByBusinessBack) {
        forwardingExitRef.current = true

        window.setTimeout(() => {
          window.history.back()
        }, 0)

        return
      }

      window.setTimeout(() => {
        forwardingExitRef.current = false

        if (!isShowcaseRootScreen(screenRef.current)) {
          pushShowcaseHistoryGuard()
        }
      }, 120)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])
}

export function routeToShowcaseScreen(routeIdInput?: string | null): ShowcaseScreenName {
  const routeId = String(routeIdInput || '').trim()

  if (!routeId) return 'Home'

  const normalized = routeId
    .replace(/[_\s]+/g, '-')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()

  const compact = normalized.replace(/-/g, '')

  if (compact === 'items') return 'AdminItems'
  if (compact === 'categories') return 'AdminCategories'
  if (compact === 'storeprofileedit') return 'StoreProfile'
  if (compact === 'adminemployees' || compact === 'adminemployeemanager') return 'AdminEmployeeManager'
  if (compact === 'adminpaymentsettings') return 'AdminPaymentSettings'
  if (compact === 'adminbookingsettings') return 'AdminBookingSettings'
  if (compact === 'adminappointments') return 'AdminAppointmentManager'
  if (compact === 'adminannouncements') return 'AdminAnnouncementEdit'
  if (compact === 'saved') return 'Favorites'
  if (compact === 'bookings') return 'CustomerBookings'
  if (compact === 'updates') return 'Announcements'
  if (compact === 'store') return 'Home'

  if (routeId === 'Home' || normalized === 'home' || compact === 'home') return 'Home'
  if (routeId === 'Login' || normalized === 'login' || compact === 'login') return 'Login'
  if (routeId === 'Admin' || normalized === 'admin' || compact === 'admin') return 'Admin'
  if (routeId === 'AdminItems' || normalized === 'admin-items' || compact === 'adminitems') return 'AdminItems'
  if (routeId === 'AdminCategories' || normalized === 'admin-categories' || compact === 'admincategories') return 'AdminCategories'
  if (routeId === 'Detail' || normalized === 'detail' || compact === 'detail') return 'Detail'
  if (routeId === 'Edit' || normalized === 'edit' || compact === 'edit') return 'Edit'
  if (routeId === 'StoreProfileView' || normalized === 'store-profile-view' || compact === 'storeprofileview') return 'StoreProfileView'
  if (routeId === 'StoreProfile' || normalized === 'store-profile' || compact === 'storeprofile') return 'StoreProfile'
  if (routeId === 'ChangePassword' || normalized === 'change-password' || compact === 'changepassword') return 'ChangePassword'
  if (routeId === 'MerchantChatList' || normalized === 'merchant-chat-list' || compact === 'merchantchatlist') return 'MerchantChatList'
  if (routeId === 'Chat' || normalized === 'chat' || compact === 'chat') return 'Chat'
  if (routeId === 'ChatSearchResults' || normalized === 'chat-search-results' || compact === 'chatsearchresults') return 'ChatSearchResults'
  if (routeId === 'ChatMedia' || normalized === 'chat-media' || compact === 'chatmedia') return 'ChatMedia'
  if (routeId === 'Favorites' || normalized === 'favorites' || compact === 'favorites') return 'Favorites'
  if (routeId === 'Appointments' || normalized === 'appointments' || compact === 'appointments') return 'Appointments'
  if (routeId === 'CustomerBookings' || normalized === 'customer-bookings' || compact === 'customerbookings') return 'CustomerBookings'
  if (routeId === 'Announcements' || normalized === 'announcements' || compact === 'announcements') return 'Announcements'
  if (routeId === 'AdminAppointmentManager' || normalized === 'admin-appointment-manager' || compact === 'adminappointmentmanager') return 'AdminAppointmentManager'
  if (routeId === 'AdminAnnouncementEdit' || normalized === 'admin-announcement-edit' || compact === 'adminannouncementedit') return 'AdminAnnouncementEdit'

  return 'Home'
}

function renderHomeWithBottomBar(
  viewModel: ShowcaseUiModel,
  ui: ShowcaseUiRenderer
): ReactNode {
  return ui.BottomBarHost({
    actions: viewModel.homeActions,
    activeTab: null,
    showAppointments: viewModel.homeState.showAppointments,
    showChatDot: viewModel.homeState.showChatDot,
    showBookingsDot: viewModel.homeState.showBookingsDot,
    showAnnouncementsDot: viewModel.homeState.showAnnouncementsDot,
    children: ui.Home({
      state: viewModel.homeState,
      actions: viewModel.homeActions
    })
  })
}

function renderDetailWithBottomBar(
  viewModel: ShowcaseUiModel,
  ui: ShowcaseUiRenderer
): ReactNode {
  return ui.BottomBarHost({
    actions: viewModel.detailActions,
    activeTab: null,
    showAppointments: viewModel.detailState.bottomBar.showAppointments,
    showChatDot: viewModel.detailState.bottomBar.showChatDot,
    showBookingsDot: viewModel.detailState.bottomBar.showBookingsDot,
    showAnnouncementsDot: viewModel.detailState.bottomBar.showAnnouncementsDot,
    children: ui.Detail({
      state: viewModel.detailState,
      actions: viewModel.detailActions
    })
  })
}

export function renderShowcaseHostScreen(
  viewModel: ShowcaseUiModel,
  ui: ShowcaseUiRenderer
): ReactNode {
  if (viewModel.screen === 'Detail') {
    return renderDetailWithBottomBar(viewModel, ui)
  }

  if (viewModel.screen === 'Login') {
    return ui.Login({
      state: viewModel.loginState,
      actions: viewModel.loginActions
    })
  }

  if (viewModel.screen === 'Admin') {
    return ui.Admin({
      state: viewModel.adminState,
      actions: viewModel.adminActions
    })
  }

  if (viewModel.screen === 'AdminItems') {
    return ui.AdminItems({
      state: viewModel.adminState,
      actions: viewModel.adminActions
    })
  }

  if (viewModel.screen === 'AdminCategories') {
    return ui.AdminCategories({
      state: viewModel.adminState,
      actions: viewModel.adminActions
    })
  }

  if (viewModel.screen === 'Edit') {
    return ui.EditDish({
      state: viewModel.editDishState,
      actions: viewModel.editDishActions
    })
  }

  if (viewModel.screen === 'StoreProfile') {
    return ui.StoreProfileEdit({
      state: viewModel.storeProfileState,
      actions: viewModel.storeProfileActions
    })
  }

  if (viewModel.screen === 'ChangePassword') {
    return ui.ChangePassword({
      state: viewModel.changePasswordState,
      actions: viewModel.changePasswordActions
    })
  }

  if (viewModel.screen === 'MerchantChatList') {
    return ui.MerchantChatList({
      threads: viewModel.showcaseWiring.merchantChatList.visibleThreads,
      searchQuery: viewModel.showcaseWiring.merchantChatList.searchQuery,
      initialLoading: viewModel.showcaseWiring.merchantChatList.initialLoading,
      refreshing: viewModel.showcaseWiring.merchantChatList.refreshing,
      pagination: viewModel.showcaseWiring.merchantChatList.pagination,
      actions: viewModel.merchantChatListActions
    })
  }

  if (viewModel.screen === 'ChatSearchResults') {
    return ui.ChatSearchResults({
      state: viewModel.chatState,
      actions: viewModel.chatActions
    })
  }

  if (viewModel.screen === 'ChatMedia') {
    return ui.ChatMedia({
      state: viewModel.chatState,
      actions: viewModel.chatMediaActions
    })
  }

  if (viewModel.screen === 'AdminEmployeeManager') {
    return ui.AdminEmployeeManager({ actions: viewModel.employeeManagerActions })
  }

  if (viewModel.screen === 'AdminCloudRenewal') {
    return ui.AdminCloudRenewal({ state: viewModel.cloudRenewal.state, actions: viewModel.cloudRenewal.actions })
  }
  if (viewModel.screen === 'AdminPaymentSettings') {
    return ui.AdminPaymentSettings({ actions: viewModel.paymentSettingsActions })
  }
  if (viewModel.screen === 'AdminBookingSettings') {
    return ui.AdminBookingSettings({ state: viewModel.adminAppointmentsState, actions: viewModel.adminAppointmentsActions })
  }

  if (viewModel.screen === 'AdminAppointmentManager' || viewModel.screen === 'AdminBookingDetails') {
    return ui.AdminAppointmentManager({
      state: viewModel.adminAppointmentsState,
      actions: viewModel.adminAppointmentsActions
    })
  }

  if (viewModel.screen === 'AdminAnnouncementEdit') {
    return ui.AdminAnnouncementEdit({
      state: viewModel.announcementEditState,
      actions: viewModel.announcementEditActions
    })
  }

  if (viewModel.screen === 'Chat') {
    return ui.ChatThread({
      state: viewModel.chatState,
      actions: viewModel.chatActions
    })
  }

  if (viewModel.screen === 'Appointments') {
    return ui.Appointments({
      state: viewModel.appointmentsState,
      actions: viewModel.appointmentsActions
    })
  }

  if (viewModel.screen === 'CustomerBookings' || viewModel.screen === 'CustomerBookingDetails') {
    return ui.CustomerBookings({
      state: viewModel.customerBookingsState,
      actions: viewModel.customerBookingsActions
    })
  }

  if (viewModel.screen === 'Announcements') {
    return ui.Announcements({
      state: viewModel.announcementsState,
      actions: viewModel.announcementsActions
    })
  }

  if (viewModel.screen === 'Favorites') {
    return ui.Favorites({
      state: viewModel.favoritesState,
      actions: viewModel.favoritesActions
    })
  }

  if (viewModel.screen === 'StoreProfileView') {
    return ui.StoreProfileView({
      state: viewModel.storeProfileState,
      actions: viewModel.storeProfileActions
    })
  }

  return renderHomeWithBottomBar(viewModel, ui)
}

function renderWithStoreUnavailableOverlay(
  children: ReactNode,
  state: ShowcaseStoreUnavailableUiState,
  ui: ShowcaseUiRenderer
): ReactNode {
  return ui.StoreUnavailableOverlay({
    state,
    children
  })
}

export function ShowcaseHost(input: ShowcaseHostInput): ReactNode {
  if (input.routeId === 'about') {
    return createElement(LocalAboutScreen)
  }

  return createElement(ShowcaseGuestSessionHost, { input })
}

function ShowcaseGuestSessionHost({ input }: { input: ShowcaseHostInput }): ReactNode {
  const [mounted, setMounted] = useState(false)
  const [guest, setGuest] = useState<{ id: string; unavailable: boolean; generation: number }>({
    id: '', unavailable: false, generation: 0
  })

  useEffect(() => {
    markShowcaseBoot('shell-hydrated')
    setMounted(true)
    let active = true
    let inFlight = false
    let retry: number | undefined
    let failures = 0
    const initialize = () => {
      if (!active || inFlight) return
      if (retry !== undefined) window.clearTimeout(retry)
      inFlight = true
      void ensureShowcaseGuestSession().then(session => {
        if (!active) return
        failures = 0
        setGuest(previous => previous.id === session.user.id && !previous.unavailable ? previous : {
          id: session.user.id,
          unavailable: false,
          generation: previous.generation + (previous.id && previous.id !== session.user.id ? 1 : 0)
        })
      }).catch(() => {
        if (!active) return
        setGuest(previous => previous.id ? previous : { ...previous, unavailable: true })
        const delay = Math.min(60000, 5000 * 2 ** Math.min(failures++, 4))
        retry = window.setTimeout(initialize, delay)
      }).finally(() => { inFlight = false })
    }
    initialize()
    window.addEventListener('online', initialize)
    window.addEventListener('focus', initialize)
    return () => {
      active = false
      if (retry !== undefined) window.clearTimeout(retry)
      window.removeEventListener('online', initialize)
      window.removeEventListener('focus', initialize)
    }
  }, [])

  // The server and the first client render share a stable shell. Mount the local-data
  // runtime after hydration, independently of guest authentication.
  if (!mounted) return input.ui.Startup()
  return createElement(ShowcaseHostRuntime, {
    key: guest.generation, input, guestClientId: guest.id, guestUnavailable: guest.unavailable
  })
}

function ShowcaseHostRuntime({ input, guestClientId, guestUnavailable }: { input: ShowcaseHostInput; guestClientId: string; guestUnavailable: boolean }): ReactNode {
  const debugScreen = typeof window !== 'undefined'
    ? window.location.search.match(/[?&]screen=([^&]+)/)?.[1]
    : null

  const viewModel = useShowcaseViewModel({
    storeId: input.storeId,
    guestClientId,
    appName: input.appName,
    privacyUrl: input.privacyUrl,
    merchantEmail: input.merchantEmail,
    initialScreen: input.initialScreen || routeToShowcaseScreen(debugScreen || input.routeId)
  })

  useEffect(() => {
    markShowcaseBoot('react-ready')
    // The runtime has committed its event handlers. A frame gives the browser a paint opportunity.
    const frame = window.requestAnimationFrame(() => markShowcaseBoot('controls-ready'))
    const firstInput = () => markShowcaseBoot('first-input')
    window.addEventListener('pointerdown', firstInput, { once: true, passive: true, capture: true })
    window.addEventListener('keydown', firstInput, { once: true, capture: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('pointerdown', firstInput, true)
      window.removeEventListener('keydown', firstInput, true)
    }
  }, [])

  useShowcaseSwipeBackHandler(
    viewModel.screen === 'Home' ? null : viewModel.handleShowcaseBack,
    input.registerSwipeBackHandler
  )

  useShowcaseSystemBackGuard({
    screen: viewModel.screen,
    onBack: viewModel.handleShowcaseBack
  })

  useEffect(() => {
    if (typeof window === 'undefined') return

    window[NDJC_SHOWCASE_CURRENT_SCREEN_KEY as keyof Window] = viewModel.screen as never

    window.dispatchEvent(
      new CustomEvent(NDJC_SHOWCASE_SCREEN_CHANGE_EVENT, {
        detail: {
          screen: viewModel.screen
        }
      })
    )
  }, [viewModel.screen])

  const content = createElement(
    Fragment,
    null,
    input.ui.OfflineStatusBanner({
      message: viewModel.offlineStatus.bannerMessage || (guestUnavailable ? 'Guest session unavailable. Retrying in the background.' : null)
    }),
    renderShowcaseHostScreen(viewModel, input.ui)
  )

  return renderWithStoreUnavailableOverlay(
    content,
    viewModel.storeUnavailableState,
    input.ui
  )
}

function LocalAboutScreen() {
  return createElement('div', null, 'Customer Hub')
}