'use client'

import { type ShowcaseLoginActions, type ShowcaseChangePasswordActions } from '../showcaseUiContract'
import { type ShowcaseLoginUiState, type ShowcaseChangePasswordUiState } from '../showcaseUiContract'
import { useEffect, useRef, useState } from 'react'
import { validateShowcasePasswordChange } from '@/contracts/showcasePasswordRules'
import { disableMerchantPushAccess, setMerchantPushAccess } from '../push/merchantPushAccess'
import { removeStripeAccountStatus, stripeAccountStatusScope } from '../storage/showcaseStripeAccountStatusCache'
import {
  NDJC_SHOWCASE_APP_LIFECYCLE_EVENT,
  type ShowcaseAppLifecycleDetail
} from '@/pwa/showcaseAppLifecycle'
import type {
  MerchantAuthSession,
  MerchantStoreMembership,
  ShowcaseCloudRepository
} from '../showcaseCloudRepository'
import {
  clearPersistedMerchantSession,
  readLastMerchantLoginName,
  restoreMerchantSessionFromStorage,
  updateMerchantLoginName as updateMerchantLoginNameInSession
} from '../auth/showcaseMerchantAuthPreferences'
import {
  bindMerchantSessionToRepository,
  clearMerchantSession as clearStoreMerchantSession,
  isMerchantLoggedIn as isMerchantLoggedInInStoreSession,
  setCurrentStoreId,
  setMerchantSessionFromAuthSession as setStoreMerchantSessionFromAuthSession,
  updateMerchantLoginName as updateMerchantLoginNameInStoreSession
} from '../auth/showcaseStoreSession'
import {
  configureShowcaseMerchantPersistence,
  isShowcasePasswordRecoveryPending,
  openShowcasePasswordRecovery,
  requestShowcasePasswordRecovery,
  completeShowcasePasswordRecovery,
  closeShowcasePasswordRecovery,
  getFreshShowcaseAuthSession,
  onShowcaseAuthStateChange,
  restoreShowcaseAuthSession,
  type ShowcaseAuthSessionSnapshot
} from '../auth/showcaseAuthSessionManager'
import { ShowcaseScreens, SyncOverviewStates } from '../ui-wiring/showcaseUiState'
import type { ShowcaseScreenName, ShowcaseSyncOverviewState, ShowcaseUiState } from '../showcaseUiContract'
import {
  clearStoredMerchantSession,
  isBrowser,
  ndjcTrace,
  persistMerchantSession,
  readMerchantSession,
  readRememberMe,
  writeMerchantSession,
  writeRememberMe
} from './showcaseViewModelUtils'

type AuthStateInput<Route extends { openAs?: string | null }> = {
  storeId: string
  repository: ShowcaseCloudRepository
  clearMerchantChatCache: () => Promise<void>
  defaultUiState: Pick<ShowcaseUiState,
    'adminPasswordDraft' |
    'adminUsernameDraft' |
    'changePasswordConfirmDraft' |
    'changePasswordCurrentDraft' |
    'changePasswordError' |
    'changePasswordNewDraft' |
    'changePasswordSuccess' |
    'loginError' |
    'loginPasswordDraft' |
    'loginUsernameDraft'
  >
  screen: ShowcaseScreenName
  setScreen: (screen: ShowcaseScreenName) => void
  setPreviousScreen: (screen: ShowcaseScreenName) => void
  setStatusMessage: (message: string | null) => void
  setSyncErrorMessage: (message: string | null) => void
  setSyncOverviewState: (state: ShowcaseSyncOverviewState) => void
  showSnackbar: (message: string) => void
  guardOfflineWriteOperation: (message?: string) => boolean
  registerMerchantPushDevice: (reason: string, force?: boolean) => Promise<void>
  unregisterMerchantPushDevice: (reason: string) => Promise<void>
  getPendingPushRoute: () => Route | null
  setPendingShowcasePushRoute: (route: Route | null) => void
  handlePushRoute: (route: Route) => Promise<void>
  consumePendingPushRouteAfterAuthRestore: () => Promise<void>
}

type ShowcaseAuthUiActionsInput = {
  closeToHome: () => void
  handleShowcaseBack: () => boolean
}

