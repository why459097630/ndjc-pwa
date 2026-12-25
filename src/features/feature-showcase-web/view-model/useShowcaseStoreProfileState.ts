'use client'

import { SHOWCASE_APP_VERSION, SHOWCASE_OFFICIAL_WEBSITE_URL } from '../showcaseCloudConfig'
import { selectStoreLogoUrl, selectStoreLogoPreviewUrl, selectImageVariantUrl } from '../showcaseImageVariants'
import { variantsForImageUrl } from '../showcaseImageVariantMap'
import { type ShowcaseStoreProfileUiState, type ExtraContact } from '../showcaseUiContract'
import {
  useEffect,
  useRef,
  useState
} from 'react'
import { loadStoreProfileFromStorage } from '../showcaseModels'
import {
  type CloudStoreProfile,
  type CloudStorePwaProfile
} from '../showcaseCloudRepository'
import { ShowcaseScreens, type ShowcaseUiState } from '../ui-wiring/showcaseUiState'
import type {
  ShowcaseExtraContact,
  ShowcaseScreenName,
  ShowcaseStoreProfile,
  ShowcaseStoreProfileDraft
} from '../showcaseUiContract'
import {
  type DraftExtraContact,
  nowMillis,
  createId,
  normalizeText,
  readPersistedStoreProfileDraft,
  writePersistedStoreProfileDraft,
  storeProfileFromCloud,
  storeProfileForEditing,
  storeProfileFromCachedProfile,
  storeProfileDraftFromProfile
} from './showcaseViewModelUtils'

