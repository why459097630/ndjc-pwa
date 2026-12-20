'use client'

import { mergeImageVariantMap } from '../showcaseImageVariantMap'

import { hasOnlyRemoteStoreProfileImages, isStoreProfileWebUrl, storeProfileImageUrls, storeProfileMapUrl } from '../storeProfile/showcaseStoreProfileDomain'
import { storeProfileForEditing } from './showcaseViewModelUtils'
import type { ShowcaseBottomNavigationActions, ShowcaseScreenName, ShowcaseStoreProfileActions } from '../showcaseUiContract'

// Store profile operation flow only. UI rendering stays in the UI pack.

type StateSetter = {
  (updater: (current: any) => any): void
  (value: any): void
}

type CloudStoreProfile = any
type ShowcaseImageVariants = any
type UploadedShowcaseImage = any
type ShowcaseStoreProfile = any
type ShowcaseStoreProfileDraft = any
type ShowcaseExtraContact = any
type DraftExtraContact = any

type CachedStoreProfileLike = {
  services: string[]
  extraContacts: Array<{ name: string; value: string }>
  coverUrl?: string
  logoUrl?: string
  description?: string
  businessStatus?: string
  [key: string]: any
}

type ShowcaseStoreProfileActionsContext = {
  markStoreProfileDraftDirty: () => void
  bottomNavigationActions: ShowcaseBottomNavigationActions
  handleShowcaseBack: ShowcaseStoreProfileActions['onBack']
  openMap: ShowcaseStoreProfileActions['onOpenMap']
  openWebsite: ShowcaseStoreProfileActions['onOpenWebsite']
  copyText: ShowcaseStoreProfileActions['onCopy']
  savePreviewImage: ShowcaseStoreProfileActions['onSavePreviewImage']
  resetStoreProfileDraftDirty: () => void
  storeProfileBackTargetRef: { current: ShowcaseScreenName }
  isSavingStoreProfile: boolean
  storeProfilePendingExitTarget: 'back' | 'home' | null
  setStoreProfilePendingExitTarget: (target: 'back' | 'home' | null) => void
  hasLoadedInitialCloudRef: { current: boolean }
  ensureLoaded: () => Promise<void>
  closeToHome: () => void
  setStoreProfile: StateSetter
  setStoreProfileServices: StateSetter
  setStoreProfileExtraContacts: StateSetter
  setStoreProfileCoverUrl: StateSetter
  setStoreProfileLogoUrl: StateSetter
  setDraftStoreProfileCoverUrl: StateSetter
  setDraftStoreProfileLogoUrl: StateSetter
  setDraftStoreProfileDescription: StateSetter
  setDraftBusinessStatus: StateSetter
  setDraftStoreProfileServices: StateSetter
  setDraftStoreProfileExtraContacts: StateSetter
  setStoreProfileDraft: StateSetter
  setStatusMessage: StateSetter
  setSyncErrorMessage: StateSetter
  setIsRefreshingStoreProfile: StateSetter
  setStoreProfileSaveError: StateSetter
  setStoreProfileLogoUploadError: StateSetter
  setStoreProfileCoverUploadError: StateSetter
  setIsSavingStoreProfile: StateSetter
  setStoreProfileSaveSuccess: StateSetter
  setStoreProfileCloud: StateSetter
  setIsEditingStoreProfile: StateSetter
  setLastRetryOp: StateSetter
  setLastSyncAt: StateSetter
  setPreviousScreen: StateSetter
  setScreen: StateSetter
  storeProfileServices: any[]
  storeProfileExtraContacts: any[]
  draftStoreProfileExtraContacts: any[]
  draftStoreProfileServices: string[]
  loadStoreProfileFromStorage: (storeId: string) => CachedStoreProfileLike | null
  parseExtraContacts: (value: string | null | undefined) => Array<{ id?: string; name: string; value: string }>
  parseJsonStringArray: (value: string | null | undefined) => string[]
  serializeExtraContacts: (items: any[]) => string
  serializeServices: (items: string[]) => string
  [key: string]: any
}

