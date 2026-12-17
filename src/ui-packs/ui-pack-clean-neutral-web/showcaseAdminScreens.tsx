'use client'

export { ShowcaseEditDish } from './showcaseEditDishScreen'

export { ShowcaseAdminItems } from './showcaseAdminItemsScreen'
export { ShowcaseAdminCategories } from './showcaseAdminCategoriesScreen'

export { ShowcaseAdmin } from './showcaseAdminHomeScreen'

import React from 'react'
import type {
  ShowcaseAdminAppointmentsActions,
  ShowcaseAdminAppointmentsUiState,
  ShowcaseAnnouncementCard,
  ShowcaseAnnouncementEditActions,
  ShowcaseAnnouncementEditUiState,
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState,
  ShowcaseAppointmentCard,
  ShowcaseAppointmentsActions,
  ShowcaseAppointmentsUiState,
  ShowcaseChangePasswordActions,
  ShowcaseChangePasswordUiState,
  ShowcaseChatActions,
  ShowcaseChatAppointmentShare,
  ShowcaseChatMediaActions,
  ShowcaseChatMessage,
  ShowcaseChatProductShare,
  ShowcaseChatThreadSummaryUi,
  ShowcaseChatUiState,
  ShowcaseCustomerBookingsActions,
  ShowcaseCustomerBookingsUiState,
  ShowcaseDetailActions,
  ShowcaseDetailUiState,
  ShowcaseFavoriteCard,
  ShowcaseFavoritesActions,
  ShowcaseFavoritesUiState,
  ShowcaseHomeActions,
  ShowcaseHomeDish,
  ShowcaseHomeUiState,
  ShowcaseLoginActions,
  ShowcaseLoginUiState,
  ShowcaseMerchantChatListActions,
  ShowcasePaginationUiState,
  ShowcaseStoreProfileActions,
  ShowcaseStoreUnavailableUiState,
  ShowcaseStoreProfileUiState
} from '@/contracts/showcase-ui'
import { getDishPrice, getDishTitle } from '@/features/feature-showcase-web/showcaseModels'
import {
  selectAnnouncementCoverUrl,
  selectChatImageUrls,
  selectDishImageUrl,
  selectShowcaseImageBlurDataUrl,
  selectShowcaseImageVariantList,
  selectStoreCoverUrl,
  selectStoreLogoUrl
} from '@/features/feature-showcase-web/showcaseImageVariants'
import {
  mapMarkerSvgUrl,
  BackHomeActions,
  BottomActions,
  ShowcaseBottomBarTab,
  NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NdjcBottomBarHostContext,
  cx,
  dishImage,
  priceText,
  NDJC_GLOBAL_UI_TOKENS,
  sortLabel,
  APK_FILTER_UI,
  apkFilterLazyRowStyle,
  apkFilterChipBaseStyle,
  apkFilterChipStyle,
  apkSortNavOuterItemStyle,
  apkSortNavItemStyle,
  apkSortNavTextStyle,
  apkSmallActiveChipTextStyle,
  apkSheetBackdropStyle,
  apkSheetSurfaceStyle,
  apkSheetHeaderRootStyle,
  apkSheetHeaderRowStyle,
  apkSheetHeaderCopyStyle,
  apkSheetHeaderTitleStyle,
  apkSheetHeaderSubtitleStyle,
  apkSheetDividerStyle,
  apkSheetCloseButtonStyle,
  apkSheetContentStyle,
  apkSheetDragHandleWrapStyle,
  apkSheetDragHandleStyle,
  apkSheetFooterStyle,
  apkVisuallyHiddenStyle,
  APK_MEDIA_UI,
  apkImageRootStyle,
  apkImageFillStyle,
  apkImagePlaceholderStyle,
  apkImageFailurePlaceholderStyle,
  apkImageFailureIconStyle,
  apkImageFailureTextStyle,
  apkImageShimmerLayerStyle,
  apkImageShimmerKeyframes,
  apkEditableImageTileStyle,
  apkUploadTileStyle,
  apkRemoveCornerButtonStyle,
  apkEditableGridStyle,
  apkFullscreenBackdropStyle,
  apkFullscreenTopActionsStyle,
  apkFullscreenDownloadButtonStyle,
  apkFullscreenCloseButtonStyle,
  apkFullscreenCloseIconStyle,
  apkFullscreenImageStyle,
  apkFullscreenPagerButtonStyle,
  apkFullscreenPageIndicatorStyle,
  APK_STORE_PROFILE_UI,
  apkStoreSectionStyle,
  apkStoreSectionHeaderStyle,
  apkStoreSectionHeaderBarStyle,
  apkStoreSectionTitleStyle,
  apkStoreBodyTextStyle,
  apkStoreMutedTextStyle,
  apkStoreLabelStyle,
  apkStoreValueStyle,
  apkStoreInfoLineButtonStyle,
  apkStoreCardSurfaceStyle,
  apkStoreContactCardStyle,
  StoreProfileSectionHeader,
  APK_EDIT_ITEM_UI,
  APK_STORE_EDIT_UI,
  apkStoreEditSectionTitleStyle,
  apkStoreEditSectionSubtitleStyle,
  apkStoreEditSectionBottomSpacerStyle,
  apkStoreEditColumnStyle,
  apkStoreEditRowStyle,
  apkStoreEditRemoveRowStyle,
  apkStoreEditRemoveButtonStyle,
  apkStoreEditLabelStyle,
  apkStoreEditCardStyle,
  apkStoreEditPickerHeaderStyle,
  apkStoreEditPickerTitleStyle,
  apkStoreEditPickerHintStyle,
  APK_APPOINTMENT_UI,
  apkAppointmentColumnStyle,
  apkAppointmentDetailLineStyle,
  apkAppointmentDetailLabelStyle,
  apkAppointmentDetailValueStyle,
  apkAppointmentDatePillStyle,
  apkAppointmentFlowRowStyle,
  apkAppointmentSectionTitleStyle,
  apkAppointmentSheetSurfaceStyle,
  apkAppointmentSheetContentStyle,
  apkAppointmentCalendarGridStyle,
  apkAppointmentSubmitInfoBoxStyle,
  apkAppointmentWarningBoxStyle,
  appointmentDetailTimeText,
  appointmentListTimeText,
  apkShellScreenStyle,
  apkPhoneSurfaceStyle,
  apkUnifiedBackgroundSurfaceStyle,
  apkWhiteCardStyle,
  apkBackButtonStyle,
  apkBackButtonIconWrapStyle,
  apkBackButtonTextIconStyle,
  NdjcBackArrowSvgIcon,
  apkTopNavOverlayStyle,
  apkBgCircleStyle,
  apkPullRefreshRootStyle,
  apkPullRefreshIndicatorWrapStyle,
  apkPullRefreshIndicatorStyle,
  apkPullRefreshHintStyle,
  apkPullRefreshHintPillStyle,
  apkHomeEntryOverlayStyle,
  apkScreenHeaderStyle,
  apkTitleBlockStyle,
  apkScreenContentStyle,
  APK_HOME_PAGE_UI,
  APK_PAGE_SHELL_UI,
  apkHomeRootStyle,
  apkHomeControlsStyle,
  apkHomeControlsGapStyle,
  apkHomeTagsWrapStyle,
  apkHomeSortWrapStyle,
  apkHomeCategoryWrapStyle,
  apkHomeListStyle,
  apkHomeGridRowStyle,
  apkHomeGridPlaceholderStyle,
  apkHomeBottomBarHostStyle,
  apkHomeEmptyWrapStyle,
  apkHomeRefreshIndicatorWrapStyle,
  APK_DETAIL_PAGE_UI,
  apkDetailRootStyle,
  apkDetailScrollStyle,
  apkDetailHeroStyle,
  apkDetailHeroImageButtonStyle,
  apkDetailHeroCounterStyle,
  apkDetailHeaderRowStyle,
  apkDetailFavoriteWrapStyle,
  apkPickBadgeStyle,
  apkPickBadgeIconStyle,
  apkPickBadgeTextStyle,
  ApkPickBadgeIcon,
  ApkHiddenBadgeIcon,
  NdjcItemStatusBadge,
  NdjcItemStatusBadgeRow,
  apkDetailPickBadgeStyle,
  apkDetailPickBadgeTextStyle,
  apkDetailFavoriteButtonStyle,
  DetailFavoriteIcon,
  apkDetailContentStyle,
  apkDetailTitleBlockStyle,
  apkDetailHeroActionsStyle,
  apkDetailHeroActionItemStyle,
  apkDetailHeroActionButtonStyle,
  apkDetailHeroActionLabelStyle,
  NdjcDetailHeroActionButton,
  apkDetailTitleStyle,
  apkDetailPriceRowStyle,
  apkDetailPrimaryPriceStyle,
  apkDetailNormalPriceStyle,
  apkDetailOriginalPriceStyle,
  apkDetailDividerStyle,
  apkDetailSectionStyle,
  apkDetailSectionLabelStyle,
  apkDetailDescriptionStyle,
  apkDetailShowMoreButtonStyle,
  apkDetailTagsRowStyle,
  APK_HOME_NAV_UI,
  APK_CORE_UI,
  apkTopSearchOuterStyle,
  apkTopSearchBarStyle,
  apkTopSearchInnerRowStyle,
  apkTopSearchInputWrapStyle,
  apkTopSearchIconStyle,
  apkTopSearchInputStyle,
  apkTopSearchFilterButtonStyle,
  apkTopSearchRoundButtonStyle,
  NdjcSearchOutlinedIcon,
  NdjcAccountCircleOutlinedIcon,
  NdjcTopSearchStorefrontIcon,
  NdjcStorefrontIcon,
  NdjcChatBubbleIcon,
  NdjcBookingsIcon,
  NdjcNotificationsIcon,
  NdjcBookmarkIcon,
  apkBottomBarStyle,
  apkBottomBarDividerStyle,
  apkBottomBarRowStyle,
  apkBottomTabStyle,
  apkBottomTabIconBoxStyle,
  apkBottomTabIconStyle,
  apkBottomTabDotStyle,
  apkBottomTabLabelStyle,
  apkPrimaryButtonStyle,
  apkPillButtonStyle,
  apkAdminActionButtonStyle,
  apkControlPillButtonStyle,
  apkInlineTabStyle,
  apkDialogBackdropStyle,
  apkDialogSurfaceStyle,
  apkDialogTitleStyle,
  apkDialogMessageStyle,
  apkDialogContentStyle,
  apkDialogTextButtonStyle,
  apkDialogActionsStyle,
  apkInlineEmptyStateRootStyle,
  apkInlineEmptyStateColumnStyle,
  apkInlineEmptyStateTitleStyle,
  apkInlineEmptyStateMessageStyle,
  apkNoMoreListFooterStyle,
  apkSnackbarHostStyle,
  apkSnackbarSurfaceStyle,
  apkSnackbarTextStyle,
  apkSyncErrorBannerOuterStyle,
  apkSyncErrorBannerSurfaceStyle,
  apkSyncErrorBannerTextStyle,
  apkSyncErrorBannerButtonStyle,
  APK_CHAT_UI,
  apkChatScreenStyle,
  apkConversationSurfaceStyle,
  apkConversationTopBarStyle,
  apkConversationTitleBlockStyle,
  apkConversationTitleStyle,
  apkConversationSubtitleStyle,
  apkConversationBodyStyle,
  apkConversationFooterStyle,
  apkConversationToolbarStyle,
  apkChatInputShellStyle,
  apkChatTextareaStyle,
  apkChatToolButtonStyle,
  apkChatPlusMenuStyle,
  apkChatPlusMenuItemStyle,
  apkChatMessageRowStyle,
  apkChatMessageContentRowStyle,
  apkChatRetryButtonStyle,
  apkChatRetryIconStyle,
  NDJC_CHAT_RETRY_BUTTON_PREVIEW,
  apkChatMessageStackStyle,
  apkChatFailedBubbleRowStyle,
  apkChatBubbleOnlyStackStyle,
  apkChatRichRetryBubbleHostStyle,
  apkChatRichRetryButtonOverlayStyle,
  NdjcChatMessageMenuPlacement,
  apkChatMessageMenuStyle,
  apkChatMessageMenuItemStyle,
  apkChatTextBubbleStyle,
  apkChatTextStyle,
  apkChatTimeTextStyle,
  apkChatImageButtonBaseStyle,
  apkProductBubbleStyle,
  apkChatProductCardShellStyle,
  apkPendingProductBarStyle,
  apkPendingProductSideBarStyle,
  apkPendingProductActionColumnStyle,
  apkPendingProductIconButtonStyle,
  apkPendingProductPreviewCardStyle,
  apkQuotedProductBarStyle,
  apkChatQuoteBlockStyle,
  apkChatQuoteBlockRailStyle,
  getNdjcChatMeasureContext,
  getApkChatViewportWidthPx,
  measureChatTextWidthPx,
  computeApkChatTextQuoteContentWidthPx,
  apkChatRichBubbleFrameStyle,
  apkChatFindBarStyle,
  apkMerchantThreadRowStyle,
  APK_ANNOUNCEMENT_UI,
  apkHomeMediaCardStyle,
  apkHomeMediaCardButtonStyle,
  apkHomeMediaImageWrapStyle,
  apkHomeMediaBodyStyle,
  apkHomeMediaTitleStyle,
  apkHomePriceRowStyle,
  apkHomePrimaryPriceStyle,
  apkHomeSecondaryPriceStyle,
  apkHomeBadgeStyle,
  apkHomeBadgeTextStyle,
  apkHomeFavoriteOverlayStyle,
  apkHomeFavoriteIconStyle,
  apkCatalogCardStyle,
  apkCatalogMainButtonStyle,
  apkCatalogMediaStyle,
  apkCatalogBodyStyle,
  apkCatalogTitleStyle,
  apkCatalogSpacerStyle,
  apkCatalogPriceStackStyle,
  apkCatalogPriceRowStyle,
  apkCatalogPriceStyle,
  apkCatalogOriginalPriceStyle,
  apkCatalogMetaTextStyle,
  apkCatalogCategoryChipStyle,
  apkAdminCatalogBottomStackStyle,
  apkAdminCatalogPriceMetaRowStyle,
  apkAdminCatalogViewsStyle,
  apkAnnouncementTimePillStyle,
  apkAnnouncementFeedCardStyle,
  apkAnnouncementFeedImageButtonStyle,
  apkAnnouncementFeedPlaceholderStyle,
  apkAnnouncementFeedInnerStyle,
  apkAnnouncementFeedDividerStyle,
  apkAnnouncementMetaRowStyle,
  apkAnnouncementMetaTextStyle,
  apkAnnouncementExpandButtonStyle,
  apkAnnouncementExpandedBodyStyle,
  apkAnnouncementExpandedBodyOuterStyle,
  apkAnnouncementExpandedBodyInnerStyle,
  apkAnnouncementBodyTextStyle,
  NdjcAnnouncementExpandIcon,
  apkMutedTextStyle,
  titleForDish,
  categoryForDish,
  ScreenScaffold,
  ShowcaseBottomBar,
  ShowcaseBottomBarHost,
  NdjcCard,
  NdjcButton,
  NdjcTextField,
  NdjcPasswordVisibilityToggle,
  EmptyState,
  NoMoreFooter,
  NdjcIconButtonProps,
  NdjcDialogActions,
  NdjcSystemBars,
  NdjcSystemBarsTransparent,
  isNdjcInteractivePointerTarget,
  shouldSkipNdjcPullRefreshPointer,
  getNdjcKeyboardViewportHeightPx,
  getNdjcVisualViewportOffsetTopPx,
  syncNdjcKeyboardViewportCssVars,
  clearNdjcKeyboardViewportCssVars,
  NdjcChatKeyboardDebugPanel,
  NdjcUnifiedBackground,
  NDJC_TOP_SCROLL_FADE_MASK_HEIGHT,
  NDJC_TOP_SCROLL_FADE_MASK_COLOR,
  NDJC_TOP_SCROLL_FADE_MASK_TRANSPARENT_COLOR,
  NdjcTopScrollFadeMask,
  NdjcWhiteCard,
  NdjcHomeOutlineIcon,
  NdjcCardBackButton,
  NdjcTopNavOverlay,
  NdjcSpinner,
  NdjcPrimaryActionButton,
  NdjcAdminEntryIconName,
  NdjcAdminEntryIcon,
  NdjcControlPillButton,
  NdjcInlineTextTab,
  NdjcNoMoreListFooter,
  ndjcShouldLoadMoreFromScroll,
  ndjcShouldLoadOlderFromScroll,
  NdjcCollapsibleAdminHeaderOptions,
  NdjcCollapsibleAdminHeaderState,
  ndjcHandleLoadOlderScroll,
  NdjcSnackbarHost,
  NdjcSyncErrorBanner,
  normalizeStoreUnavailableLinkHref,
  renderStoreUnavailableMessageLine,
  NdjcStoreUnavailableOverlay,
  NdjcOfflineStatusBanner,
  notificationOptInMessageText,
  NdjcPwaUpdateBanner,
  NdjcNotificationOptInPanel,
  NdjcNotificationOptInFloatingButton,
  NdjcBaseDialog,
  DeleteConfirmDialogPreview,
  SheetHeader,
  SmallActiveChip,
  ActiveSortFilterRow,
  TopSearchBar,
  NdjcShimmerImage,
  FullscreenImagePreviewDialog,
  NdjcFullscreenImageViewerScreen,
  UploadTile,
  ImageTile,
  NdjcSingleEditableImage,
  NdjcHomeStyleMediaCard,
  NdjcLinkedCatalogItemCard,
  NdjcChatToolButton,
  MutedText,
  BgCircle,
  NdjcAdminPageProgressSlot,
  NdjcPullRefreshHintSpinner,
  NdjcPullRefreshContainer,
  NdjcCustomerPullRefreshContainer,
  withUsd,
  ndjcMoneyTrim2,
  colors,
  neuOutlinedTextFieldColors,
  requestExit,
  scrollToField,
  hasHalfFilled,
  normalizeAppointmentTimeText,
  splitAppointmentAvailableHours,
  appointmentTimeOptions,
  appointmentFilterDateLabel,
  appointmentHistoryDateLabel,
  appointmentCalendarMonthTitle,
  appointmentCalendarDateValue,
  moveHistoryCalendarMonth,
  parseTimeMsFromTimeText,
  NdjcParsedChatPayloadUi,
  NdjcProductCardUi,
  NdjcParsedQuoteUi,
  NDJC_QUOTE_START_UI,
  NDJC_QUOTE_END_UI,
  NDJC_PRODUCT_START_UI,
  NDJC_PRODUCT_END_UI,
  findBetween,
  parseNdjcProductBlock,
  parseNdjcQuotePayloadUi,
  parseNdjcChatPayloadUi,
  fallbackFindQuotedMessageId,
  chatProductShareFromParsedProduct,
  quotePreviewTextFromMessage,
  resetDragState,
  findTargetIndex,
  movePreview,
  rememberFindHighlightStyle,
  highlightQueryText,
  alignLastBubbleToFooterLine,
  DishListCard,
  FavSortChip,
  FavoritesSortChip,
  AppointmentDatePill,
  AppointmentTimeSettingRow,
  AppointmentHistoryDatePickerSheet,
  AppointmentDetailSectionTitle,
  AppointmentContactCopyLine,
  NdjcBottomTabVertical,
  NdjcStaticMapPreview,
  StoreProfileMapPreview,
  UniversalStoreCoverPlaceholderCard,
  UniversalStoreLogoPlaceholder,
  UniversalStoreBrandHeader,
  UniversalStoreEmptyInfoText,
  UniversalStoreAboutSection,
  UniversalStoreAppAboutSection,
  UniversalStoreLocationSection,
  UniversalStoreServicesSection,
  UniversalContactRow,
  UniversalStoreExtraContactsSection,
  ProfileReadOnlyRow,
  ProfileReadOnlyRowIfNotBlank,
  StoreExtraContactsEditorRow,
  StoreExtraContactsEditor,
  StoreOtherContactMethodsEditor,
  StoreServicesEditor,
  StoreProfileLogoPicker,
  StoreProfileCoverPicker,
  StoreProfileHeaderBlock,
  TagsFilterRow,
  HomeSortNavEqualRow,
  useNdjcHorizontalDragScroll,
  SectionDivider,
  AdminInlineSyncSpinner,
  AdminInlineSyncStatus,
  AdminTitleMediumText,
  EditItemModernTextField,
  EditItemSubmitButton,
  StoreSectionTitle,
  StoreInfoLine
} from './showcaseCommonComponents'