export function useShowcaseStoreProfileState(
  storeId: string,
  defaultUiState: ShowcaseUiState,
  screen: ShowcaseScreenName,
  currentScreenRef: { readonly current: ShowcaseScreenName }
) {
  const [storeProfileCloud, setStoreProfileCloud] = useState<CloudStoreProfile | null>(null)

  const [storePwaProfileCloud, setStorePwaProfileCloud] = useState<CloudStorePwaProfile | null>(null)

  const [storeProfile, setStoreProfile] = useState<ShowcaseStoreProfile | null>(() => {
    const cachedProfile = loadStoreProfileFromStorage(storeId)

    return cachedProfile
      ? storeProfileFromCachedProfile(cachedProfile)
      : storeProfileFromCloud(null)
  })

  const [storeProfileDraft, setStoreProfileDraft] = useState<ShowcaseStoreProfileDraft | null>(() => {
    const persisted = readPersistedStoreProfileDraft(storeId)
    if (persisted) return persisted

    const cachedProfile = loadStoreProfileFromStorage(storeId)
    const sourceProfile = cachedProfile
      ? storeProfileFromCachedProfile(cachedProfile)
      : storeProfileFromCloud(null)

    return storeProfileDraftFromProfile(sourceProfile)
  })

  const [storeProfileServices, setStoreProfileServices] = useState<string[]>(() => {
    return loadStoreProfileFromStorage(storeId)?.services || defaultUiState.storeProfileServices
  })

  const [storeProfileExtraContacts, setStoreProfileExtraContacts] = useState<ShowcaseExtraContact[]>(() => {
    return loadStoreProfileFromStorage(storeId)?.extraContacts || defaultUiState.storeProfileExtraContacts
  })

  const [draftStoreProfileServices, setDraftStoreProfileServices] = useState<string[]>(() => {
    return loadStoreProfileFromStorage(storeId)?.services || defaultUiState.draftStoreProfileServices
  })

  const [draftStoreProfileExtraContacts, setDraftStoreProfileExtraContacts] = useState<DraftExtraContact[]>(() => {
    const cachedContacts = loadStoreProfileFromStorage(storeId)?.extraContacts || []

    if (!cachedContacts.length) return defaultUiState.draftStoreProfileExtraContacts

    return cachedContacts.map((item, index) => ({
      id: `cached_extra_contact_${index + 1}`,
      name: item.name,
      value: item.value
    }))
  })

  const [storeProfileCoverUrl, setStoreProfileCoverUrl] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.coverUrl || defaultUiState.storeProfileCoverUrl
  })

  const [storeProfileLogoUrl, setStoreProfileLogoUrl] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.logoUrl || defaultUiState.storeProfileLogoUrl
  })

  const [draftStoreProfileCoverUrl, setDraftStoreProfileCoverUrl] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.coverUrl || defaultUiState.draftStoreProfileCoverUrl
  })

  const [draftStoreProfileLogoUrl, setDraftStoreProfileLogoUrl] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.logoUrl || defaultUiState.draftStoreProfileLogoUrl
  })

  const [draftStoreProfileDescription, setDraftStoreProfileDescription] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.description || defaultUiState.draftStoreProfileDescription
  })

  const [draftBusinessStatus, setDraftBusinessStatus] = useState(() => {
    return loadStoreProfileFromStorage(storeId)?.businessStatus || defaultUiState.draftBusinessStatus
  })

  const [isEditingStoreProfile, setIsEditingStoreProfile] = useState(defaultUiState.isEditingStoreProfile)

  const isEditingStoreProfileRef = useRef(defaultUiState.isEditingStoreProfile)

  const storeProfileDraftDirtyRef = useRef(false)
  const storeProfileEditVersionRef = useRef<string | null>(null)
  const storeProfileSaveInFlightRef = useRef(false)

  const [isSavingStoreProfile, setIsSavingStoreProfile] = useState(defaultUiState.isSavingStoreProfile)

  const [isRefreshingStoreProfile, setIsRefreshingStoreProfile] = useState(false)

  const [storeProfileSaveError, setStoreProfileSaveError] = useState<string | null>(defaultUiState.storeProfileSaveError)

  const [storeProfileLogoUploadError, setStoreProfileLogoUploadError] = useState<string | null>(null)

  const [storeProfileCoverUploadError, setStoreProfileCoverUploadError] = useState<string | null>(null)

  const [storeProfileSaveSuccess, setStoreProfileSaveSuccess] = useState(defaultUiState.storeProfileSaveSuccess)

  useEffect(() => {
    isEditingStoreProfileRef.current = isEditingStoreProfile
  }, [isEditingStoreProfile])

  function markStoreProfileDraftDirty(): void {
    storeProfileDraftDirtyRef.current = true
  }

  function resetStoreProfileDraftDirty(): void {
    storeProfileDraftDirtyRef.current = false
  }

  function shouldProtectStoreProfileDraftFromExternalHydration(): boolean {
    return currentScreenRef.current === ShowcaseScreens.StoreProfile &&
      isEditingStoreProfileRef.current &&
      (storeProfileDraftDirtyRef.current || storeProfileSaveInFlightRef.current)
  }

  function parseJsonStringArray(value: string | null | undefined): string[] {
    if (!value) return []

    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) {
        return parsed
          .map(item => String(item || '').trim())
          .filter(Boolean)
      }
    } catch {
      return value
        .split(',')
        .map(item => item.trim())
        .filter(Boolean)
    }

    return []
  }

  function parseExtraContacts(value: string | null | undefined): ShowcaseExtraContact[] {
    if (!value) return []

    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) return []

      return parsed.map((item, index) => {
        if (!item || typeof item !== 'object') {
          return {
            id: `extra_contact_${index + 1}`,
            name: '',
            value: ''
          }
        }

        const record = item as Record<string, unknown>

        return {
          id: normalizeText(record.id, `extra_contact_${index + 1}`),
          name: normalizeText(record.name),
          value: normalizeText(record.value)
        }
      })
    } catch {
      return []
    }
  }

  function serializeExtraContacts(items: Array<ShowcaseExtraContact | DraftExtraContact>): string {
    return JSON.stringify(
      items.map(item => ({
        id: item.id || createId('extra_contact'),
        name: item.name,
        value: item.value
      }))
    )
  }

  function serializeServices(items: string[]): string {
    return JSON.stringify(
      items
        .map(item => item.trim())
        .filter(Boolean)
    )
  }

  function applyCloudStoreProfile(profile: CloudStoreProfile | null): void {
    const nextStoreProfile = storeProfileFromCloud(profile)
    const editingProfile = storeProfileForEditing(profile)
    const services = parseJsonStringArray(profile?.servicesJson)
    const extraContacts = parseExtraContacts(profile?.extraContactsJson)
    const shouldProtectDraft = shouldProtectStoreProfileDraftFromExternalHydration()

    setStoreProfileCloud(profile)
    setStoreProfile(nextStoreProfile)
    setStoreProfileServices(services)
    setStoreProfileExtraContacts(extraContacts)
    setStoreProfileCoverUrl(profile?.coverUrl || '')
    setStoreProfileLogoUrl(profile?.logoUrl || '')

    if (!shouldProtectDraft) {
      setDraftStoreProfileCoverUrl(profile?.coverUrl || '')
      setDraftStoreProfileLogoUrl(profile?.logoUrl || '')
      setDraftStoreProfileDescription(profile?.defaultTexts?.description ?? profile?.description ?? '')
      setDraftBusinessStatus(profile?.defaultTexts?.businessStatus ?? profile?.businessStatus ?? '')
      setDraftStoreProfileServices(services)
      setDraftStoreProfileExtraContacts(
        extraContacts.map((item, index) => ({
          id: item.id || `extra_contact_${index + 1}`,
          name: item.name,
          value: item.value
        }))
      )
    }

    const currentScreen = currentScreenRef.current
    if (currentScreen === ShowcaseScreens.StoreProfileView) {
      setStoreProfileDraft(null)
      return
    }

    if (shouldProtectDraft) return

    const persistedDraft = readPersistedStoreProfileDraft(storeId)
    if (currentScreen === ShowcaseScreens.StoreProfile && persistedDraft) {
      setStoreProfileDraft(persistedDraft)
    } else if (currentScreen === ShowcaseScreens.StoreProfile) {
      if (isEditingStoreProfileRef.current && profile) storeProfileEditVersionRef.current = profile.version || null
      setStoreProfileDraft(storeProfileDraftFromProfile(editingProfile))
    }
  }

  function buildCloudStoreProfileFromDraft(): CloudStoreProfile {
    const draft = storeProfileDraft || storeProfile || storeProfileFromCloud(storeProfileCloud)

    return {
      storeId,
      title: draft.displayName,
      subtitle: draft.tagline,
      description: draftStoreProfileDescription,
      address: draft.address,
      hours: draft.businessHours,
      mapUrl: draft.mapUrl,
      extraContactsJson: serializeExtraContacts(draftStoreProfileExtraContacts),
      servicesJson: serializeServices(draftStoreProfileServices),
      coverUrl: draftStoreProfileCoverUrl,
      logoUrl: draftStoreProfileLogoUrl,
      businessStatus: draftBusinessStatus,
      updatedAt: nowMillis()
    }
  }

  function persistStoreProfileDraft(): void {
    if (!storeProfileDraft || !storeProfileDraftDirtyRef.current) return
    writePersistedStoreProfileDraft(storeId, storeProfileDraft)
  }

  return {
    storeProfileCloud,
    storeProfileEditVersionRef,
    storeProfileSaveInFlightRef,
    setStoreProfileCloud,
    storePwaProfileCloud,
    setStorePwaProfileCloud,
    storeProfile,
    setStoreProfile,
    storeProfileDraft,
    setStoreProfileDraft,
    storeProfileServices,
    setStoreProfileServices,
    storeProfileExtraContacts,
    setStoreProfileExtraContacts,
    draftStoreProfileServices,
    setDraftStoreProfileServices,
    draftStoreProfileExtraContacts,
    setDraftStoreProfileExtraContacts,
    storeProfileCoverUrl,
    setStoreProfileCoverUrl,
    storeProfileLogoUrl,
    setStoreProfileLogoUrl,
    draftStoreProfileCoverUrl,
    setDraftStoreProfileCoverUrl,
    draftStoreProfileLogoUrl,
    setDraftStoreProfileLogoUrl,
    draftStoreProfileDescription,
    setDraftStoreProfileDescription,
    draftBusinessStatus,
    setDraftBusinessStatus,
    isEditingStoreProfile,
    setIsEditingStoreProfile,
    isSavingStoreProfile,
    setIsSavingStoreProfile,
    isRefreshingStoreProfile,
    setIsRefreshingStoreProfile,
    storeProfileSaveError,
    setStoreProfileSaveError,
    storeProfileLogoUploadError,
    setStoreProfileLogoUploadError,
    storeProfileCoverUploadError,
    setStoreProfileCoverUploadError,
    storeProfileSaveSuccess,
    setStoreProfileSaveSuccess,
    markStoreProfileDraftDirty,
    resetStoreProfileDraftDirty,
    shouldProtectStoreProfileDraftFromExternalHydration,
    parseJsonStringArray,
    parseExtraContacts,
    serializeExtraContacts,
    serializeServices,
    applyCloudStoreProfile,
    buildCloudStoreProfileFromDraft,
    persistStoreProfileDraft
  }
}
type ShowcaseStoreProfileUiInput = {
  bottomBarState: { showAppointments: boolean; showChatDot: boolean; showBookingsDot: boolean; showAnnouncementsDot: boolean; }
  isAdminLoggedIn: boolean
  storeProfileForUi: ShowcaseStoreProfile
  storeProfileCloud: CloudStoreProfile | null
  draftStoreProfileDescription: string
  storeProfileServices: string[]
  storeProfileExtraContacts: ExtraContact[]
  draftBusinessStatus: string
  storePwaProfileCloud: CloudStorePwaProfile | null
  assemblyAppName: string | null
  assemblyMerchantEmail: string | null
  assemblyPrivacyUrl: string | null
  storeId: string
  storeProfileLogoUrl: string
  storeProfileCoverUrl: string
  isEditingStoreProfile: boolean
  storeProfileDraftForUi: ShowcaseStoreProfileDraft | null
  draftStoreProfileLogoUrl: string
  draftStoreProfileCoverUrl: string
  draftStoreProfileServices: string[]
  draftStoreProfileExtraContacts: DraftExtraContact[]
  storeProfileSaveError: string | null
  storeProfileLogoUploadError: string | null
  storeProfileCoverUploadError: string | null
  isSavingStoreProfile: boolean
  isRefreshingStoreProfile: boolean
  statusMessage: string | null
  storeProfileSaveSuccess: boolean
  hasUnsavedStoreProfileDraft: () => boolean
  storeProfilePendingExitTarget: "back" | "home" | null
}