export function createShowcaseStoreProfileActions(context: ShowcaseStoreProfileActionsContext) {
  const {
    markStoreProfileDraftDirty,
    bottomNavigationActions,
    handleShowcaseBack,
    openMap,
    openWebsite,
    copyText,
    savePreviewImage,
    resetStoreProfileDraftDirty,
    storeProfileBackTargetRef,
    isSavingStoreProfile,
    isEditingStoreProfile,
    storeProfilePendingExitTarget,
    setStoreProfilePendingExitTarget,
    hasLoadedInitialCloudRef,
    ensureLoaded,
    closeToHome,
    setLastRetryOp,
    ShowcaseRetryOps,
    setIsRefreshingStoreProfile,
    repository,
    storeId,
    loadStoreProfileFromStorage,
    storeProfileFromCachedProfile,
    setStoreProfile,
    setStoreProfileServices,
    setStoreProfileExtraContacts,
    setStoreProfileCoverUrl,
    setStoreProfileLogoUrl,
    setDraftStoreProfileCoverUrl,
    setDraftStoreProfileLogoUrl,
    setDraftStoreProfileDescription,
    setDraftBusinessStatus,
    setDraftStoreProfileServices,
    setDraftStoreProfileExtraContacts,
    setStoreProfileDraft,
    storeProfileCloud,
    storeProfileEditVersionRef,
    storeProfileSaveInFlightRef,
    setIsEditingStoreProfile,
    screen,
    ShowcaseScreens,
    storeProfileDraftFromProfile,
    setStatusMessage,
    setSyncErrorMessage,
    storeProfileServices,
    storeProfileExtraContacts,
    storeProfileCoverUrl,
    storeProfileLogoUrl,
    parseJsonStringArray,
    parseExtraContacts,
    serializeServices,
    serializeExtraContacts,
    applyCloudStoreProfile,
    persistStoreProfileLocally,
    storeProfileDraft,
    setStoreProfileSaveError,
    setStoreProfileLogoUploadError,
    setStoreProfileCoverUploadError,
    draftStoreProfileExtraContacts,
    createId,
    draftStoreProfileServices,
    draftStoreProfileDescription,
    guardOfflineWriteOperation,
    setIsSavingStoreProfile,
    setStoreProfileSaveSuccess,
    isWriteAllowed,
    ensureValidMerchantSessionLoadedForCloud,
    merchantSessionEnsureFailureMessage,
    showSnackbar,
    merchantSessionEnsureSnackbarMessage,
    setStoreMerchantSessionFromAuthSession,
    bindMerchantSessionToRepository,
    draftStoreProfileLogoUrl,
    isLocalImageUri,
    createRemoteOnlyImageVariants,
    draftStoreProfileCoverUrl,
    nowMillis,
    retryMerchantCloudOperationAfterAuthRefresh,
    clearStoreProfileDraftLocalImages,
    storeProfileFromCloud,
    setStoreProfileCloud,
    writePersistedStoreProfileDraft,
    setLastSyncAt,
    removePendingSync,
    pushPendingSync,
    draftBusinessStatus,
    storeProfile,
    rememberLocalTempImage,
    isBrowser,
    pickAndUploadImageWithVariants,
    validateShowcaseImageUploadFile,
    isAppOwnedLocalFileUri,
    deleteAppOwnedLocalFileUri,
    storeProfileDraftForUi,
    setPreviousScreen,
    setScreen
  } = context

  function backFromStoreProfile(): void {
    clearStoreProfileDraftLocalImages(storeId)
    resetStoreProfileDraftDirty()
    setStoreProfileDraft(null)
    setIsEditingStoreProfile(false)
    setIsSavingStoreProfile(false)
    setStoreProfileSaveError(null)
    setStoreProfileSaveSuccess(false)
    setStatusMessage(null)
    writePersistedStoreProfileDraft(storeId, null)
    setScreen(storeProfileBackTargetRef.current || ShowcaseScreens.Home)
  }

  function requestStoreProfileExit(target: 'back' | 'home'): void {
    if (isSavingStoreProfile) return

    if (hasUnsavedStoreProfileDraft()) {
      setStoreProfilePendingExitTarget(target)
      return
    }

    if (target === 'home') {
      closeToHome()
      return
    }

    backFromStoreProfile()
  }

  function confirmStoreProfileExit(): void {
    const target = storeProfilePendingExitTarget
    setStoreProfilePendingExitTarget(null)

    if (target === 'home') {
      discardStoreProfileDraftAndGoHome()
      return
    }

    backFromStoreProfile()
  }

  function openStoreProfileView(): void {
    if (!hasLoadedInitialCloudRef.current) {
      void ensureLoaded()
    }

    if (screen === ShowcaseScreens.StoreProfileView) {
      setStoreProfileDraft(null)
      setIsEditingStoreProfile(false)
      setIsSavingStoreProfile(false)
      setStoreProfileSaveError(null)
      setStoreProfileSaveSuccess(false)
      setStatusMessage(null)
      void refreshStoreProfile()
      return
    }

    const backTarget = screen || ShowcaseScreens.Home

    storeProfileBackTargetRef.current = backTarget
    setPreviousScreen(backTarget)
    setStoreProfileDraft(null)
    setIsEditingStoreProfile(false)
    setIsSavingStoreProfile(false)
    setStoreProfileSaveError(null)
    setStoreProfileSaveSuccess(false)
    setStatusMessage(null)
    setScreen(ShowcaseScreens.StoreProfileView)

    void refreshStoreProfile()
  }

  async function openStoreProfile(): Promise<void> {
    if (!isWriteAllowed) {
      showSnackbar('Store profile is read-only.')
      return
    }
    if (!hasLoadedInitialCloudRef.current) {
      void ensureLoaded()
    }

    const backTarget = screen || ShowcaseScreens.Home

    storeProfileBackTargetRef.current = backTarget
    setPreviousScreen(backTarget)
    startEditStoreProfile()
    setStoreProfileSaveError(null)
    setStoreProfileSaveSuccess(false)
    setScreen(ShowcaseScreens.StoreProfile)
  }

  async function refreshStoreProfileFromCloud(): Promise<void> {
    await refreshStoreProfile()
  }
  async function refreshStoreProfile(): Promise<void> {
    setLastRetryOp(ShowcaseRetryOps.RefreshStoreProfile)
    setIsRefreshingStoreProfile(true)

    try {
      const profile = await repository.fetchStoreProfile(storeId)

      if (!profile) {
        if (isEditingStoreProfile) setStoreProfileSaveError('Profile refresh failed. Your draft is unchanged.')
        const cached = loadStoreProfileFromStorage(storeId)

        if (cached && !isEditingStoreProfile) {
          const cachedForUi = storeProfileFromCachedProfile(cached)

          setStoreProfile(cachedForUi)
          setStoreProfileServices(cached.services)
          setStoreProfileExtraContacts(cached.extraContacts.map((item, index) => ({
            id: `extra_contact_${index + 1}`,
            name: item.name,
            value: item.value
          })))
          setStoreProfileCoverUrl(cached.coverUrl || '')
          setStoreProfileLogoUrl(cached.logoUrl || '')
          setDraftStoreProfileCoverUrl(cached.coverUrl || '')
          setDraftStoreProfileLogoUrl(cached.logoUrl || '')
          setDraftStoreProfileDescription(cached.description || '')
          setDraftBusinessStatus(cached.businessStatus || '')
          setDraftStoreProfileServices(cached.services)
          setDraftStoreProfileExtraContacts(cached.extraContacts.map((item, index) => ({
            id: `extra_contact_${index + 1}`,
            name: item.name,
            value: item.value
          })))
          setStoreProfileDraft(screen === ShowcaseScreens.StoreProfile
            ? storeProfileDraftFromProfile(cachedForUi)
            : null)
        }

        if (cached) {
          setStatusMessage('Showing cached profile. Refresh failed.')
          setSyncErrorMessage('Profile refresh failed.')
        } else {
          setStatusMessage('Profile refresh failed.')
          setSyncErrorMessage('Profile refresh failed.')
        }

        return
      }

      const mergedProfile: CloudStoreProfile = profile

      applyCloudStoreProfile(mergedProfile)

      persistStoreProfileLocally(storeId, {
        title: mergedProfile.title || 'Showcase Store',
        subtitle: mergedProfile.subtitle || 'Browse items, book services, and contact the store.',
        description: mergedProfile.description || '',
        services: parseJsonStringArray(mergedProfile.servicesJson),
        address: mergedProfile.address || '',
        hours: mergedProfile.hours || '',
        mapUrl: mergedProfile.mapUrl || '',
        extraContacts: parseExtraContacts(mergedProfile.extraContactsJson).map(item => ({
          name: item.name,
          value: item.value
        })),
        coverUrl: mergedProfile.coverUrl || '',
        logoUrl: mergedProfile.logoUrl || '',
        businessStatus: mergedProfile.businessStatus || ''
      })

      setStatusMessage('Profile refreshed.')
      setSyncErrorMessage(null)
    } catch {
      if (isEditingStoreProfile) setStoreProfileSaveError('Profile refresh failed. Your draft is unchanged.')
      setStatusMessage('Profile refresh failed.')
      setSyncErrorMessage('Profile refresh failed.')
      setLastRetryOp(ShowcaseRetryOps.RefreshStoreProfile)
    } finally {
      setIsRefreshingStoreProfile(false)
    }
  }
  async function saveStoreProfile(): Promise<void> {
    if (storeProfileSaveInFlightRef.current) return
    const draft = storeProfileDraft

    if (!draft) {
      setStoreProfileSaveError('Nothing to save.')
      return
    }

    const title = draft.displayName.trim()

    if (!title) {
      setStoreProfileSaveError('Store title is required.')
      return
    }

    const cleanedExtraContacts = draftStoreProfileExtraContacts
      .map(item => ({
        id: item.id || createId('extra_contact'),
        name: item.name.trim(),
        value: item.value.trim()
      }))
      .filter(item => item.name || item.value)

    const hasHalfFilledContact = cleanedExtraContacts.some(item => {
      return (item.name.length === 0 && item.value.length > 0) ||
        (item.name.length > 0 && item.value.length === 0)
    })

    if (hasHalfFilledContact) {
      setStoreProfileSaveError('Contact name and value must both be filled, or both be empty.')
      return
    }

    if (hasDuplicateExtraContactItems(cleanedExtraContacts)) {
      setStoreProfileSaveError('This contact is already added.')
      return
    }

    const address = draft.address.trim()
    const mapUrl = draft.mapUrl.trim()

    if (mapUrl) {
      if (!address) {
        setStoreProfileSaveError('Address is required when Map URL is set.')
        return
      }

      if (!isStoreProfileWebUrl(mapUrl)) {
        setIsSavingStoreProfile(false)
        setStoreProfileSaveError('Enter a valid http or https map URL.')
        return
      }
    }

    const normalizedServices = draftStoreProfileServices
      .map((item: string) => item.trim())
      .filter(Boolean)

    if (hasDuplicateBusinessScopeItems(normalizedServices)) {
      setStoreProfileSaveError('This business scope is already added.')
      return
    }

    const normalizedDescription = draftStoreProfileDescription.trim().slice(0, 200)
    const normalizedSubtitle = draft.tagline.trim()
    const normalizedHours = draft.businessHours.trim()
    const normalizedBusinessStatus = draftBusinessStatus.trim()

    if (guardOfflineWriteOperation()) {
      setStoreProfileSaveError('You are offline. Please reconnect and try again.')
      return
    }

    storeProfileSaveInFlightRef.current = true
    const uploadedUrls = new Set<string>()
    setIsSavingStoreProfile(true)
    setStoreProfileSaveError(null)
    setStoreProfileSaveSuccess(false)
    setStatusMessage(null)

    try {
      if (!isWriteAllowed) {
        throw new Error('Store is read-only.')
      }

      const validSession = await ensureValidMerchantSessionLoadedForCloud()

      if (!validSession) {
        setStoreProfileSaveError(merchantSessionEnsureFailureMessage())
        showSnackbar(merchantSessionEnsureSnackbarMessage())
        return
      }

      setStoreMerchantSessionFromAuthSession(validSession)
      bindMerchantSessionToRepository(repository)

      let logoUrl = draftStoreProfileLogoUrl.trim()
      let logoImageVariants: ShowcaseImageVariants | null = null

      if (logoUrl && isLocalImageUri(logoUrl)) {
        const uploadedLogo = await uploadStoreImageIfNeeded(logoUrl, 'logo')

        if (!uploadedLogo) {
          throw new Error('Logo upload failed.')
        }

        logoUrl = uploadedLogo.url
        logoImageVariants = uploadedLogo.variants
        storeProfileImageUrls(logoUrl, '', logoImageVariants).forEach(url => uploadedUrls.add(url))
      } else if (logoUrl) {
        logoImageVariants = logoUrl === storeProfileCloud?.logoUrl
          ? storeProfileCloud.logoImageVariants || createRemoteOnlyImageVariants(logoUrl)
          : createRemoteOnlyImageVariants(logoUrl)
      }

      const coverCandidates = draftStoreProfileCoverUrl
        .replace(/\\n/g, '\n')
        .split('\n')
        .map((item: string) => item.trim())
        .filter(Boolean)
        .filter((item: string, index: number, all: string[]) => all.indexOf(item) === index)
        .slice(0, 9)

      const uploadedCoverImages: UploadedShowcaseImage[] = []

      for (const rawCoverUrl of coverCandidates) {
        if (isLocalImageUri(rawCoverUrl)) {
          const uploadedCover = await uploadStoreImageIfNeeded(rawCoverUrl, 'cover')

          if (!uploadedCover) {
            throw new Error('Cover upload failed.')
          }

          uploadedCoverImages.push(uploadedCover)
          storeProfileImageUrls('', uploadedCover.url, null, uploadedCover.variants).forEach(url => uploadedUrls.add(url))
        } else {
          uploadedCoverImages.push({
            url: rawCoverUrl,
            variants: rawCoverUrl === String(storeProfileCloud?.coverUrl || '').split(/\n|\\n/)[0]?.trim()
              ? storeProfileCloud.coverImageVariants || createRemoteOnlyImageVariants(rawCoverUrl)
              : createRemoteOnlyImageVariants(rawCoverUrl)
          })
        }
      }

      const uploadedCoverUrls = uploadedCoverImages.map(item => item.url)
      const coverImageVariants = mergeImageVariantMap(uploadedCoverImages, storeProfileCloud?.coverImageVariants)

      const cloudLogoUrl = logoUrl
      const cloudCoverUrl = uploadedCoverUrls
        .map((item: string) => item.trim())
        .filter(Boolean)
        .filter((item: string, index: number, all: string[]) => all.indexOf(item) === index)
        .slice(0, 9)
        .join('\n')

      if (!hasOnlyRemoteStoreProfileImages(cloudLogoUrl, cloudCoverUrl, logoImageVariants, coverImageVariants)) {
        throw new Error('Image upload failed.')
      }

      const payload = {
        storeId,
        title,
        subtitle: normalizedSubtitle,
        description: normalizedDescription,
        address,
        hours: normalizedHours,
        mapUrl,
        extraContactsJson: serializeExtraContacts(cleanedExtraContacts),
        servicesJson: serializeServices(normalizedServices),
        coverUrl: cloudCoverUrl,
        logoUrl: cloudLogoUrl,
        coverImageVariants,
        logoImageVariants,
        businessStatus: normalizedBusinessStatus,
        version: storeProfileEditVersionRef.current,
        updatedAt: nowMillis()
      }

      let ok = await repository.upsertStoreProfile(payload)

      if (!ok) {
        const detail = [
          repository.lastUpsertCode != null ? `code=${repository.lastUpsertCode}` : '',
          repository.lastUpsertBody ? `body=${repository.lastUpsertBody.slice(0, 300)}` : ''
        ].filter(Boolean).join(' ')

        if (repository.lastUpsertCode === 409) throw new Error('Store profile changed or is no longer writable. Discard and reopen to load the latest version.')

        const retry = await retryMerchantCloudOperationAfterAuthRefresh({
          errorInput: new Error(detail || 'Cloud save failed.'),
          operation: () => repository.upsertStoreProfile(payload),
          isSuccess: (value: boolean) => value
        })

        if (retry.status === 'handled_without_retry') return

        if (retry.status === 'retried_success') {
          ok = true
        } else {
          throw new Error(detail ? `Cloud save failed. ${detail}` : 'Cloud save failed.')
        }
      }

      const savedRow = JSON.parse(repository.lastUpsertBody || '[]')[0]
      const referenced = new Set(storeProfileImageUrls(cloudLogoUrl, cloudCoverUrl, logoImageVariants, coverImageVariants))
      const previous = storeProfileImageUrls(
        storeProfileCloud?.logoUrl || '', storeProfileCloud?.coverUrl || '',
        storeProfileCloud?.logoImageVariants, storeProfileCloud?.coverImageVariants
      )
      const unused = Array.from(new Set([...previous, ...uploadedUrls])).filter(url => !referenced.has(url))
      await Promise.allSettled(unused.map(url => repository.deleteStoreProfileImageByUrl(storeId, url)))

      clearStoreProfileDraftLocalImages(storeId)

      const savedPayload = {
        ...payload,
        version: savedRow.updated_at as string,
        defaultTexts: { title, subtitle: normalizedSubtitle, description: normalizedDescription, address,
          hours: normalizedHours, businessStatus: normalizedBusinessStatus }
      }
      const nextProfile = storeProfileFromCloud(savedPayload)

      setStoreProfile(nextProfile)
      setStoreProfileCloud(savedPayload)
      setStoreProfileServices(normalizedServices)
      setStoreProfileExtraContacts(
        cleanedExtraContacts.map(item => ({
          id: item.id,
          name: item.name,
          value: item.value
        }))
      )
      setStoreProfileCoverUrl(cloudCoverUrl)
      setStoreProfileLogoUrl(cloudLogoUrl)
      setDraftStoreProfileServices(normalizedServices)
      setDraftStoreProfileExtraContacts(
        cleanedExtraContacts.map(item => ({
          id: item.id,
          name: item.name,
          value: item.value
        }))
      )
      setDraftStoreProfileCoverUrl(cloudCoverUrl)
      setDraftStoreProfileLogoUrl(cloudLogoUrl)
      setDraftStoreProfileDescription(normalizedDescription)
      setDraftBusinessStatus(normalizedBusinessStatus)
      setStoreProfileDraft(storeProfileDraftFromProfile(storeProfileForEditing(savedPayload)))
      storeProfileEditVersionRef.current = savedRow.updated_at as string
      resetStoreProfileDraftDirty()
      setIsEditingStoreProfile(true)
      setIsSavingStoreProfile(false)
      setStoreProfileSaveError(null)
      setStoreProfileLogoUploadError(null)
      setStoreProfileCoverUploadError(null)
      setStoreProfileSaveSuccess(true)
      setStatusMessage('Store profile saved.')
      writePersistedStoreProfileDraft(storeId, null)
      persistStoreProfileLocally(storeId, {
        title,
        subtitle: normalizedSubtitle,
        description: normalizedDescription,
        services: normalizedServices,
        address,
        hours: normalizedHours,
        mapUrl,
        extraContacts: cleanedExtraContacts.map(item => ({
          name: item.name,
          value: item.value
        })),
        coverUrl: cloudCoverUrl,
        logoUrl: cloudLogoUrl,
        coverImageVariants,
        logoImageVariants,
        businessStatus: normalizedBusinessStatus
      })
      setLastSyncAt(nowMillis())
      removePendingSync('store-profile-upsert')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || 'Cloud save failed.')
      if (message.startsWith('Store profile changed')) await refreshStoreProfile()
      const isImageGuardFailure =
        message.includes('Image is too large') ||
        message.includes('Only JPG, PNG, or WebP images are supported') ||
        message.includes('Image compression failed')
      const failureMessage = message.startsWith('Store profile changed')
        ? message
        : isImageGuardFailure
        ? message
        : message.startsWith('Cloud save failed')
          ? message
          : 'Cloud save failed.'

      setIsSavingStoreProfile(false)
      setStoreProfileSaveError(failureMessage)
      setStoreProfileSaveSuccess(false)
      setStatusMessage(isImageGuardFailure ? failureMessage : "Couldn't save store profile. Please try again.")
      showSnackbar(failureMessage)
      // Storage policy protects objects that may have been committed despite a lost response.
      await Promise.allSettled(Array.from(uploadedUrls, url => repository.deleteStoreProfileImageByUrl(storeId, url)))
    } finally {
      storeProfileSaveInFlightRef.current = false
      setIsSavingStoreProfile(false)
    }
  }
  function startEditStoreProfile(): void {
    storeProfileEditVersionRef.current = storeProfileCloud?.version || null
    const baseProfile = storeProfileCloud ? storeProfileForEditing(storeProfileCloud) : (storeProfile || storeProfileFromCloud(null))
    const nextDraft = storeProfileDraftFromProfile(baseProfile)

    setStoreProfileDraft(nextDraft)
    setDraftStoreProfileServices(storeProfileServices)
    setDraftStoreProfileExtraContacts(
      storeProfileExtraContacts.map((item, index) => ({
        id: item.id || `extra_contact_${index + 1}`,
        name: item.name,
        value: item.value
      }))
    )
    setDraftStoreProfileCoverUrl(storeProfileCoverUrl)
    setDraftStoreProfileLogoUrl(storeProfileLogoUrl)
    setDraftStoreProfileDescription(storeProfileCloud?.defaultTexts?.description ?? storeProfileCloud?.description ?? '')
    setDraftBusinessStatus(storeProfileCloud?.defaultTexts?.businessStatus ?? storeProfileCloud?.businessStatus ?? '')
    setIsEditingStoreProfile(true)
    setIsSavingStoreProfile(false)
    setStoreProfileSaveError(null)
    setStoreProfileLogoUploadError(null)
    setStoreProfileCoverUploadError(null)
    setStoreProfileSaveSuccess(false)
    writePersistedStoreProfileDraft(storeId, null)
  }

  function cancelEditStoreProfile(): void {
    clearStoreProfileDraftLocalImages(storeId)
    setStoreProfileDraft(null)
    setDraftStoreProfileServices(storeProfileServices)
    setDraftStoreProfileExtraContacts(
      storeProfileExtraContacts.map((item, index) => ({
        id: item.id || `extra_contact_${index + 1}`,
        name: item.name,
        value: item.value
      }))
    )
    setDraftStoreProfileCoverUrl(storeProfileCoverUrl)
    setDraftStoreProfileLogoUrl(storeProfileLogoUrl)
    setDraftStoreProfileDescription(storeProfileCloud?.description || '')
    setDraftBusinessStatus(storeProfileCloud?.businessStatus || '')
    setIsEditingStoreProfile(false)
    setIsSavingStoreProfile(false)
    setStoreProfileSaveError(null)
    setStoreProfileLogoUploadError(null)
    setStoreProfileCoverUploadError(null)
    setStoreProfileSaveSuccess(false)
    writePersistedStoreProfileDraft(storeId, null)
  }

  function updateStoreProfileDraft(patch: Partial<ShowcaseStoreProfileDraft>): void {
    setStoreProfileDraft(current => {
      const base = current || storeProfileDraftFromProfile(storeProfile || storeProfileFromCloud(storeProfileCloud))
      const next = {
        ...base,
        ...patch,
        isDirty: true
      }

      writePersistedStoreProfileDraft(storeId, next)
      return next
    })
  }

  function normalizeBusinessScopeDuplicateKey(value: string): string {
    return String(value || '').trim().toLowerCase()
  }

  function normalizeContactNameDuplicateKey(value: string): string {
    return String(value || '').trim().toLowerCase()
  }

  function normalizeContactValueDuplicateKey(value: string): string {
    return String(value || '').trim()
  }

  function hasDuplicateBusinessScopeItems(items: string[]): boolean {
    const seen = new Set<string>()

    for (const item of items) {
      const key = normalizeBusinessScopeDuplicateKey(item)

      if (!key) continue

      if (seen.has(key)) {
        return true
      }

      seen.add(key)
    }

    return false
  }

  function hasDuplicateExtraContactItems(items: Array<{ name: string; value: string }>): boolean {
    const seen = new Set<string>()

    for (const item of items) {
      const nameKey = normalizeContactNameDuplicateKey(item.name)
      const valueKey = normalizeContactValueDuplicateKey(item.value)

      if (!nameKey || !valueKey) continue

      const key = `${nameKey}\u0000${valueKey}`

      if (seen.has(key)) {
        return true
      }

      seen.add(key)
    }

    return false
  }

  function addStoreService(valueInput: string): boolean {
    const value = valueInput.trim()
    if (!value) return false
    if (draftStoreProfileServices.some((item: string) =>
      normalizeBusinessScopeDuplicateKey(item) === normalizeBusinessScopeDuplicateKey(value))) {
      setStoreProfileSaveError('This business scope is already added.')
      return false
    }
    setDraftStoreProfileServices((current: string[]) => [...current, value])
    setStoreProfileSaveError(null)
    return true
  }

  function removeStoreService(indexInput: number): void {
    const index = Math.max(0, Math.round(indexInput))

    setDraftStoreProfileServices(current => {
      if (index < 0 || index >= current.length) return current
      return current.filter((_: string, itemIndex: number) => itemIndex !== index)
    })
  }

  function addExtraContact(nameInput: string, valueInput: string): boolean {
    const name = nameInput.trim()
    const value = valueInput.trim()
    if (!name || !value) return false
    if (hasDuplicateExtraContactItems([...draftStoreProfileExtraContacts, { name, value }]) &&
        draftStoreProfileExtraContacts.some((item: any) =>
          normalizeContactNameDuplicateKey(item.name) === normalizeContactNameDuplicateKey(name) &&
          normalizeContactValueDuplicateKey(item.value) === normalizeContactValueDuplicateKey(value))) {
      setStoreProfileSaveError('This contact is already added.')
      return false
    }
    setDraftStoreProfileExtraContacts((current: any[]) => [...current, { id: createId('extra_contact'), name, value }])
    setStoreProfileSaveError(null)
    return true
  }

  function removeExtraContact(idInput: string): void {
    const id = idInput.trim()
    if (!id) return

    setDraftStoreProfileExtraContacts(current => current.filter((item: any) => item.id !== id))
  }

  function updateExtraContactName(idInput: string, value: string): void {
    const id = idInput.trim()
    if (!id) return

    setDraftStoreProfileExtraContacts(current => current.map((item: any) => {
      if (item.id !== id) return item

      return {
        ...item,
        name: value
      }
    }))
  }

  function updateExtraContactValue(idInput: string, value: string): void {
    const id = idInput.trim()
    if (!id) return

    setDraftStoreProfileExtraContacts(current => current.map((item: any) => {
      if (item.id !== id) return item

      return {
        ...item,
        value
      }
    }))
  }

  function onStoreProfileDraftTitleChange(value: string): void {
    updateStoreProfileDraft({ displayName: value })
  }

  function onStoreProfileDraftSubtitleChange(value: string): void {
    updateStoreProfileDraft({ tagline: value })
  }

  function onStoreProfileDraftDescriptionChange(value: string): void {
    setDraftStoreProfileDescription(value.slice(0, 200))
    setStoreProfileSaveError(null)
  }

  function onStoreProfileDraftAddressChange(value: string): void {
    updateStoreProfileDraft({ address: value })
  }

  function onStoreProfileDraftHoursChange(value: string): void {
    updateStoreProfileDraft({ businessHours: value })
  }

  function onStoreProfileDraftMapUrlChange(value: string): void {
    updateStoreProfileDraft({ mapUrl: value })
  }

  function onStoreProfileDraftBusinessStatusChange(value: string): void {
    setDraftBusinessStatus(value)
  }

  function onStoreProfileDraftLogoUrlChange(value: string): void {
    void onStoreProfileLogoPicked(value)
  }

  function onStoreProfileDraftCoverUrlChange(value: string): void {
    void onStoreProfileCoversPicked([value])
  }

  function storeProfileDraftImageUrl(value: File | Blob | string): string {
    if (typeof value === 'string') {
      const url = value.trim()

      if (url && isLocalImageUri(url)) {
        rememberLocalTempImage(storeId, 'store-profile', url)
      }

      return url
    }

    if (!isBrowser()) {
      return ''
    }

    const url = window.URL.createObjectURL(value)
    rememberLocalTempImage(storeId, 'store-profile', url)
    return url
  }

  async function uploadStoreImageIfNeeded(value: File | Blob | string, scope: 'logo' | 'cover'): Promise<UploadedShowcaseImage | null> {
    const uploadScope = scope === 'logo' ? 'store_logo' : 'store_cover'

    if (typeof value === 'string') {
      const url = value.trim()
      if (!url) return null

      if (!isLocalImageUri(url)) {
        return {
          url,
          variants: createRemoteOnlyImageVariants(url)
        }
      }

      try {
        const response = await fetch(url)
        if (!response.ok) return null

        const blob = await response.blob()
        const uploadGuardMessage = validateShowcaseImageUploadFile(blob, uploadScope)

        if (uploadGuardMessage) {
          throw new Error(uploadGuardMessage)
        }

        const uploaded = await pickAndUploadImageWithVariants({
          bucket: 'store',
          pathPrefix: scope,
          file: blob
        })

        if (uploaded) {
          rememberLocalTempImage(storeId, 'store-profile', url)
        }

        return uploaded
      } catch (error) {
        if (error instanceof Error && error.message) {
          throw error
        }

        return null
      }
    }

    const uploadGuardMessage = validateShowcaseImageUploadFile(value, uploadScope)

    if (uploadGuardMessage) {
      throw new Error(uploadGuardMessage)
    }

    return pickAndUploadImageWithVariants({
      bucket: 'store',
      pathPrefix: scope,
      file: value
    })
  }

  async function onStoreProfileLogoPicked(value: File | Blob | string): Promise<void> {
    if (typeof value !== 'string') {
      const uploadGuardMessage = validateShowcaseImageUploadFile(value, 'store_logo')

      if (uploadGuardMessage) {
        setStoreProfileLogoUploadError(uploadGuardMessage)
        setStoreProfileSaveError(null)
        setStoreProfileSaveSuccess(false)
        showSnackbar(uploadGuardMessage)
        return
      }
    }

    setStoreProfileLogoUploadError(null)

    const url = storeProfileDraftImageUrl(value)

    if (!url) {
      showSnackbar('Logo selection failed.')
      return
    }

    setDraftStoreProfileLogoUrl(url)
    setStoreProfileSaveError(null)
    setStoreProfileSaveSuccess(false)
  }

  function onStoreProfileLogoRemove(): void {
    const url = draftStoreProfileLogoUrl
    setDraftStoreProfileLogoUrl('')
    setStoreProfileLogoUploadError(null)

    if (url && isAppOwnedLocalFileUri(storeId, url)) {
      deleteAppOwnedLocalFileUri(storeId, url)
    }
  }

  async function onStoreProfileCoversPicked(values: Array<File | Blob | string>): Promise<void> {
    if (!values.length) return

    const currentUrls = draftStoreProfileCoverUrl
      .replace(/\\n/g, '\n')
      .split('\n')
      .map((item: string) => item.trim())
      .filter(Boolean)
      .filter((item: string, index: number, all: string[]) => all.indexOf(item) === index)
      .slice(0, 9)

    if (currentUrls.length >= 9) {
      onStoreProfileCoverLimitReached()
      return
    }

    const nextUrls = [...currentUrls]
    let hasUploadGuardError = false

    for (const value of values) {
      if (nextUrls.length >= 9) {
        onStoreProfileCoverLimitReached()
        break
      }

      if (typeof value !== 'string') {
        const uploadGuardMessage = validateShowcaseImageUploadFile(value, 'store_cover')

        if (uploadGuardMessage) {
          hasUploadGuardError = true
          setStoreProfileCoverUploadError(uploadGuardMessage)
          setStoreProfileSaveError(null)
          setStoreProfileSaveSuccess(false)
          showSnackbar(uploadGuardMessage)
          continue
        }
      }

      const url = storeProfileDraftImageUrl(value)

      if (!url) {
        showSnackbar('Cover selection failed.')
        continue
      }

      if (!nextUrls.includes(url)) {
        nextUrls.push(url)
      }
    }

    setDraftStoreProfileCoverUrl(nextUrls.slice(0, 9).join('\n'))

    if (!hasUploadGuardError) {
      setStoreProfileCoverUploadError(null)
      setStoreProfileSaveError(null)
    }

    setStoreProfileSaveSuccess(false)
  }

  function onStoreProfileCoverRemove(urlInput: string): void {
    const url = urlInput.trim()
    if (!url) return

    const currentUrls = draftStoreProfileCoverUrl
      .replace(/\\n/g, '\n')
      .split('\n')
      .map((item: string) => item.trim())
      .filter(Boolean)

    const nextUrls = currentUrls.filter((item: string) => item !== url)

    setDraftStoreProfileCoverUrl(nextUrls.join('\n'))
    setStoreProfileCoverUploadError(null)
    setStoreProfileSaveError(null)

    if (isAppOwnedLocalFileUri(storeId, url)) {
      deleteAppOwnedLocalFileUri(storeId, url)
    }
  }

  function onStoreProfileCoverMove(fromIndexInput: number, toIndexInput: number): void {
    const fromIndex = Math.max(0, Math.round(fromIndexInput))
    const toIndex = Math.max(0, Math.round(toIndexInput))

    const currentUrls = draftStoreProfileCoverUrl
      .replace(/\\n/g, '\n')
      .split('\n')
      .map((item: string) => item.trim())
      .filter(Boolean)
      .filter((item: string, index: number, all: string[]) => all.indexOf(item) === index)
      .slice(0, 9)

    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= currentUrls.length ||
      toIndex >= currentUrls.length ||
      fromIndex === toIndex
    ) {
      return
    }

    const nextUrls = [...currentUrls]
    const [moved] = nextUrls.splice(fromIndex, 1)
    nextUrls.splice(toIndex, 0, moved)

    setDraftStoreProfileCoverUrl(nextUrls.join('\n'))
    setStoreProfileSaveError(null)
  }

  function onStoreProfileCoverLimitReached(): void {
    showSnackbar('Reached max 9 images.')
  }

  function onStoreProfileServiceAdd(value: string): boolean {
    return addStoreService(value)
  }

  function onStoreProfileServiceChange(indexInput: number, valueInput: string): void {
    const index = Math.max(0, Math.round(indexInput))

    setDraftStoreProfileServices(current => {
      if (index < 0 || index >= current.length) return current

      return current.map((item: string, itemIndex: number) => {
        if (itemIndex !== index) return item
        return valueInput
      })
    })

    setStoreProfileSaveError(null)
  }

  function onStoreProfileServiceRemove(index: number): void {
    removeStoreService(index)
  }

  function onStoreProfileExtraContactAdd(name: string, value: string): boolean {
    return addExtraContact(name, value)
  }

  function onStoreProfileExtraContactNameChange(id: string, value: string): void {
    updateExtraContactName(id, value)
  }

  function onStoreProfileExtraContactValueChange(id: string, value: string): void {
    updateExtraContactValue(id, value)
  }

  function onStoreProfileExtraContactRemove(id: string): void {
    removeExtraContact(id)
  }

  function normalizeStoreProfileForCompare(
    profile: ShowcaseStoreProfile | ShowcaseStoreProfileDraft | null,
    description: string,
    services: string[],
    contacts: Array<ShowcaseExtraContact | DraftExtraContact>,
    coverUrl: string,
    logoUrl: string,
    businessStatus: string
  ): string {
    if (!profile) return ''

    return JSON.stringify({
      displayName: profile.displayName.trim(),
      tagline: profile.tagline.trim(),
      address: profile.address.trim(),
      businessHours: profile.businessHours.trim(),
      mapUrl: profile.mapUrl.trim(),
      description: description.trim(),
      services: services.map((item: string) => item.trim()).filter(Boolean),
      contacts: contacts.map(item => ({
        name: item.name.trim(),
        value: item.value.trim()
      })).filter(item => item.name || item.value),
      coverUrl: coverUrl.trim(),
      logoUrl: logoUrl.trim(),
      businessStatus: businessStatus.trim()
    })
  }

  function hasUnsavedStoreProfileDraft(): boolean {
    const currentProfile = storeProfileCloud ? storeProfileForEditing(storeProfileCloud) : (storeProfile || storeProfileFromCloud(null))
    const draftProfile = storeProfileDraftForUi || storeProfileDraftFromProfile(currentProfile)

    const current = normalizeStoreProfileForCompare(
      currentProfile,
      storeProfileCloud?.defaultTexts?.description ?? storeProfileCloud?.description ?? '',
      storeProfileServices,
      storeProfileExtraContacts,
      storeProfileCoverUrl,
      storeProfileLogoUrl,
      storeProfileCloud?.defaultTexts?.businessStatus ?? storeProfileCloud?.businessStatus ?? ''
    )

    const draft = normalizeStoreProfileForCompare(
      draftProfile,
      draftStoreProfileDescription,
      draftStoreProfileServices,
      draftStoreProfileExtraContacts,
      draftStoreProfileCoverUrl,
      draftStoreProfileLogoUrl,
      draftBusinessStatus
    )

    return current !== draft
  }

  function discardStoreProfileDraftAndGoHome(): void {
    clearStoreProfileDraftLocalImages(storeId)
    setStoreProfileDraft(null)
    setIsEditingStoreProfile(false)
    setIsSavingStoreProfile(false)
    setStoreProfileSaveError(null)
    setStoreProfileLogoUploadError(null)
    setStoreProfileCoverUploadError(null)
    setStoreProfileSaveSuccess(false)
    writePersistedStoreProfileDraft(storeId, null)
    setPreviousScreen(screen)
    setScreen('Home')
  }
  const storeProfileActions: ShowcaseStoreProfileActions = {
    ...bottomNavigationActions,

    onBackToHome: () => requestStoreProfileExit('home'),

    onBack: handleShowcaseBack,

    onConfirmExit: confirmStoreProfileExit,

    onDismissExitConfirm: () => setStoreProfilePendingExitTarget(null),

    onRefresh: () => {
      void refreshStoreProfile()
    },

    onEdit: () => {
      if (!isWriteAllowed) {
        showSnackbar('Store profile is read-only.')
        return
      }
      resetStoreProfileDraftDirty()
      startEditStoreProfile()
    },

    onCancelEdit: () => {
      resetStoreProfileDraftDirty()
      cancelEditStoreProfile()
    },

    onDiscardDraftAndGoHome: () => {
      resetStoreProfileDraftDirty()
      discardStoreProfileDraftAndGoHome()
    },

    onSave: () => {
      void saveStoreProfile()
    },

    onTitleChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftTitleChange(value)
    },

    onSubtitleChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftSubtitleChange(value)
    },

    onDescriptionChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftDescriptionChange(value)
    },

    onAddressChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftAddressChange(value)
    },

    onHoursChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftHoursChange(value)
    },

    onMapUrlChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftMapUrlChange(value)
    },

    onBusinessStatusChange: value => {
      markStoreProfileDraftDirty()
      onStoreProfileDraftBusinessStatusChange(value)
    },

    onLogoUrlChange: value => {
      markStoreProfileDraftDirty()
      void onStoreProfileLogoPicked(value)
    },

    onCoverUrlChange: value => {
      markStoreProfileDraftDirty()
      void onStoreProfileCoversPicked([value])
    },

    onLogoImagePicked: value => {
      markStoreProfileDraftDirty()
      void onStoreProfileLogoPicked(value)
    },

    onCoverImagesPicked: values => {
      markStoreProfileDraftDirty()
      void onStoreProfileCoversPicked(values)
    },

    onPickLogo: () => {
      showSnackbar('Choose a logo file in the connected UI.')
    },

    onPickCover: () => {
      showSnackbar('Choose a cover file in the connected UI.')
    },

    onRemoveLogo: () => {
      markStoreProfileDraftDirty()
      onStoreProfileLogoRemove()
    },

    onRemoveCover: value => {
      markStoreProfileDraftDirty()
      onStoreProfileCoverRemove(value)
    },

    onMoveCover: (fromIndex, toIndex) => {
      markStoreProfileDraftDirty()
      onStoreProfileCoverMove(fromIndex, toIndex)
    },

    onCoverDraggingChange: () => {
    },

    onServiceChange: (index, value) => {
      markStoreProfileDraftDirty()
      onStoreProfileServiceChange(index, value)
    },

    onAddService: value => {
      const added = onStoreProfileServiceAdd(value)

      if (added) {
        markStoreProfileDraftDirty()
      }

      return added
    },

    onRemoveService: index => {
      markStoreProfileDraftDirty()
      onStoreProfileServiceRemove(index)
    },

    onAddExtraContact: (name, value) => {
      const added = onStoreProfileExtraContactAdd(name, value)

      if (added) {
        markStoreProfileDraftDirty()
      }

      return added
    },

    onRemoveExtraContact: id => {
      markStoreProfileDraftDirty()
      onStoreProfileExtraContactRemove(id)
    },

    onExtraContactNameChange: (id, value) => {
      markStoreProfileDraftDirty()
      onStoreProfileExtraContactNameChange(id, value)
    },

    onExtraContactValueChange: (id, value) => {
      markStoreProfileDraftDirty()
      onStoreProfileExtraContactValueChange(id, value)
    },

    onOpenMap: value => openMap(storeProfileMapUrl(storeProfile?.address || value, storeProfile?.mapUrl || (isStoreProfileWebUrl(value) ? value : ''))),

    onOpenWebsite: openWebsite,

    onCopy: copyText,

    onSavePreviewImage: savePreviewImage
  }

  return {
    storeProfileActions,
    requestStoreProfileExit,
    confirmStoreProfileExit,
    openStoreProfileView,
    openStoreProfile,
    refreshStoreProfileFromCloud,
    refreshStoreProfile,
    saveStoreProfile,
    startEditStoreProfile,
    cancelEditStoreProfile,
    updateStoreProfileDraft,
    onStoreProfileDraftTitleChange,
    onStoreProfileDraftSubtitleChange,
    onStoreProfileDraftDescriptionChange,
    onStoreProfileDraftAddressChange,
    onStoreProfileDraftHoursChange,
    onStoreProfileDraftMapUrlChange,
    onStoreProfileDraftBusinessStatusChange,
    onStoreProfileDraftLogoUrlChange,
    onStoreProfileDraftCoverUrlChange,
    storeProfileDraftImageUrl,
    uploadStoreImageIfNeeded,
    onStoreProfileLogoPicked,
    onStoreProfileLogoRemove,
    onStoreProfileCoversPicked,
    onStoreProfileCoverRemove,
    onStoreProfileCoverMove,
    onStoreProfileCoverLimitReached,
    onStoreProfileServiceAdd,
    onStoreProfileServiceChange,
    onStoreProfileServiceRemove,
    onStoreProfileExtraContactAdd,
    onStoreProfileExtraContactNameChange,
    onStoreProfileExtraContactValueChange,
    onStoreProfileExtraContactRemove,
    normalizeStoreProfileForCompare,
    hasUnsavedStoreProfileDraft,
    discardStoreProfileDraftAndGoHome
  }
}