function ProfileField({
  label,
  value,
  onChange,
  multiline,
  enabled = true,
  isError = false,
  errorText,
  placeholder
}: {
  label: string
  value: string
  onChange: (value: string) => void
  multiline?: boolean
  enabled?: boolean
  isError?: boolean
  errorText?: string | null
  placeholder?: string
}) {
  return (
    <section
      className="ndjc-apk-field-block"
      style={{
        width: '100%',
        display: 'grid',
        gap: APK_STORE_EDIT_UI.fieldGap
      }}
    >
      <NdjcTextField
        label={label}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        multiline={multiline}
        disabled={!enabled}
        isError={isError}
        minLines={multiline ? 4 : 1}
      />

      {errorText ? (
        <p
          style={{
            margin: 0,
            color: APK_STORE_EDIT_UI.error80,
            fontSize: 12,
            lineHeight: 1.35,
            fontWeight: 400
          }}
        >
          {errorText}
        </p>
      ) : null}
    </section>
  )
}

function StoreEditSectionTitle({
  children,
  subtitle
}: {
  children: React.ReactNode
  subtitle?: string | null
}) {
  return (
    <section
      className="ndjc-store-edit-section-title"
      style={{
        width: '100%',
        display: 'grid',
        gap: 0
      }}
    >
      <h2 style={apkStoreEditSectionTitleStyle}>{children}</h2>

      {subtitle?.trim() ? (
        <p style={apkStoreEditSectionSubtitleStyle}>{subtitle}</p>
      ) : null}

      <div style={apkStoreEditSectionBottomSpacerStyle} aria-hidden="true" />
    </section>
  )
}