export function useShowcaseAuthState<Route extends { openAs?: string | null }>(input: AuthStateInput<Route>) {
  const {
    storeId,
    repository,
    clearMerchantChatCache,
    defaultUiState,
    screen,
    setScreen,
    setPreviousScreen,
    setStatusMessage,
    setSyncErrorMessage,
    setSyncOverviewState,
    showSnackbar,
    guardOfflineWriteOperation,
    registerMerchantPushDevice,
    unregisterMerchantPushDevice,
    getPendingPushRoute,
    setPendingShowcasePushRoute,
    handlePushRoute,
    consumePendingPushRouteAfterAuthRestore
  } = input

  const initialMerchantSessionRef = useRef<MerchantAuthSession | null>(null)
  const initialMerchantLoginNameRef = useRef<string>(readLastMerchantLoginName(storeId))

  const [merchantSession, setMerchantSession] = useState<MerchantAuthSession | null>(initialMerchantSessionRef.current)
  const [merchantBindings, setMerchantBindings] = useState<MerchantStoreMembership[]>([])
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false)

  const isAdminLoggedInRef = useRef(isAdminLoggedIn)
  const merchantSessionRef = useRef<MerchantAuthSession | null>(merchantSession)

  const [adminUsernameDraft, setAdminUsernameDraft] = useState(initialMerchantLoginNameRef.current || defaultUiState.adminUsernameDraft)
  const [adminPasswordDraft, setAdminPasswordDraft] = useState(defaultUiState.adminPasswordDraft)

  const [loginUsernameDraft, setLoginUsernameDraft] = useState(initialMerchantLoginNameRef.current || defaultUiState.loginUsernameDraft)
  const [loginPasswordDraft, setLoginPasswordDraft] = useState(defaultUiState.loginPasswordDraft)
  const [loginRememberMeDraft, setLoginRememberMeDraft] = useState(readRememberMe(storeId))
  const [loginError, setLoginError] = useState<string | null>(defaultUiState.loginError)
  const [isLoginLoading, setIsLoginLoading] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState<'signIn' | 'request' | 'update'>('signIn')
  const [recoveryConfirm, setRecoveryConfirm] = useState('')
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null)
  const recoveryInFlight = useRef(false)

  useEffect(() => {
    if (!isShowcasePasswordRecoveryPending()) return
    let active = true
    void openShowcasePasswordRecovery().then(result => {
      if (!active || result === 'none') return
      setScreen(ShowcaseScreens.Login)
      setLoginPasswordDraft('')
      setRecoveryConfirm('')
      setLoginError(result === 'invalid' ? 'Recovery link is invalid or expired. Please request another link.' : null)
      setRecoveryMode(result === 'ready' ? 'update' : 'request')
      if (result === 'invalid') void closeShowcasePasswordRecovery()
    })
    return () => { active = false }
  }, [storeId])

  function onRecoveryModeChange(mode: 'signIn' | 'request'): void {
    if (recoveryInFlight.current) return
    if (recoveryMode === 'update') void closeShowcasePasswordRecovery()
    setRecoveryMode(mode)
    setRecoveryConfirm('')
    setLoginPasswordDraft('')
    setLoginError(null)
    setRecoveryNotice(null)
  }

  async function submitRecovery(): Promise<void> {
    if (recoveryInFlight.current || guardOfflineWriteOperation()) return
    setLoginError(null)
    setRecoveryNotice(null)
    if (recoveryMode === 'request' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginUsernameDraft.trim())) {
      setLoginError('Enter a valid email address.')
      return
    }
    if (recoveryMode === 'update' && (loginPasswordDraft.trim().length === 0 ||
      loginPasswordDraft.length < 8 || loginPasswordDraft !== recoveryConfirm)) {
      setLoginError('Enter matching passwords of at least 8 characters.')
      return
    }
    recoveryInFlight.current = true
    setIsLoginLoading(true)
    try {
      if (recoveryMode === 'request') {
        const redirect = new URL('/pwa/' + encodeURIComponent(storeId), window.location.origin)
        redirect.searchParams.set('merchant_recovery', '1')
        await requestShowcasePasswordRecovery(loginUsernameDraft.trim(), redirect.toString())
        setRecoveryNotice('If an account exists, a recovery email will be sent.')
      } else if (recoveryMode === 'update') {
        await completeShowcasePasswordRecovery(loginPasswordDraft)
        try { await repository.signOutMerchant() } catch { /* Local cleanup continues. */ }
        clearPersistedMerchantSession(storeId, true)
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        setLoginPasswordDraft('')
        setRecoveryConfirm('')
        setRecoveryMode('signIn')
        setRecoveryNotice('Password updated. Please sign in again.')
      }
    } catch (error) {
      const status = Number((error as { status?: number })?.status || 0)
      setLoginError(status === 429 ? 'Too many attempts. Please try again later.' :
        recoveryMode === 'update' ? 'Unable to reset password. Request a new link if it has expired.' :
        'Unable to request recovery. Please try again.')
    } finally {
      recoveryInFlight.current = false
      setIsLoginLoading(false)
    }
  }

  const [changePasswordCurrentDraft, setChangePasswordCurrentDraft] = useState(defaultUiState.changePasswordCurrentDraft)
  const [changePasswordNewDraft, setChangePasswordNewDraft] = useState(defaultUiState.changePasswordNewDraft)
  const [changePasswordConfirmDraft, setChangePasswordConfirmDraft] = useState(defaultUiState.changePasswordConfirmDraft)
  const [changePasswordError, setChangePasswordError] = useState<string | null>(defaultUiState.changePasswordError)
  const [changePasswordSuccess, setChangePasswordSuccess] = useState<string | null>(defaultUiState.changePasswordSuccess)
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const passwordChangeInFlight = useRef(false)

  const merchantAuthRestoredRef = useRef(false)

  const lastMerchantSessionEnsureResultRef = useRef<'valid' | 'temporary_failed' | 'permission_failed' | 'expired' | null>(null)

  function syncAuthSnapshotRefs(): void {
    isAdminLoggedInRef.current = isAdminLoggedIn
    merchantSessionRef.current = merchantSession
  }

  function bindCurrentMerchantSession() {
    setCurrentStoreId(storeId)
    setStoreMerchantSessionFromAuthSession(merchantSession)
    bindMerchantSessionToRepository(repository)
  }

  function subscribeToMerchantAuthState() {
    const subscription = onShowcaseAuthStateChange((event, authSession) => {
      if (event === 'SIGNED_OUT') {
        removeStripeAccountStatus(stripeAccountStatusScope(storeId, merchantSessionRef.current?.authUserId || null))
        void clearMerchantChatCache()
        const preservedLoginName = getPreferredLoginNameForLoginScreen()

        clearStoreMerchantSession()
        bindMerchantSessionToRepository(repository)
        setStoreMerchantSessionFromAuthSession(null)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearStoredMerchantSession(storeId)
        setAdminUsernameDraft(preservedLoginName)
        setLoginUsernameDraft(preservedLoginName)
        setAdminPasswordDraft('')
        setLoginPasswordDraft('')
        setLoginError(null)
        setIsLoginLoading(false)
        return
      }

      if (event === 'SIGNED_IN' && authSession?.authUserId && merchantSessionRef.current?.authUserId &&
        merchantSessionRef.current.authUserId.toLowerCase() !== authSession.authUserId.toLowerCase()) {
        removeStripeAccountStatus(stripeAccountStatusScope(storeId, merchantSessionRef.current.authUserId))
        void clearMerchantChatCache()
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearPersistedMerchantSession(storeId, false)
        setLoginPasswordDraft('')
        setLoginError('Account changed. Please sign in again.')
        setScreen(ShowcaseScreens.Login)
        return
      }
      if (event !== 'TOKEN_REFRESHED' && event !== 'USER_UPDATED') {
        return
      }

      const currentSession = merchantSessionRef.current

      if (!currentSession?.authUserId || !authSession?.accessToken || !authSession.authUserId) {
        return
      }

      if (currentSession.authUserId.toLowerCase() !== authSession.authUserId.toLowerCase()) {
        const preservedLoginName = getPreferredLoginNameForLoginScreen()

        clearStoreMerchantSession()
        bindMerchantSessionToRepository(repository)
        setStoreMerchantSessionFromAuthSession(null)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearStoredMerchantSession(storeId)
        setAdminUsernameDraft(preservedLoginName)
        setLoginUsernameDraft(preservedLoginName)
        setAdminPasswordDraft('')
        setLoginPasswordDraft('')
        setLoginError('Session expired. Please sign in again.')
        setIsLoginLoading(false)
        return
      }

      const nextSession: MerchantAuthSession = {
        ...currentSession,
        accessToken: authSession.accessToken,
        refreshToken: null,
        authUserId: authSession.authUserId,
        loginName: authSession.email || currentSession.loginName,
        expiresAt: authSession.expiresAt || currentSession.expiresAt,
        storeId
      }

      writeMerchantSession(storeId, nextSession)
      setStoreMerchantSessionFromAuthSession(nextSession)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(nextSession)
    })

    return () => {
      subscription.unsubscribe()
    }
  }

  function observeMerchantResume() {
    if (!isBrowser()) return

    let refreshInFlight = false

    const canAttemptResumeRefresh = (): boolean => {
      return Boolean(
        isAdminLoggedIn ||
        merchantSessionRef.current?.accessToken ||
        readMerchantSession(storeId)?.accessToken ||
        readRememberMe(storeId)
      )
    }

    const runResumeRefresh = (): void => {
      if (refreshInFlight) return
      if (!canAttemptResumeRefresh()) return

      refreshInFlight = true

      void refreshMerchantSessionForPwaResume().finally(() => {
        refreshInFlight = false
      })
    }

    const handleOnline = (): void => {
      runResumeRefresh()
    }

    const handleLifecycle = (event: Event): void => {
      const detail = event instanceof CustomEvent
        ? event.detail as ShowcaseAppLifecycleDetail | null
        : null

      if (!detail || detail.phase !== 'foreground') return

      runResumeRefresh()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener(NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, handleLifecycle)

    runResumeRefresh()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener(NDJC_SHOWCASE_APP_LIFECYCLE_EVENT, handleLifecycle)
    }
  }

  function setMerchantSessionAndPersist(session: MerchantAuthSession | null, remember = loginRememberMeDraft): void {
    const scopedSession = session
      ? {
          ...session,
          storeId
        }
      : null

    setStoreMerchantSessionFromAuthSession(scopedSession)
    bindMerchantSessionToRepository(repository)
    setMerchantSession(scopedSession)
    setIsAdminLoggedIn(isMerchantLoggedInInStoreSession())
    persistMerchantSession(storeId, scopedSession, remember)
  }

  function applyRefreshedMerchantSession(session: MerchantAuthSession): void {
    setMerchantSessionAndPersist(session, readRememberMe(storeId))
    setSyncErrorMessage(null)
    setLoginError(null)
  }

  function buildMerchantSessionFromAuthSession(
    authSession: ShowcaseAuthSessionSnapshot,
    fallbackLoginName: string,
    fallbackExpiresAt = 0
  ): MerchantAuthSession {
    return {
      accessToken: authSession.accessToken,
      refreshToken: null,
      authUserId: authSession.authUserId,
      loginName: authSession.email || fallbackLoginName,
      expiresAt: authSession.expiresAt || fallbackExpiresAt,
      storeId
    }
  }

  function getPreferredLoginNameForLoginScreen(): string {
    const runtimeLoginName = String(loginUsernameDraft || '').trim()
    if (runtimeLoginName) return runtimeLoginName

    const adminLoginName = String(adminUsernameDraft || '').trim()
    if (adminLoginName) return adminLoginName

    const sessionLoginName = String(merchantSession?.loginName || '').trim()
    if (sessionLoginName) return sessionLoginName

    const initialLoginName = String(initialMerchantLoginNameRef.current || '').trim()
    if (initialLoginName) return initialLoginName

    return ''
  }

  function prepareLoginScreen(message: string | null = null): void {
    const preservedLoginName = getPreferredLoginNameForLoginScreen()

    setLoginUsernameDraft(preservedLoginName)
    setAdminUsernameDraft(preservedLoginName)
    setLoginPasswordDraft('')
    setAdminPasswordDraft('')
    setLoginError(message)
    setIsLoginLoading(false)
  }


  async function signInMerchant(loginNameInput?: string, passwordInput?: string): Promise<void> {
    const loginName = (typeof loginNameInput === 'string' ? loginNameInput : loginUsernameDraft).trim()
    const password = typeof passwordInput === 'string' ? passwordInput : loginPasswordDraft

    if (!loginName || !password) {
      setLoginError('Please enter account and password.')
      return
    }

    if (guardOfflineWriteOperation()) {
      setLoginError('You are offline. Please reconnect and try again.')
      return
    }

    setIsLoginLoading(true)
    setLoginError(null)

    try {
      configureShowcaseMerchantPersistence(loginRememberMeDraft)
      const session = await repository.signInMerchant({
        loginName,
        password
      })

      if (!session) {
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearPersistedMerchantSession(storeId, false)
        setLoginError(merchantSignInFailureMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(session)
      bindMerchantSessionToRepository(repository)

      const binding = await repository.fetchMerchantBindingForStoreAndAuthUser(storeId, session.authUserId)

      if (!binding || !binding.authUserId || binding.authUserId.toLowerCase() !== session.authUserId.toLowerCase()) {
        const message = merchantBindingFailureMessage()

        await repository.signOutMerchant()
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearPersistedMerchantSession(storeId, false)
        setLoginError(message)
        return
      }

      const effectiveLoginName = binding.loginName?.trim() || session.loginName
      const effectiveSession: MerchantAuthSession = {
        ...session,
        loginName: effectiveLoginName,
        storeId
      }
      const routeAfterLogin = getPendingPushRoute()

      await setMerchantPushAccess(storeId, 'enable')
      writeMerchantSession(storeId, effectiveSession)
      setMerchantSessionAndPersist(effectiveSession, loginRememberMeDraft)
      setMerchantBindings([binding])
      setAdminUsernameDraft(effectiveLoginName)
      setAdminPasswordDraft('')
      setLoginUsernameDraft(effectiveLoginName)
      setLoginPasswordDraft('')
      setLoginError(null)
      setSyncErrorMessage(null)
      setStatusMessage(null)
      setSyncOverviewState(SyncOverviewStates.Idle)
      setPreviousScreen(screen)
      setScreen('Admin')
      showSnackbar('Signed in.')

      void registerMerchantPushDevice('merchant-sign-in-success', true)

      if (routeAfterLogin && String(routeAfterLogin.openAs || '').trim().toLowerCase() === 'merchant') {
        setPendingShowcasePushRoute(null)
        await handlePushRoute(routeAfterLogin)
      }
    } catch (error) {
      setStoreMerchantSessionFromAuthSession(null)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(null)
      setMerchantBindings([])
      setIsAdminLoggedIn(false)
      clearPersistedMerchantSession(storeId, false)
      setLoginError(merchantUnexpectedSignInFailureMessage(error))
    } finally {
      setIsLoginLoading(false)
    }
  }

  async function signOutMerchant(): Promise<void> {
    removeStripeAccountStatus(stripeAccountStatusScope(storeId, merchantSessionRef.current?.authUserId || null))
    await disableMerchantPushAccess(storeId)
    try { await clearMerchantChatCache() } catch { /* Continue clearing the local session. */ }
    const preservedLoginName = getPreferredLoginNameForLoginScreen()

    try {
      try { await unregisterMerchantPushDevice('merchant-sign-out') } catch { /* Continue signing out. */ }
      await repository.signOutMerchant()
    } finally {
      setStoreMerchantSessionFromAuthSession(null)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(null)
      setMerchantBindings([])
      setIsAdminLoggedIn(false)

      clearPersistedMerchantSession(storeId, true)
      writeRememberMe(storeId, false)

      setAdminUsernameDraft(preservedLoginName)
      setAdminPasswordDraft('')
      setLoginUsernameDraft(preservedLoginName)
      setLoginPasswordDraft('')
      setLoginRememberMeDraft(false)
      setLoginError(null)
      setIsLoginLoading(false)

      setChangePasswordCurrentDraft('')
      setChangePasswordNewDraft('')
      setChangePasswordConfirmDraft('')
      setChangePasswordError(null)
      setChangePasswordSuccess(null)
      setIsChangingPassword(false)

      setStatusMessage(null)
      setPreviousScreen(screen)
      setScreen(ShowcaseScreens.Login)
    }
  }

  async function updateMerchantPassword(): Promise<void> {
    if (passwordChangeInFlight.current) return
    const current = changePasswordCurrentDraft
    const next = changePasswordNewDraft
    const confirm = changePasswordConfirmDraft
    const loginName = merchantSession?.loginName?.trim()
    const authUserId = merchantSession?.authUserId

    if (!loginName || !authUserId) {
      setChangePasswordError('Merchant session is missing.')
      return
    }

    const validationError = validateShowcasePasswordChange(current, next, confirm)
    if (validationError) {
      setChangePasswordError(validationError)
      return
    }

    if (guardOfflineWriteOperation()) {
      setChangePasswordError('You are offline. Please reconnect and try again.')
      setChangePasswordSuccess(null)
      return
    }

    passwordChangeInFlight.current = true
    setIsChangingPassword(true)
    setChangePasswordError(null)
    setChangePasswordSuccess(null)

    try {
      const verification = await repository.verifyMerchantCurrentPassword({
        email: loginName,
        password: current,
        authUserId
      })

      if (verification !== 'verified') {
        setChangePasswordError(verification === 'incorrect'
          ? 'Current password is incorrect.'
          : verification === 'identity_mismatch'
            ? 'Account identity changed. Please sign in again.'
            : 'Unable to verify your password. Please try again.')
        return
      }

      const result = await repository.updateMerchantPassword({
        newPassword: next,
        currentPassword: current,
        authUserId
      })

      if (result === 'session_expired') {
        try { await signOutMerchant() } catch { /* Local state is cleared in finally. */ }
        setLoginError('Session expired. Please sign in again.')
        return
      }
      if (result === 'unconfirmed') {
        try { await signOutMerchant() } catch { /* Local state is cleared in finally. */ }
        setLoginError('Unable to confirm password update. Please sign in again.')
        return
      }
      if (result !== 'updated') {
        setChangePasswordError('Password update failed.')
        return
      }

      await disableMerchantPushAccess(storeId)
      try {
        await unregisterMerchantPushDevice('merchant-password-updated')
      } catch {
      }

      try {
        await repository.signOutMerchant()
      } catch {
      }

      setStoreMerchantSessionFromAuthSession(null)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(null)
      setMerchantBindings([])
      setIsAdminLoggedIn(false)

      clearPersistedMerchantSession(storeId, true)
      writeRememberMe(storeId, false)

      setAdminUsernameDraft(loginName)
      setAdminPasswordDraft('')
      setLoginUsernameDraft(loginName)
      setLoginPasswordDraft('')
      setLoginRememberMeDraft(false)
      setLoginError('Password updated. Please sign in again.')
      setIsLoginLoading(false)

      setChangePasswordCurrentDraft('')
      setChangePasswordNewDraft('')
      setChangePasswordConfirmDraft('')
      setChangePasswordError(null)
      setChangePasswordSuccess(null)

      setStatusMessage(null)
      setPreviousScreen(ShowcaseScreens.ChangePassword)
      setScreen(ShowcaseScreens.Login)
      showSnackbar('Password updated. Please sign in again.')
    } catch {
      setChangePasswordError('Password update failed.')
    } finally {
      passwordChangeInFlight.current = false
      setIsChangingPassword(false)
    }
  }

  async function updateMerchantLoginName(): Promise<void> {
    const nextLoginName = adminUsernameDraft.trim()
    if (!nextLoginName) {
      showSnackbar('Login name is required.')
      return
    }

    if (guardOfflineWriteOperation()) {
      return
    }

    const ok = await repository.updateMerchantLoginName({
      newLoginName: nextLoginName
    })

    if (!ok) {
      showSnackbar('Login name update failed.')
      return
    }

    setMerchantSession(current => {
      const next = updateMerchantLoginNameInSession(current, nextLoginName)
      if (!next) return current

      const scopedNext = {
        ...next,
        storeId
      }

      updateMerchantLoginNameInStoreSession(nextLoginName)
      writeMerchantSession(storeId, scopedNext)
      setStoreMerchantSessionFromAuthSession(scopedNext)
      bindMerchantSessionToRepository(repository)
      return next
    })
    setLoginUsernameDraft(nextLoginName)
    showSnackbar('Login name updated.')
  }

  async function adminLogout(): Promise<void> {
    await signOutMerchant()
  }

  async function loadAdminCredentials(): Promise<void> {
    merchantAuthRestoredRef.current = false

    try {
      if (isShowcasePasswordRecoveryPending()) return
      const cachedLoginName = readLastMerchantLoginName(storeId)
      const shouldRestoreMerchantForStore = readRememberMe(storeId)
      const storedSession = restoreMerchantSessionFromStorage(storeId)

      if (cachedLoginName) {
        setAdminUsernameDraft(cachedLoginName)
        setLoginUsernameDraft(cachedLoginName)
      }

      if (!shouldRestoreMerchantForStore) {
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        setLoginRememberMeDraft(false)
        return
      }

      let authSession: Awaited<ReturnType<typeof restoreShowcaseAuthSession>> | null = null

      try {
        authSession = await restoreShowcaseAuthSession()
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error || '')
        const status = typeof error === 'object' && error && 'status' in error
          ? Number((error as { status?: number | null }).status || 0)
          : 0

        if (
          storedSession?.accessToken &&
          storedSession.authUserId &&
          isTemporaryMerchantRefreshFailure(status, message)
        ) {
          handleTemporaryMerchantRefreshFailure(storedSession)
          return
        }

        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        return
      }

      if (!authSession?.accessToken || !authSession.authUserId) {
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        return
      }

      if (
        storedSession?.authUserId &&
        storedSession.authUserId.toLowerCase() !== authSession.authUserId.toLowerCase()
      ) {
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearPersistedMerchantSession(storeId, false)
        return
      }

      const sourceSession = buildMerchantSessionFromAuthSession(
        authSession,
        storedSession?.loginName || cachedLoginName,
        storedSession?.expiresAt || 0
      )

      setStoreMerchantSessionFromAuthSession(sourceSession)
      bindMerchantSessionToRepository(repository)

      const binding = await repository.fetchMerchantBindingForStoreAndAuthUser(storeId, sourceSession.authUserId)

      if (!binding || !binding.authUserId || binding.authUserId.toLowerCase() !== sourceSession.authUserId.toLowerCase()) {
        setStoreMerchantSessionFromAuthSession(null)
        bindMerchantSessionToRepository(repository)
        setMerchantSession(null)
        setMerchantBindings([])
        setIsAdminLoggedIn(false)
        clearPersistedMerchantSession(storeId, false)
        return
      }

      const effectiveLoginName = binding.loginName?.trim() || sourceSession.loginName
      const effectiveSession: MerchantAuthSession = {
        ...sourceSession,
        loginName: effectiveLoginName,
        storeId
      }

      await setMerchantPushAccess(storeId, 'enable')
      writeMerchantSession(storeId, effectiveSession)
      setStoreMerchantSessionFromAuthSession(effectiveSession)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(effectiveSession)
      setMerchantBindings([binding])
      setIsAdminLoggedIn(true)
      setAdminUsernameDraft(effectiveLoginName)
      setLoginUsernameDraft(effectiveLoginName)
      setLoginRememberMeDraft(true)

      window.setTimeout(() => {
        void registerMerchantPushDevice('merchant-session-restored', true)
      }, 0)
    } finally {
      merchantAuthRestoredRef.current = true

      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          void consumePendingPushRouteAfterAuthRestore()
        }, 0)
      }
    }
  }

  async function saveAdminCredentialsFromDraft(): Promise<void> {
    await updateMerchantLoginName()
  }

  async function setAdminCredentials(usernameInput: string, passwordInput: string): Promise<void> {
    const username = usernameInput.trim()
    const password = passwordInput

    setAdminUsernameDraft(username)
    setAdminPasswordDraft(password)
    setLoginUsernameDraft(username)
    setLoginPasswordDraft(password)

    if (!username) {
      showSnackbar('Login name is required.')
      return
    }

    if (merchantSession?.accessToken) {
      await saveAdminCredentialsFromDraft()
      return
    }

    await tryAdminLogin(username, password)
  }

  async function validateRestoredMerchantSession(sessionInput: MerchantAuthSession | null): Promise<boolean> {
    if (!sessionInput?.accessToken || !sessionInput.authUserId) return false

    setStoreMerchantSessionFromAuthSession(sessionInput)
    bindMerchantSessionToRepository(repository)

    const binding = await repository.fetchMerchantBindingForStoreAndAuthUser(storeId, sessionInput.authUserId)
    if (!binding) {
      setSyncErrorMessage('Merchant binding check failed. Please try again.')
      setSyncOverviewState(SyncOverviewStates.Failed)
      return false
    }

    setMerchantBindings([binding])
    applyRefreshedMerchantSession(sessionInput)
    setAdminUsernameDraft(sessionInput.loginName)
    setLoginUsernameDraft(sessionInput.loginName)
    return true
  }

  type MerchantSessionEnsureResult =
    | {
        type: 'valid'
        session: MerchantAuthSession
      }
    | {
        type: 'temporary_failed'
        session: MerchantAuthSession
      }
    | {
        type: 'permission_failed'
      }
    | {
        type: 'expired'
      }

  async function ensureMerchantSessionLoadedForCloud(): Promise<MerchantSessionEnsureResult> {
    ndjcTrace('ENTER ensureMerchantSessionLoadedForCloud', {
      screen,
      isAdminLoggedIn,
      hasReactSession: Boolean(merchantSession?.accessToken),
      hasStoredSession: false,
      storeId
    })

    restoreMerchantSessionFromStorage(storeId)

    if (!readRememberMe(storeId) && !merchantSession?.accessToken) {
      return {
        type: 'expired'
      }
    }

    const storedSession = merchantSession?.accessToken
      ? merchantSession
      : readMerchantSession(storeId)

    let authSession: Awaited<ReturnType<typeof getFreshShowcaseAuthSession>> | null = null

    try {
      authSession = await restoreShowcaseAuthSession()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || '')
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: number | null }).status || 0)
        : 0

      ndjcTrace('ensureMerchantSessionLoadedForCloud failed to refresh SDK session', {
        screen,
        isAdminLoggedIn,
        message,
        status
      })

      if (
        storedSession?.accessToken &&
        storedSession.authUserId &&
        isTemporaryMerchantRefreshFailure(status, message)
      ) {
        handleTemporaryMerchantRefreshFailure(storedSession)

        return {
          type: 'temporary_failed',
          session: storedSession
        }
      }

      return {
        type: 'expired'
      }
    }

    if (!authSession?.accessToken || !authSession.authUserId) {
      ndjcTrace('EXIT ensureMerchantSessionLoadedForCloud no SDK auth session', {
        screen,
        isAdminLoggedIn
      })

      return {
        type: 'expired'
      }
    }

    const sourceSession: MerchantAuthSession = {
      accessToken: authSession.accessToken,
      refreshToken: null,
      authUserId: authSession.authUserId,
      loginName: authSession.email || storedSession?.loginName || loginUsernameDraft || adminUsernameDraft || '',
      expiresAt: authSession.expiresAt || storedSession?.expiresAt || 0
    }

    setStoreMerchantSessionFromAuthSession(sourceSession)
    bindMerchantSessionToRepository(repository)

    const binding = await repository.fetchMerchantBindingForStoreAndAuthUser(storeId, sourceSession.authUserId)

    if (!binding || !binding.authUserId || binding.authUserId.toLowerCase() !== sourceSession.authUserId.toLowerCase()) {
      const message = merchantBindingFailureMessage()

      ndjcTrace('ensureMerchantSessionLoadedForCloud binding failed', {
        screen,
        isAdminLoggedIn,
        authUserId: sourceSession.authUserId,
        bindingCode: repository.lastMerchantBindingCode,
        bindingBody: repository.lastMerchantBindingBody,
        message
      })

      setSyncOverviewState(SyncOverviewStates.Failed)
      setSyncErrorMessage(message)
      setStatusMessage(message)

      if (repository.lastMerchantBindingCode === 401) {
        return {
          type: 'expired'
        }
      }

      return {
        type: 'permission_failed'
      }
    }

    const effectiveLoginName = binding.loginName?.trim() || sourceSession.loginName
    const effectiveSession: MerchantAuthSession = {
      ...sourceSession,
      loginName: effectiveLoginName
    }

    setMerchantBindings([binding])
    applyRefreshedMerchantSession(effectiveSession)
    setAdminUsernameDraft(effectiveLoginName)
    setLoginUsernameDraft(effectiveLoginName)

    ndjcTrace('EXIT ensureMerchantSessionLoadedForCloud valid SDK-backed session', {
      screen,
      isAdminLoggedIn,
      authUserId: effectiveSession.authUserId,
      expiresAt: effectiveSession.expiresAt
    })

    return {
      type: 'valid',
      session: effectiveSession
    }
  }

  async function ensureValidMerchantSessionLoadedForCloud(): Promise<MerchantAuthSession | null> {
    const result = await ensureMerchantSessionLoadedForCloud()
    lastMerchantSessionEnsureResultRef.current = result.type

    if (result.type === 'valid') {
      return result.session
    }

    return null
  }

  function merchantSessionEnsureFailureMessage(): string {
    if (lastMerchantSessionEnsureResultRef.current === 'temporary_failed') {
      return 'Cloud sync failed. Please check your connection and try again.'
    }

    if (lastMerchantSessionEnsureResultRef.current === 'permission_failed') {
      return merchantBindingFailureMessage()
    }

    return 'Session expired. Please sign in again.'
  }

  function merchantSessionEnsureSnackbarMessage(): string {
    if (lastMerchantSessionEnsureResultRef.current === 'temporary_failed') {
      return 'Cloud sync failed. Please check your connection and try again.'
    }

    if (lastMerchantSessionEnsureResultRef.current === 'permission_failed') {
      return merchantBindingFailureMessage()
    }

    return 'Please sign in again.'
  }

  function repositoryErrorText(bodyInput: string | null | undefined): string {
    const body = String(bodyInput || '').trim()
    if (!body) return ''

    try {
      const parsed = JSON.parse(body) as Record<string, unknown>
      const error = String(parsed.error || '').trim()
      const message = String(parsed.message || '').trim()
      const msg = String(parsed.msg || '').trim()
      const details = String(parsed.details || '').trim()
      return error || message || msg || details || body
    } catch {
      return body
    }
  }

  function isNetworkFailureCode(codeInput: number | null | undefined): boolean {
    const code = codeInput || 0
    return code === 0 || code === 408 || code === 409 || code === 425 || code === 429 || code >= 500
  }

  function merchantSignInFailureMessage(): string {
    const code = repository.lastMerchantAuthCode
    const body = repository.lastMerchantAuthBody
    const detail = repositoryErrorText(body).toLowerCase()

    if (code === 429) return 'Too many sign-in attempts. Please try again later.'

    if (isNetworkFailureCode(code)) {
      if (
        detail.includes('supabase url is missing') ||
        detail.includes('supabase anon key is missing') ||
        detail.includes('missing_supabase_url') ||
        detail.includes('missing_supabase_anon_key')
      ) {
        return 'Cloud auth is not configured. Please check Supabase URL and anon key.'
      }

      return 'Network error. Please check your connection and try again.'
    }

    if (code === 400 || code === 401 || code === 403) {
      return 'Invalid account or password.'
    }

    return 'Sign in failed. Please try again.'
  }

  function merchantBindingFailureMessage(): string {
    const code = repository.lastMerchantBindingCode
    const body = repository.lastMerchantBindingBody
    const detail = repositoryErrorText(body).toLowerCase()

    if (code === 404 || detail.includes('not bound') || detail.includes('no rows') || detail.includes('0 rows')) {
      return 'This account is not bound to current store.'
    }

    if (code === 401) {
      return 'Session expired. Please sign in again.'
    }

    if (code === 403) {
      return 'Permission denied for current store.'
    }

    if (isNetworkFailureCode(code)) {
      return 'Network error. Please check your connection and try again.'
    }

    return 'This account is not bound to current store.'
  }

  function merchantUnexpectedSignInFailureMessage(errorInput: unknown): string {
    const message = errorInput instanceof Error ? errorInput.message : String(errorInput || '')

    if (!message.trim()) {
      return 'Sign in failed. Please try again.'
    }

    const lower = message.toLowerCase()

    if (
      lower.includes('failed to fetch') ||
      lower.includes('network error') ||
      lower.includes('networkerror') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('offline')
    ) {
      return 'Network error. Please check your connection and try again.'
    }

    return 'Sign in failed. Please try again.'
  }

  function isRecoverableMerchantAuthErrorMessage(messageInput: string): boolean {
    const lower = messageInput.toLowerCase()

    if (
      lower.includes('permission denied') ||
      lower.includes('row level security') ||
      lower.includes('rls') ||
      lower.includes('not bound') ||
      lower.includes('store not bound') ||
      lower.includes('merchant binding missing') ||
      lower.includes('forbidden') ||
      lower.includes('403')
    ) {
      return false
    }

    return lower.includes('jwt expired') ||
      lower.includes('jwt is expired') ||
      lower.includes('invalid jwt') ||
      lower.includes('expired jwt') ||
      lower.includes('"exp" claim timestamp check failed') ||
      lower.includes('exp claim timestamp check failed') ||
      lower.includes('access token expired') ||
      lower.includes('token expired') ||
      lower.includes('unauthorized') ||
      lower.includes('not authenticated') ||
      lower.includes('missing access token') ||
      lower.includes('missing auth session') ||
      lower.includes('401')
  }

  function isUnrecoverableMerchantRefreshErrorMessage(messageInput: string): boolean {
    const lower = messageInput.toLowerCase()

    return lower.includes('invalid_grant') ||
      lower.includes('refresh token not found') ||
      lower.includes('invalid refresh token') ||
      lower.includes('refresh token expired') ||
      lower.includes('session not found') ||
      lower.includes('session_not_found') ||
      lower.includes('user not found') ||
      lower.includes('no refresh token') ||
      lower.includes('missing refresh token')
  }

  function isTemporaryMerchantRefreshFailure(
    codeInput: number | null | undefined,
    bodyInput: string | null | undefined
  ): boolean {
    const code = codeInput || 0
    const lower = String(bodyInput || '').toLowerCase()

    if (isUnrecoverableMerchantRefreshErrorMessage(lower)) {
      return false
    }

    if (code === 0) {
      return true
    }

    if (code === 408 || code === 409 || code === 425 || code === 429) {
      return true
    }

    if (code >= 500 && code <= 599) {
      return true
    }

    return lower.includes('failed to fetch') ||
      lower.includes('network error') ||
      lower.includes('networkerror') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('abort') ||
      lower.includes('aborted') ||
      lower.includes('offline') ||
      lower.includes('temporarily unavailable') ||
      lower.includes('service unavailable') ||
      lower.includes('gateway timeout')
  }

  type MerchantForceRefreshResult = 'refreshed' | 'expired' | 'temporary_failed' | 'unknown_failed'

  function handleTemporaryMerchantRefreshFailure(sourceSession: MerchantAuthSession): void {
    const refreshCode = repository.lastMerchantAuthCode
    const refreshBody = repository.lastMerchantAuthBody
    const syncMessage = 'Cloud sync failed. Please check your connection and try again.'

    ndjcTrace('handleTemporaryMerchantRefreshFailure keep merchant session', {
      screen,
      isAdminLoggedIn,
      authUserId: sourceSession.authUserId,
      expiresAt: sourceSession.expiresAt,
      refreshCode,
      refreshBody
    })

    setStoreMerchantSessionFromAuthSession(sourceSession)
    bindMerchantSessionToRepository(repository)
    setSyncOverviewState(SyncOverviewStates.Failed)
    setSyncErrorMessage(syncMessage)
    setStatusMessage(syncMessage)
    showSnackbar(syncMessage)
  }

  async function tryReloadSdkMerchantSessionForAuthError(): Promise<MerchantForceRefreshResult> {
    restoreMerchantSessionFromStorage(storeId)

    const sourceSession = merchantSession?.accessToken
      ? merchantSession
      : readMerchantSession(storeId)

    try {
      const authSession = await restoreShowcaseAuthSession()

      if (!authSession?.accessToken || !authSession.authUserId) {
        return 'expired'
      }

      if (
        sourceSession?.authUserId &&
        sourceSession.authUserId.toLowerCase() !== authSession.authUserId.toLowerCase()
      ) {
        return 'expired'
      }

      const nextSession: MerchantAuthSession = {
        accessToken: authSession.accessToken,
        refreshToken: null,
        authUserId: authSession.authUserId,
        loginName: authSession.email || sourceSession?.loginName || loginUsernameDraft || adminUsernameDraft || '',
        expiresAt: authSession.expiresAt || sourceSession?.expiresAt || 0
      }

      applyRefreshedMerchantSession(nextSession)
      return 'refreshed'
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || '')
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: number | null }).status || 0)
        : 0

      if (sourceSession?.accessToken && isTemporaryMerchantRefreshFailure(status, message)) {
        handleTemporaryMerchantRefreshFailure(sourceSession)
        return 'temporary_failed'
      }

      return 'expired'
    }
  }
  async function refreshMerchantSessionForPwaResume(): Promise<void> {
    if (!isBrowser()) return

    const currentSession = merchantSessionRef.current
    const storedSession = readMerchantSession(storeId)
    const sourceSession = currentSession?.accessToken
      ? currentSession
      : storedSession

    if (!sourceSession?.accessToken && !readRememberMe(storeId) && !isMerchantLoggedInInStoreSession()) {
      return
    }

    try {
      const authSession = await restoreShowcaseAuthSession()

      if (!authSession?.accessToken || !authSession.authUserId) {
        await handleMerchantSessionExpired()
        return
      }

      if (
        sourceSession?.authUserId &&
        sourceSession.authUserId.toLowerCase() !== authSession.authUserId.toLowerCase()
      ) {
        await handleMerchantSessionExpired()
        return
      }

      const nextSession = buildMerchantSessionFromAuthSession(
        authSession,
        sourceSession?.loginName || loginUsernameDraft || adminUsernameDraft || '',
        sourceSession?.expiresAt || 0
      )

      applyRefreshedMerchantSession(nextSession)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || '')
      const status = typeof error === 'object' && error && 'status' in error
        ? Number((error as { status?: number | null }).status || 0)
        : 0

      if (isUnrecoverableMerchantRefreshErrorMessage(message)) {
        await handleMerchantSessionExpired()
        return
      }

      if (sourceSession?.accessToken && isTemporaryMerchantRefreshFailure(status, message)) {
        handleTemporaryMerchantRefreshFailure(sourceSession)

        ndjcTrace('refreshMerchantSessionForPwaResume temporary failure', {
          screen,
          isAdminLoggedIn,
          status,
          message
        })

        return
      }

      await handleMerchantSessionExpired()
    }
  }
  async function handleMerchantAuthExpiredIfNeeded(errorInput?: unknown): Promise<boolean> {
    const message = errorInput instanceof Error ? errorInput.message : String(errorInput || '')

    ndjcTrace('ENTER handleMerchantAuthExpiredIfNeeded', {
      screen,
      isAdminLoggedIn,
      message
    })

    if (isUnrecoverableMerchantRefreshErrorMessage(message)) {
      ndjcTrace('handleMerchantAuthExpiredIfNeeded unrecoverable refresh error', {
        message
      })

      await handleMerchantSessionExpired()
      return true
    }

    if (!isRecoverableMerchantAuthErrorMessage(message)) {
      ndjcTrace('handleMerchantAuthExpiredIfNeeded not auth error', {
        message
      })

      return false
    }

    const refreshResult = await tryReloadSdkMerchantSessionForAuthError()

    ndjcTrace('handleMerchantAuthExpiredIfNeeded force refresh result', {
      refreshResult,
      message,
      refreshCode: repository.lastMerchantAuthCode,
      refreshBody: repository.lastMerchantAuthBody
    })

    if (refreshResult === 'refreshed') {
      return true
    }

    if (refreshResult === 'temporary_failed') {
      return true
    }

    if (refreshResult === 'expired') {
      await handleMerchantSessionExpired()
      return true
    }

    return false
  }

  async function retryMerchantCloudOperationAfterAuthRefresh<T>(input: {
    errorInput: unknown
    operation: () => Promise<T>
    isSuccess: (value: T) => boolean
  }): Promise<{
    status: 'not_auth_error' | 'handled_without_retry' | 'retried_success' | 'retried_failed'
    value: T | null
  }> {
    const message = input.errorInput instanceof Error
      ? input.errorInput.message
      : String(input.errorInput || '')

    if (isUnrecoverableMerchantRefreshErrorMessage(message)) {
      await handleMerchantSessionExpired()

      return {
        status: 'handled_without_retry',
        value: null
      }
    }

    if (!isRecoverableMerchantAuthErrorMessage(message)) {
      return {
        status: 'not_auth_error',
        value: null
      }
    }

    const refreshResult = await tryReloadSdkMerchantSessionForAuthError()

    ndjcTrace('retryMerchantCloudOperationAfterAuthRefresh force refresh result', {
      refreshResult,
      message,
      refreshCode: repository.lastMerchantAuthCode,
      refreshBody: repository.lastMerchantAuthBody
    })

    if (refreshResult === 'refreshed') {
      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        return {
          status: 'handled_without_retry',
          value: null
        }
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      const retryValue = await input.operation()

      return {
        status: input.isSuccess(retryValue) ? 'retried_success' : 'retried_failed',
        value: retryValue
      }
    }

    if (refreshResult === 'temporary_failed') {
      return {
        status: 'handled_without_retry',
        value: null
      }
    }

    if (refreshResult === 'expired') {
      await handleMerchantSessionExpired()

      return {
        status: 'handled_without_retry',
        value: null
      }
    }

    return {
      status: 'not_auth_error',
      value: null
    }
  }

  async function handleMerchantSessionExpired(): Promise<void> {
    ndjcTrace('ENTER handleMerchantSessionExpired', {
      screen,
      isAdminLoggedIn,
      hasMerchantSession: Boolean(merchantSession?.accessToken),
      stack: new Error('handleMerchantSessionExpired stack').stack || ''
    })

    const message = 'Session expired. Please sign in again.'
    const preservedLoginName = getPreferredLoginNameForLoginScreen()

    clearStoreMerchantSession()
    bindMerchantSessionToRepository(repository)
    setStoreMerchantSessionFromAuthSession(null)
    setMerchantSession(null)
    setIsAdminLoggedIn(false)
    setMerchantBindings([])
    clearStoredMerchantSession(storeId)
    setLoginUsernameDraft(preservedLoginName)
    setAdminUsernameDraft(preservedLoginName)
    setLoginPasswordDraft('')
    setAdminPasswordDraft('')
    setLoginRememberMeDraft(false)
    setLoginError(message)
    setIsLoginLoading(false)
    setChangePasswordCurrentDraft('')
    setChangePasswordNewDraft('')
    setChangePasswordConfirmDraft('')
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
    setIsChangingPassword(false)
    setSyncErrorMessage(message)
    setSyncOverviewState(SyncOverviewStates.Failed)
    setStatusMessage(message)
    setPreviousScreen(screen)
    setScreen(ShowcaseScreens.Login)
    showSnackbar(message)
  }

  async function handleMerchantSessionExpiredIfRefreshUnrecoverable(): Promise<void> {
    await handleMerchantSessionExpired()
  }

  async function handleMerchantDeleteExpiredIfNeeded(errorInput?: unknown): Promise<boolean> {
    return handleMerchantAuthExpiredIfNeeded(errorInput)
  }

  async function handleMerchantDishImageUploadExpiredIfNeeded(errorInput?: unknown): Promise<boolean> {
    return handleMerchantAuthExpiredIfNeeded(errorInput)
  }

  async function handleMerchantStoreImageUploadExpiredIfNeeded(errorInput?: unknown): Promise<boolean> {
    return handleMerchantAuthExpiredIfNeeded(errorInput)
  }

  function onAdminPasswordDraftChange(value: string): void {
    setAdminPasswordDraft(value)
  }

  function onAdminUsernameDraftChange(value: string): void {
    setAdminUsernameDraft(value)
  }

  function onChangePasswordConfirmDraftChange(value: string): void {
    setChangePasswordConfirmDraft(value)
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
  }

  function onChangePasswordCurrentDraftChange(value: string): void {
    setChangePasswordCurrentDraft(value)
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
  }

  function onChangePasswordNewDraftChange(value: string): void {
    setChangePasswordNewDraft(value)
    setChangePasswordError(null)
    setChangePasswordSuccess(null)
  }

  async function submitChangePassword(): Promise<void> {
    await updateMerchantPassword()
  }

  function onLoginUsernameDraftChange(value: string): void {
    setLoginUsernameDraft(value)
    setLoginError(null)
  }

  function onLoginPasswordDraftChange(value: string): void {
    setLoginPasswordDraft(value)
    setLoginError(null)
  }

  function setLoginRememberMe(value: boolean): void {
    setLoginRememberMeDraft(value)
    writeRememberMe(storeId, value)

    if (!value) {
      clearPersistedMerchantSession(storeId, false)
      setStoreMerchantSessionFromAuthSession(null)
      bindMerchantSessionToRepository(repository)
      setMerchantSession(null)
      setMerchantBindings([])
      setIsAdminLoggedIn(false)
    }
  }

  function canLogin(): boolean {
    return Boolean(loginUsernameDraft.trim() && loginPasswordDraft) && !isLoginLoading
  }

  async function tryAdminLogin(username?: string, password?: string): Promise<void> {
    const nextUsername = typeof username === 'string' ? username : loginUsernameDraft
    const nextPassword = typeof password === 'string' ? password : loginPasswordDraft

    setLoginUsernameDraft(nextUsername)
    setLoginPasswordDraft(nextPassword)

    if (!nextUsername.trim() || !nextPassword) {
      setLoginError('Please enter account and password.')
      return
    }

    await signInMerchant(nextUsername, nextPassword)
  }

  function buildShowcaseAuthUiActions(input: ShowcaseAuthUiActionsInput) {
    const {
      closeToHome,
      handleShowcaseBack,
    } = input

    const loginActions: ShowcaseLoginActions = {
      onUsernameDraftChange: onLoginUsernameDraftChange,

      onPasswordDraftChange: onLoginPasswordDraftChange,

      onRememberMeChange: setLoginRememberMe,

      onLogin: (username, password) => {
        void tryAdminLogin(username, password)
      },

      onBackToHome: () => {
        if (recoveryMode !== 'signIn') onRecoveryModeChange('signIn')
        closeToHome()
      },
      onRecoveryModeChange,
      onRecoveryConfirmChange: setRecoveryConfirm,
      onRecoverySubmit: () => { void submitRecovery() }
    }

    const changePasswordActions: ShowcaseChangePasswordActions = {
      onBackToHome: () => {
        if (isChangingPassword) return
        setChangePasswordCurrentDraft('')
        setChangePasswordNewDraft('')
        setChangePasswordConfirmDraft('')
        setChangePasswordError(null)
        setChangePasswordSuccess(null)
        closeToHome()
      },

      onBack: handleShowcaseBack,

      onCurrentChange: onChangePasswordCurrentDraftChange,

      onNextChange: onChangePasswordNewDraftChange,

      onConfirmChange: onChangePasswordConfirmDraftChange,

      onSubmit: () => {
        void submitChangePassword()
      }
    }

    return { loginActions, changePasswordActions }
  }

  return {
    buildShowcaseAuthUiActions,
    merchantSession,
    merchantBindings,
    setMerchantBindings,
    isAdminLoggedIn,
    isAdminLoggedInRef,
    adminUsernameDraft,
    adminPasswordDraft,
    loginUsernameDraft,
    loginPasswordDraft,
    loginRememberMeDraft,
    recoveryMode, recoveryConfirm, recoveryNotice,
    loginError,
    setLoginError,
    isLoginLoading,
    changePasswordCurrentDraft,
    setChangePasswordCurrentDraft,
    changePasswordNewDraft,
    setChangePasswordNewDraft,
    changePasswordConfirmDraft,
    setChangePasswordConfirmDraft,
    changePasswordError,
    setChangePasswordError,
    changePasswordSuccess,
    setChangePasswordSuccess,
    isChangingPassword,
    setIsChangingPassword,
    merchantAuthRestoredRef,
    prepareLoginScreen,
    updateMerchantLoginName,
    adminLogout,
    loadAdminCredentials,
    saveAdminCredentialsFromDraft,
    setAdminCredentials,
    validateRestoredMerchantSession,
    ensureMerchantSessionLoadedForCloud,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    merchantSessionEnsureSnackbarMessage,
    handleMerchantAuthExpiredIfNeeded,
    retryMerchantCloudOperationAfterAuthRefresh,
    handleMerchantSessionExpired,
    handleMerchantSessionExpiredIfRefreshUnrecoverable,
    handleMerchantDeleteExpiredIfNeeded,
    handleMerchantDishImageUploadExpiredIfNeeded,
    handleMerchantStoreImageUploadExpiredIfNeeded,
    onAdminPasswordDraftChange,
    onAdminUsernameDraftChange,
    onChangePasswordConfirmDraftChange,
    onChangePasswordCurrentDraftChange,
    onChangePasswordNewDraftChange,
    submitChangePassword,
    onLoginUsernameDraftChange,
    onLoginPasswordDraftChange,
    setLoginRememberMe,
    canLogin,
    tryAdminLogin,
    syncAuthSnapshotRefs,
    bindCurrentMerchantSession,
    subscribeToMerchantAuthState,
    observeMerchantResume
  }
}
type ShowcaseLoginUiInput = {
  isLoginLoading: boolean
  loginError: string | null
  loginUsernameDraft: string
  loginPasswordDraft: string
  loginRememberMeDraft: boolean
  canLogin: () => boolean
  recoveryMode: 'signIn' | 'request' | 'update'
  recoveryConfirm: string
  recoveryNotice: string | null
}