export function buildShowcaseStoreProfileUiState(input: ShowcaseStoreProfileUiInput): ShowcaseStoreProfileUiState {
  const {
    bottomBarState,
    isAdminLoggedIn,
    storeProfileForUi,
    storeProfileCloud,
    draftStoreProfileDescription,
    storeProfileServices,
    storeProfileExtraContacts,
    draftBusinessStatus,
    storePwaProfileCloud,
    assemblyAppName,
    assemblyMerchantEmail,
    assemblyPrivacyUrl,
    storeId,
    storeProfileLogoUrl,
    storeProfileCoverUrl,
    isEditingStoreProfile,
    storeProfileDraftForUi,
    draftStoreProfileLogoUrl,
    draftStoreProfileCoverUrl,
    draftStoreProfileServices,
    draftStoreProfileExtraContacts,
    storeProfileSaveError,
    storeProfileLogoUploadError,
    storeProfileCoverUploadError,
    isSavingStoreProfile,
    isRefreshingStoreProfile,
    statusMessage,
    storeProfileSaveSuccess,
    hasUnsavedStoreProfileDraft,
    storeProfilePendingExitTarget,
  } = input

  const logoSource = { logoUrl: storeProfileLogoUrl, logoImageVariants: storeProfileCloud?.logoImageVariants ?? null }
  const logoUrl = selectStoreLogoUrl(logoSource) || storeProfileLogoUrl
  const covers = storeProfileCoverUrl.replace(/\\n/g, '\n').split('\n').map(url => url.trim()).filter(Boolean)

  return {
    bottomBar: bottomBarState,

    canEdit: isAdminLoggedIn,

    title: storeProfileForUi.displayName,
    subtitle: storeProfileForUi.tagline,
    description: storeProfileCloud?.description || draftStoreProfileDescription || '',
    services: storeProfileServices,
    extraContacts: storeProfileExtraContacts,

    address: storeProfileForUi.address,
    hours: storeProfileForUi.businessHours,
    mapUrl: storeProfileForUi.mapUrl,
    businessStatus: storeProfileCloud?.businessStatus || draftBusinessStatus || '',

    appName: storePwaProfileCloud?.appName || assemblyAppName || 'App',
    versionName: SHOWCASE_APP_VERSION,
    merchantEmail: storePwaProfileCloud?.merchantEmail || assemblyMerchantEmail || 'Not provided',
    privacyUrl: assemblyPrivacyUrl || `/privacy/${encodeURIComponent(storeId)}`,
    poweredByUrl: SHOWCASE_OFFICIAL_WEBSITE_URL,

    draftBusinessStatus,

    logoUrl,
    coverUrl: storeProfileCoverUrl,
    imageDisplay: {
      coverUrl: storeProfileCoverUrl,
      logoUrl,
      logoPreviewUrl: selectStoreLogoPreviewUrl(logoSource) || logoUrl,
      covers,
      coverDisplayUrls: covers.map(url =>
        selectImageVariantUrl(variantsForImageUrl(url, storeProfileCloud?.coverImageVariants), 'list') || url)
    },
    logoImageVariants: storeProfileCloud?.logoImageVariants ?? null,
    coverImageVariants: storeProfileCloud?.coverImageVariants ?? null,

    openStatusText: storeProfileCloud?.businessStatus || draftBusinessStatus || '',
    isOpenNow: null,

    isEditing: isEditingStoreProfile,
    draftTitle: storeProfileDraftForUi?.displayName || '',
    draftSubtitle: storeProfileDraftForUi?.tagline || '',
    draftDescription: draftStoreProfileDescription,
    draftAddress: storeProfileDraftForUi?.address || '',
    draftHours: storeProfileDraftForUi?.businessHours || '',
    draftMapUrl: storeProfileDraftForUi?.mapUrl || '',
    draftLogoUrl: draftStoreProfileLogoUrl,
    draftCoverUrl: draftStoreProfileCoverUrl,
    draftServices: draftStoreProfileServices,
    draftExtraContacts: draftStoreProfileExtraContacts,

    validationError: storeProfileSaveError,
    logoUploadErrorMessage: storeProfileLogoUploadError,
    coverUploadErrorMessage: storeProfileCoverUploadError,

    isSaving: isSavingStoreProfile,
    isRefreshing: isRefreshingStoreProfile,
    statusMessage,
    errorMessage: storeProfileSaveError,
    successMessage: storeProfileSaveSuccess ? 'Store profile saved.' : null,
    hasUnsavedChanges: hasUnsavedStoreProfileDraft(),
    pendingExitTarget: storeProfilePendingExitTarget
  }
}