function StoreEditDescriptionCounterRow({
  current,
  max
}: {
  current: number
  max: number
}) {
  return (
    <section
      className="ndjc-store-edit-description-counter-row"
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center'
      }}
    >
      <span
        style={{
          flex: 1,
          minWidth: 0
        }}
      />

      <span
        style={{
          color: APK_STORE_EDIT_UI.black55,
          fontSize: APK_STORE_EDIT_UI.subtitleSize,
          lineHeight: APK_STORE_EDIT_UI.subtitleLineHeight,
          fontWeight: APK_STORE_EDIT_UI.subtitleWeight,
          whiteSpace: 'nowrap'
        }}
      >
        {current}/{max}
      </span>
    </section>
  )
}

const STORE_PROFILE_HOURS_MAX_BYTES = 100

function storeProfileUtf8ByteLength(value: string): number {
  let bytes = 0

  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0

    if (codePoint <= 0x7f) {
      bytes += 1
    } else if (codePoint <= 0x7ff) {
      bytes += 2
    } else if (codePoint <= 0xffff) {
      bytes += 3
    } else {
      bytes += 4
    }
  }

  return bytes
}

function trimStoreProfileTextToUtf8Bytes(value: string, maxBytes: number): string {
  let bytes = 0
  let endIndex = 0

  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0
    const charBytes = codePoint <= 0x7f
      ? 1
      : codePoint <= 0x7ff
        ? 2
        : codePoint <= 0xffff
          ? 3
          : 4

    if (bytes + charBytes > maxBytes) {
      break
    }

    bytes += charBytes
    endIndex += char.length
  }

  return value.slice(0, endIndex)
}