export function buildShowcaseLoginUiState(input: ShowcaseLoginUiInput): ShowcaseLoginUiState {
  const {
    isLoginLoading,
    loginError,
    loginUsernameDraft,
    loginPasswordDraft,
    loginRememberMeDraft,
    canLogin,
  } = input

  return {
    isLoading: isLoginLoading,
    loginError,
    usernameDraft: loginUsernameDraft,
    passwordDraft: loginPasswordDraft,
    rememberMe: loginRememberMeDraft,
    canLogin: canLogin(),
    recoveryMode: input.recoveryMode,
    recoveryConfirm: input.recoveryConfirm,
    recoveryNotice: input.recoveryNotice
  }
}

type ShowcaseChangePasswordUiInput = {
  changePasswordCurrentDraft: string
  changePasswordNewDraft: string
  changePasswordConfirmDraft: string
  isChangingPassword: boolean
  changePasswordError: string | null
  changePasswordSuccess: string | null
}

export function buildShowcaseChangePasswordUiState(input: ShowcaseChangePasswordUiInput): ShowcaseChangePasswordUiState {
  const {
    changePasswordCurrentDraft,
    changePasswordNewDraft,
    changePasswordConfirmDraft,
    isChangingPassword,
    changePasswordError,
    changePasswordSuccess,
  } = input

  return {
    current: changePasswordCurrentDraft,
    next: changePasswordNewDraft,
    confirm: changePasswordConfirmDraft,
    isSaving: isChangingPassword,
    error: changePasswordError,
    success: changePasswordSuccess
  }
}