export function ShowcaseStoreProfileEdit({
  state,
  actions
}: {
  state: ShowcaseStoreProfileUiState
  actions: ShowcaseStoreProfileActions
}) {
  const [serviceDraft, setServiceDraft] = React.useState('')
  const [extraNewName, setExtraNewName] = React.useState('')
  const [extraNewValue, setExtraNewValue] = React.useState('')
  const [extraLocalError, setExtraLocalError] = React.useState<string | null>(null)
  const [isDraggingCoverImages, setIsDraggingCoverImages] = React.useState(false)
  const [imagePreview, setImagePreview] = React.useState<{
    images: string[]
    startIndex: number
  } | null>(null)

  const logoInputRef = React.useRef<HTMLInputElement | null>(null)
  const coverInputRef = React.useRef<HTMLInputElement | null>(null)
  const titleFieldRef = React.useRef<HTMLElement | null>(null)
  const addressFieldRef = React.useRef<HTMLElement | null>(null)
  const mapUrlFieldRef = React.useRef<HTMLElement | null>(null)
  const contactsFieldRef = React.useRef<HTMLElement | null>(null)

  const storeProfileErrorMessage = state.errorMessage || state.validationError || null
  const titleRequiredError = storeProfileErrorMessage === 'Store title is required.'
  const addressRequiredError = storeProfileErrorMessage === 'Address is required when Map URL is set.'
  const contactRequiredError = storeProfileErrorMessage === 'Contact name and value must both be filled, or both be empty.'
  const contactDuplicateError = storeProfileErrorMessage === 'This contact is already added.'
  const businessScopeDuplicateError = storeProfileErrorMessage === 'This business scope is already added.'
  const mapUrlInvalidError = storeProfileErrorMessage === 'Map URL must start with http:// or https://.'

  React.useEffect(() => {
    const target = titleRequiredError
      ? titleFieldRef.current
      : addressRequiredError
        ? addressFieldRef.current
        : mapUrlInvalidError
          ? mapUrlFieldRef.current
          : contactRequiredError
            ? contactsFieldRef.current
            : null

    if (!target) return

    target.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    })
  }, [titleRequiredError, addressRequiredError, mapUrlInvalidError, contactRequiredError])

  function openLogoPicker(): void {
    logoInputRef.current?.click()
  }

  function openCoverPicker(): void {
    coverInputRef.current?.click()
  }

  function handleLogoFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const file = Array.from(event.target.files || [])[0]

    if (file) {
      actions.onLogoImagePicked(file)
    }

    event.target.value = ''
  }

  function handleCoverFilesChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.target.files || [])

    if (files.length) {
      actions.onCoverImagesPicked(files)
    }

    event.target.value = ''
  }

  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-store-edit-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >


      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleLogoFileChange}
      />

      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={handleCoverFilesChange}
      />

      <section
        className="ndjc-apk-store-edit-scroll-column"
        style={{
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflowY: isDraggingCoverImages ? 'hidden' : 'auto',
          padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        <section
          className="ndjc-apk-store-edit-root-card"
          style={{
            width: '100%',
            maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
            alignSelf: 'center',
            boxSizing: 'border-box',
            background: 'transparent',
            boxShadow: 'none',
            borderRadius: 0,
            padding: 0
          }}
        >
          <section
            className="ndjc-apk-store-edit-card-column"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: 0
            }}
          >
            <h1
              style={{
                margin: 0,
                color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
                fontSize: APK_EDIT_ITEM_UI.titleFontSize,
                lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
                letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
                textRendering: 'geometricPrecision'
              }}
            >
              Edit Store Profile
            </h1>

            <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body70,
                fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
              }}
            >
              Update your public store information shown to customers.
            </p>

            <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="Displayed at the top of your public profile.">
              Brand
            </StoreEditSectionTitle>

            <section ref={titleFieldRef}>
              <ProfileField
                label="Title *"
                value={state.draftTitle}
                onChange={actions.onTitleChange}
                placeholder="Enter store title"
                isError={titleRequiredError}
                errorText={titleRequiredError ? 'Store title is required.' : null}
              />
            </section>

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <ProfileField
              label="Subtitle"
              value={state.draftSubtitle}
              onChange={actions.onSubtitleChange}
              placeholder="Enter short subtitle"
            />

            <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="This description appears in your public profile.">
              About
            </StoreEditSectionTitle>

            <ProfileField
              label="Description"
              value={state.draftDescription}
              onChange={actions.onDescriptionChange}
              placeholder="Describe your store"
              multiline
            />

            <StoreEditDescriptionCounterRow
              current={Math.min(state.draftDescription.length, 200)}
              max={200}
            />

            <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="List the services or categories you provide. Empty entries will not be saved.">
              Business Scope
            </StoreEditSectionTitle>

            <StoreServicesEditor
              services={state.draftServices}
              onChange={actions.onServiceChange}
              onRemove={actions.onRemoveService}
            />

            <div style={{ height: 10, flexShrink: 0 }} />

            <section
              className="ndjc-store-service-new-row"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: APK_EDIT_ITEM_UI.fieldGap
              }}
            >
              <NdjcTextField
                value={serviceDraft}
                onChange={value => {
                  setServiceDraft(value)
                }}
                label="Add new service"
                placeholder="Enter service name"
                singleLine
              />

              {businessScopeDuplicateError ? (
                <p
                  style={{
                    margin: '-10px 0 0 0',
                    color: APK_EDIT_ITEM_UI.error80,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  This business scope is already added.
                </p>
              ) : null}

              <section
                style={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)',
                  gap: APK_STORE_EDIT_UI.rowGap
                }}
              >
                <span aria-hidden="true" />
                <span aria-hidden="true" />

                <NdjcControlPillButton
                  active
                  tone="adminAction"
                  fullWidth
                  disabled={!serviceDraft.trim()}
                  onClick={() => {
                    const added = actions.onAddService(serviceDraft)

                    if (added) {
                      setServiceDraft('')
                    }
                  }}
                >
                  Add
                </NdjcControlPillButton>
              </section>
            </section>

            <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="If left empty, this section will not appear in your public profile.">
              Location & Hours
            </StoreEditSectionTitle>

            <section ref={addressFieldRef}>
              <ProfileField
                label="Address"
                value={state.draftAddress}
                onChange={actions.onAddressChange}
                placeholder="Enter store address"
                isError={addressRequiredError}
                errorText={addressRequiredError ? 'Address is required when Map URL is filled.' : null}
              />
            </section>

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <ProfileField
              label="Hours"
              value={state.draftHours}
              onChange={value => actions.onHoursChange(trimStoreProfileTextToUtf8Bytes(value, STORE_PROFILE_HOURS_MAX_BYTES))}
              placeholder={`Mon - Fri: 10:00 AM - 7:00 PM
Sat: 10:00 AM - 6:00 PM
Sun: Closed`}
              multiline
            />

            <StoreEditDescriptionCounterRow
              current={Math.min(storeProfileUtf8ByteLength(state.draftHours), STORE_PROFILE_HOURS_MAX_BYTES)}
              max={STORE_PROFILE_HOURS_MAX_BYTES}
            />

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <section ref={mapUrlFieldRef}>
              <ProfileField
                label="Map URL (optional)"
                value={state.draftMapUrl}
                onChange={actions.onMapUrlChange}
                placeholder="Paste map URL"
                isError={mapUrlInvalidError}
                errorText={mapUrlInvalidError ? 'Map URL must start with http:// or https://.' : null}
              />
            </section>

            <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="These details will be visible to customers in your profile.">
              Contact
            </StoreEditSectionTitle>

            <section ref={contactsFieldRef}>
              <StoreExtraContactsEditor>
                {state.draftExtraContacts.map(contact => (
                  <StoreExtraContactsEditorRow
                    key={contact.id}
                    name={contact.name}
                    value={contact.value}
                    onNameChange={value => actions.onExtraContactNameChange(contact.id, value)}
                    onValueChange={value => actions.onExtraContactValueChange(contact.id, value)}
                    onRemove={() => actions.onRemoveExtraContact(contact.id)}
                  />
                ))}

              <section
                className="ndjc-store-extra-contact-new-row"
                style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <section
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: `minmax(0, ${APK_STORE_EDIT_UI.nameColumnFlex}fr) minmax(0, ${APK_STORE_EDIT_UI.valueColumnFlex}fr)`,
                    gap: APK_STORE_EDIT_UI.rowGap,
                    alignItems: 'end'
                  }}
                >
                  <NdjcTextField
                    value={extraNewName}
                    onChange={value => {
                      setExtraNewName(value)
                      setExtraLocalError(null)
                    }}
                    placeholder="Contact name"
                    label="Name"
                    singleLine
                  />

                  <NdjcTextField
                    value={extraNewValue}
                    onChange={value => {
                      setExtraNewValue(value)
                      setExtraLocalError(null)
                    }}
                    placeholder="Phone, email, or link"
                    label="Value"
                    singleLine
                  />
                </section>

                {contactRequiredError || contactDuplicateError || extraLocalError ? (
                  <p
                    style={{
                      margin: 0,
                      color: APK_EDIT_ITEM_UI.error80,
                      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                      fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                    }}
                  >
                    {contactRequiredError
                      ? 'A contact item is incomplete (Name/Value). Please complete it or remove it before saving.'
                      : contactDuplicateError
                        ? 'This contact is already added.'
                        : extraLocalError}
                  </p>
                ) : null}

                <section
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)',
                    gap: APK_STORE_EDIT_UI.rowGap
                  }}
                >
                  <span aria-hidden="true" />
                  <span aria-hidden="true" />

                  <NdjcControlPillButton
                    active
                    tone="adminAction"
                    fullWidth
                    disabled={!extraNewName.trim() || !extraNewValue.trim()}
                    onClick={() => {
                      const name = extraNewName.trim()
                      const value = extraNewValue.trim()
                      const added = actions.onAddExtraContact(name, value)

                      if (added) {
                        setExtraNewName('')
                        setExtraNewValue('')
                      }
                    }}
                  >
                    Add
                  </NdjcControlPillButton>
                </section>
              </section>
              </StoreExtraContactsEditor>
            </section>

            <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

            <StoreEditSectionTitle subtitle="Images displayed in your public profile. The first cover image is featured prominently. Up to 9 images.">
              Media
            </StoreEditSectionTitle>

            <StoreProfileCoverPicker
              src={state.draftCoverUrl}
              enabled={!state.isSaving}
              errorMessage={state.coverUploadErrorMessage}
              onPick={openCoverPicker}
              onRemove={actions.onRemoveCover}
              onMove={actions.onMoveCover}
              onDraggingChange={value => {
                setIsDraggingCoverImages(value)
                actions.onCoverDraggingChange(value)
              }}
              onPreview={(images, startIndex) => {
                setImagePreview({
                  images,
                  startIndex
                })
              }}
            />

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <StoreProfileLogoPicker
              src={state.draftLogoUrl}
              enabled={!state.isSaving}
              errorMessage={state.logoUploadErrorMessage}
              onPick={openLogoPicker}
              onRemove={actions.onRemoveLogo}
              onPreview={(images, startIndex) => {
                setImagePreview({
                  images,
                  startIndex
                })
              }}
            />

            <div style={{ height: APK_EDIT_ITEM_UI.mediaGridTop, flexShrink: 0 }} />

            {storeProfileErrorMessage &&
            !titleRequiredError &&
            !addressRequiredError &&
            !mapUrlInvalidError &&
            !contactRequiredError &&
            !contactDuplicateError &&
            !businessScopeDuplicateError ? (
              <>
                <div style={{ height: 8, flexShrink: 0 }} />

                <p
                  className="ndjc-error-text"
                  style={{
                    margin: 0
                  }}
                >
                  {storeProfileErrorMessage}
                </p>
              </>
            ) : null}

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

            <NdjcControlPillButton
              active
              tone="adminAction"
              fullWidth
              disabled={state.isSaving}
              onClick={() => {
                const name = extraNewName.trim()
                const value = extraNewValue.trim()
                const halfFilled =
                  (name.length === 0 && value.length > 0) ||
                  (name.length > 0 && value.length === 0)

                if (halfFilled) {
                  setExtraLocalError('A contact item is incomplete (Name/Value). Please complete it or remove it before saving.')
                  contactsFieldRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center'
                  })
                  return
                }

                actions.onSave()
              }}
            >
              {state.isSaving ? 'Saving...' : 'Save'}
            </NdjcControlPillButton>

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonBottomGap, flexShrink: 0 }} />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body55,
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
              }}
            >
              Changes are saved immediately and reflected in your public profile.
            </p>
          </section>
        </section>
      </section>

      <NdjcSnackbarHost message={state.statusMessage || state.successMessage} />

      {imagePreview ? (
        <NdjcFullscreenImageViewerScreen
          images={imagePreview.images}
          startIndex={imagePreview.startIndex}
          onDismiss={() => setImagePreview(null)}
        />
      ) : null}

      {state.pendingExitTarget ? (
        <NdjcBaseDialog
          title="Discard unsaved changes?"
          message="You have unsaved merchant profile changes. Leave this page and discard them?"
          confirmText="Discard"
          dismissText="Stay"
          destructiveConfirm
          onConfirmClick={actions.onConfirmExit}
          onDismissClick={actions.onDismissExitConfirm}
          onDismissRequest={actions.onDismissExitConfirm}
        />
      ) : null}


    </NdjcUnifiedBackground>
  )
}

export function ShowcaseChangePassword({
  state,
  actions
}: {
  state: ShowcaseChangePasswordUiState
  actions: ShowcaseChangePasswordActions
}) {
  const [currentPasswordVisible, setCurrentPasswordVisible] = React.useState(false)
  const [nextPasswordVisible, setNextPasswordVisible] = React.useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = React.useState(false)

  const currentPasswordReady = state.current.trim().length > 0
  const nextPasswordReady = state.next.trim().length >= 8
  const confirmPasswordReady = state.confirm.trim().length > 0
  const passwordsMatch = state.next === state.confirm
  const canSubmitPasswordChange = currentPasswordReady && nextPasswordReady && confirmPasswordReady && passwordsMatch && !state.isSaving

  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-change-password-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-apk-change-password-content"
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          minHeight: 0,
          padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
          boxSizing: 'border-box',
          overflowY: 'auto',
          overflowX: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        <section
          className="ndjc-apk-login-card"
          style={{
            width: '100%',
            maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
            alignSelf: 'center',
            boxSizing: 'border-box',
            background: 'transparent',
            boxShadow: 'none',
            borderRadius: 0,
            padding: 0
          }}
        >
          <section
            className="ndjc-apk-change-password-column"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch'
            }}
          >
            <h1
              style={{
                margin: 0,
                color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
                fontSize: APK_EDIT_ITEM_UI.titleFontSize,
                lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
                letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
                textRendering: 'geometricPrecision'
              }}
            >
              Change password
            </h1>

            <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body70,
                fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
              }}
            >
              Update your credentials for this account.
            </p>

            <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

            <NdjcTextField
              value={state.current}
              onChange={actions.onCurrentChange}
              label="Current password"
              placeholder="Enter current password"
              type={currentPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="current-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={currentPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setCurrentPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <NdjcTextField
              value={state.next}
              onChange={actions.onNextChange}
              label="New password"
              placeholder="Enter new password"
              type={nextPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="new-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={nextPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setNextPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: 6, flexShrink: 0 }} />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body55,
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
              }}
            >
              Use at least 8 characters. Avoid common passwords.
            </p>

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <NdjcTextField
              value={state.confirm}
              onChange={actions.onConfirmChange}
              label="Confirm new password"
              placeholder="Confirm new password"
              type={confirmPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="new-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={confirmPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setConfirmPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: 4, flexShrink: 0 }} />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body55,
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
              }}
            >
              Must match the new password.
            </p>

            {state.error ? (
              <>
                <div style={{ height: 10, flexShrink: 0 }} />

                <p
                  className="ndjc-error-text"
                  style={{
                    margin: 0,
                    color: APK_EDIT_ITEM_UI.error80,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.error}
                </p>
              </>
            ) : null}

            {state.success ? (
              <>
                <div style={{ height: 10, flexShrink: 0 }} />

                <p
                  style={{
                    margin: 0,
                    color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.success}
                </p>
              </>
            ) : null}

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

            <NdjcControlPillButton
              active
              tone="adminAction"
              fullWidth
              disabled={!canSubmitPasswordChange || state.isSaving}
              onClick={actions.onSubmit}
            >
              {state.isSaving ? 'Updating...' : 'Update password'}
            </NdjcControlPillButton>

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonBottomGap, flexShrink: 0 }} />

          </section>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
