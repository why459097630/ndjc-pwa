'use client'

import { NdjcCategoryChip, NdjcOptionChip } from './common/showcaseOptionChip'
import { NdjcControlPillButton } from './common/showcaseControls'

import { NDJC_UI_COLORS } from './common/showcaseColorConfig'
import { NDJC_TEXT_STYLES } from './common/showcaseTextConfig'
import { NDJC_TEXT } from './common/showcaseTextConfig'
export { NdjcPageTitle } from './common/showcaseTypography'
export { NdjcCenteredListState, NdjcListContent } from './common/showcaseLayout'
export { EditItemBodyText, EditItemSectionGroup, NdjcInfoValueRow } from './common/showcaseEditItem'

export { NdjcStatusBadge } from './common/showcaseFeedback'
export { NdjcTimePicker } from './common/showcaseTimePicker'
export { NdjcDatePicker } from './common/showcaseDatePicker'

export {
  notificationOptInMessageText,
  NdjcPwaUpdateBanner,
  NdjcNotificationOptInPanel,
  NdjcNotificationOptInFloatingButton
} from './common/showcasePwaBanners'

import {
  NdjcCatalogItemCard as CatalogItemCardView,
  DishListCard as DishListCardView
} from './common/showcaseCatalog'

export {
  NdjcLinkedCatalogItemCard,
  FavSortChip,
  FavoritesSortChip
} from './common/showcaseCatalog'
export { NdjcSelectionCheckbox } from './common/showcaseControls'

import {
  NdjcFilterBottomSheet
} from './common/showcaseFeedback'
export {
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
  EmptyState,
  NoMoreFooter,
  NdjcInlineEmptyState,
  NdjcLoadingStatus,
  NdjcListLoadingStatus,
  NdjcPaginationFooter,
  NdjcNoMoreListFooter,
  ndjcShouldLoadMoreFromScroll,
  ndjcShouldLoadOlderFromScroll,
  ndjcHandleLoadMoreScroll,
  ndjcHandleLoadOlderScroll,
  NdjcSnackbarHost,
  NdjcSyncErrorBanner,
  normalizeStoreUnavailableLinkHref,
  renderStoreUnavailableMessageLine,
  NdjcStoreUnavailableOverlay,
  NdjcOfflineStatusBanner,
  NdjcBaseDialog,
  DeleteConfirmDialog,
  DeleteConfirmDialogPreview,
  SheetHeader,
  NdjcFilterBottomSheet
} from './common/showcaseFeedback'
export type {
  NdjcDialogActions
} from './common/showcaseFeedback'
export {
  apkControlPillButtonStyle,
  NdjcControlPillButton
} from './common/showcaseControls'

export {
  ScreenScaffold,
  NdjcUnifiedBackground,
  BgCircle,
  NdjcPullRefreshHintSpinner,
  NdjcPullRefreshContainer,
  NdjcAdminPullRefreshContainer,
  NdjcCustomerPullRefreshContainer
} from './common/showcaseLayout'

import React from 'react'
import {
  APK_CORE_UI,
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './common/showcaseTokens'
export {
  APK_CORE_UI,
  APK_SHOWCASE_COLOR_TOKENS,
  NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  cx
}
import {
  APK_SHELL_UI,
  APK_HOME_PAGE_UI,
  APK_PAGE_SHELL_UI,
  NdjcBottomBarHostContext,
  NDJC_TOP_SCROLL_FADE_MASK_COLOR,
  NDJC_TOP_SCROLL_FADE_MASK_HEIGHT,
  NDJC_TOP_SCROLL_FADE_MASK_TRANSPARENT_COLOR,
  NdjcBackArrowSvgIcon,
  NdjcCardBackButton,
  NdjcChatKeyboardDebugPanel,
  NdjcHomeOutlineIcon,
  NdjcSpinner,
  NdjcSystemBars,
  NdjcSystemBarsTransparent,
  NdjcTopNavOverlay,
  NdjcTopScrollFadeMask,
  NdjcWhiteCard,
  apkBackButtonIconWrapStyle,
  apkBackButtonStyle,
  apkBackButtonTextIconStyle,
  apkBgCircleStyle,
  apkHomeBottomBarHostStyle,
  apkHomeCategoryWrapStyle,
  apkHomeControlsGapStyle,
  apkHomeControlsStyle,
  apkHomeEmptyWrapStyle,
  apkHomeEntryOverlayStyle,
  apkHomeGridPlaceholderStyle,
  apkHomeGridRowStyle,
  apkHomeListStyle,
  apkHomeRefreshIndicatorWrapStyle,
  apkHomeRootStyle,
  apkHomeSortWrapStyle,
  apkHomeTagsWrapStyle,
  apkPhoneSurfaceStyle,
  apkPullRefreshHintPillStyle,
  apkPullRefreshHintStyle,
  apkPullRefreshIndicatorStyle,
  apkPullRefreshIndicatorWrapStyle,
  apkPullRefreshRootStyle,
  apkScreenContentStyle,
  apkScreenHeaderStyle,
  apkShellScreenStyle,
  apkTitleBlockStyle,
  apkTopNavOverlayStyle,
  apkUnifiedBackgroundSurfaceStyle,
  apkWhiteCardStyle,
  clearNdjcKeyboardViewportCssVars,
  getNdjcKeyboardViewportHeightPx,
  getNdjcVisualViewportOffsetTopPx,
  isNdjcInteractivePointerTarget,
  shouldSkipNdjcPullRefreshPointer,
  syncNdjcKeyboardViewportCssVars
} from './common/showcaseLayout'
export {
  APK_SHELL_UI,
  APK_HOME_PAGE_UI,
  APK_PAGE_SHELL_UI,
  NdjcBottomBarHostContext,
  NDJC_TOP_SCROLL_FADE_MASK_COLOR,
  NDJC_TOP_SCROLL_FADE_MASK_HEIGHT,
  NDJC_TOP_SCROLL_FADE_MASK_TRANSPARENT_COLOR,
  NdjcBackArrowSvgIcon,
  NdjcCardBackButton,
  NdjcChatKeyboardDebugPanel,
  NdjcHomeOutlineIcon,
  NdjcSpinner,
  NdjcSystemBars,
  NdjcSystemBarsTransparent,
  NdjcTopNavOverlay,
  NdjcTopScrollFadeMask,
  NdjcWhiteCard,
  apkBackButtonIconWrapStyle,
  apkBackButtonStyle,
  apkBackButtonTextIconStyle,
  apkBgCircleStyle,
  apkHomeBottomBarHostStyle,
  apkHomeCategoryWrapStyle,
  apkHomeControlsGapStyle,
  apkHomeControlsStyle,
  apkHomeEmptyWrapStyle,
  apkHomeEntryOverlayStyle,
  apkHomeGridPlaceholderStyle,
  apkHomeGridRowStyle,
  apkHomeListStyle,
  apkHomeRefreshIndicatorWrapStyle,
  apkHomeRootStyle,
  apkHomeSortWrapStyle,
  apkHomeTagsWrapStyle,
  apkPhoneSurfaceStyle,
  apkPullRefreshHintPillStyle,
  apkPullRefreshHintStyle,
  apkPullRefreshIndicatorStyle,
  apkPullRefreshIndicatorWrapStyle,
  apkPullRefreshRootStyle,
  apkScreenContentStyle,
  apkScreenHeaderStyle,
  apkShellScreenStyle,
  apkTitleBlockStyle,
  apkTopNavOverlayStyle,
  apkUnifiedBackgroundSurfaceStyle,
  apkWhiteCardStyle,
  clearNdjcKeyboardViewportCssVars,
  getNdjcKeyboardViewportHeightPx,
  getNdjcVisualViewportOffsetTopPx,
  isNdjcInteractivePointerTarget,
  shouldSkipNdjcPullRefreshPointer,
  syncNdjcKeyboardViewportCssVars
}
export type {
  BackHomeActions,
  BottomActions,
  ShowcaseBottomBarTab
} from './common/showcaseLayout'
import {
  NdjcTextField,
  NdjcPillButton,
  NdjcPillBadge
} from './common/showcaseControls'
export {
  apkPillButtonStyle,
  apkInlineTabStyle,
  NdjcCard,
  NdjcButton,
  NdjcTextField,
  NdjcSelectField,
  NdjcPasswordVisibilityToggle,
  NdjcPillButton,
  NdjcPillBadge,
  NdjcInlineTextTab,
  NdjcToggleRow
} from './common/showcaseControls'
import {
  APK_EDIT_ITEM_UI,
  APK_FILTER_UI,
  NdjcPrimaryActionButton,
  apkFilterChipBaseStyle,
  apkFilterChipStyle,
  apkFilterLazyRowStyle,
  apkSheetBackdropStyle,
  apkSheetCloseButtonStyle,
  apkSheetContentStyle,
  apkSheetDividerStyle,
  apkSheetDragHandleStyle,
  apkSheetDragHandleWrapStyle,
  apkSheetFooterStyle,
  apkSheetHeaderCopyStyle,
  apkSheetHeaderRootStyle,
  apkSheetHeaderRowStyle,
  apkSheetHeaderSubtitleStyle,
  apkSheetHeaderTitleStyle,
  apkSheetSurfaceStyle,
  apkSmallActiveChipTextStyle,
  apkSortNavItemStyle,
  apkSortNavOuterItemStyle,
  apkSortNavTextStyle,
  apkVisuallyHiddenStyle,
  sortLabel
} from './common/showcaseControls'
export {
  APK_EDIT_ITEM_UI,
  APK_FILTER_UI,
  NdjcPrimaryActionButton,
  apkFilterChipBaseStyle,
  apkFilterChipStyle,
  apkFilterLazyRowStyle,
  apkSheetBackdropStyle,
  apkSheetCloseButtonStyle,
  apkSheetContentStyle,
  apkSheetDividerStyle,
  apkSheetDragHandleStyle,
  apkSheetDragHandleWrapStyle,
  apkSheetFooterStyle,
  apkSheetHeaderCopyStyle,
  apkSheetHeaderRootStyle,
  apkSheetHeaderRowStyle,
  apkSheetHeaderSubtitleStyle,
  apkSheetHeaderTitleStyle,
  apkSheetSurfaceStyle,
  apkSmallActiveChipTextStyle,
  apkSortNavItemStyle,
  apkSortNavOuterItemStyle,
  apkSortNavTextStyle,
  apkVisuallyHiddenStyle,
  sortLabel
}

import {
  CategoryChipsRow,
  EditItemBodySmallText,
  EditItemErrorText,
  EditItemFieldBlock,
  EditItemHeaderText,
  EditItemModernTextField,
  EditItemSectionCard,
  EditItemSectionTitle,
  EditItemSpacer,
  EditItemSubmitButton,
  SectionDivider,
  useNdjcHorizontalDragScroll
} from './common/showcaseEditItem'
export {
  CategoryChipsRow,
  EditItemBodySmallText,
  EditItemErrorText,
  EditItemFieldBlock,
  EditItemHeaderText,
  EditItemModernTextField,
  EditItemSectionCard,
  EditItemSectionTitle,
  EditItemSpacer,
  EditItemSubmitButton,
  SectionDivider,
  useNdjcHorizontalDragScroll
}
import {
  APK_MEDIA_UI,
  NdjcShimmerImage,
  ImageTile,
  NdjcSingleEditableImage,
  UploadTile,
  apkEditableGridStyle,
  apkEditableImageTileStyle,
  apkFullscreenBackdropStyle,
  apkFullscreenCloseButtonStyle,
  apkFullscreenCloseIconStyle,
  apkFullscreenDownloadButtonStyle,
  apkFullscreenImageStyle,
  apkFullscreenPageIndicatorStyle,
  apkFullscreenPagerButtonStyle,
  apkFullscreenTopActionsStyle,
  apkImageFailureIconStyle,
  apkImageFailurePlaceholderStyle,
  apkImageFailureTextStyle,
  apkImageFillStyle,
  apkImagePlaceholderStyle,
  apkImageRootStyle,
  apkImageShimmerKeyframes,
  apkImageShimmerLayerStyle,
  apkRemoveCornerButtonStyle,
  apkUploadTileStyle
} from './common/showcaseMedia'
export {
  APK_MEDIA_UI,
  NdjcShimmerImage,
  ImageTile,
  NdjcSingleEditableImage,
  UploadTile,
  apkEditableGridStyle,
  apkEditableImageTileStyle,
  apkFullscreenBackdropStyle,
  apkFullscreenCloseButtonStyle,
  apkFullscreenCloseIconStyle,
  apkFullscreenDownloadButtonStyle,
  apkFullscreenImageStyle,
  apkFullscreenPageIndicatorStyle,
  apkFullscreenPagerButtonStyle,
  apkFullscreenTopActionsStyle,
  apkImageFailureIconStyle,
  apkImageFailurePlaceholderStyle,
  apkImageFailureTextStyle,
  apkImageFillStyle,
  apkImagePlaceholderStyle,
  apkImageRootStyle,
  apkImageShimmerKeyframes,
  apkImageShimmerLayerStyle,
  apkRemoveCornerButtonStyle,
  apkUploadTileStyle
}

import {
  FullscreenImagePreviewDialog,
  NdjcEditableImageGrid,
  NdjcFullscreenImageViewerScreen
} from './common/showcaseImageEditor'
export {
  FullscreenImagePreviewDialog,
  NdjcEditableImageGrid,
  NdjcFullscreenImageViewerScreen
}


import {
  APK_SHOWCASE_ITEM_UI,
  ApkHiddenBadgeIcon,
  ApkPickBadgeIcon,
  NdjcHomeStyleMediaCard,
  NdjcItemStatusBadge,
  NdjcItemStatusBadgeRow,
  apkAdminCatalogBottomStackStyle,
  apkAdminCatalogPriceMetaRowStyle,
  apkAdminCatalogViewsStyle,
  apkCatalogBodyStyle,
  apkCatalogCardStyle,
  apkCatalogCategoryChipStyle,
  apkCatalogMainButtonStyle,
  apkCatalogMediaStyle,
  apkCatalogMetaTextStyle,
  apkCatalogOriginalPriceStyle,
  apkCatalogPriceRowStyle,
  apkCatalogPriceStackStyle,
  apkCatalogPriceStyle,
  apkCatalogSpacerStyle,
  apkCatalogTitleStyle,
  apkDetailPickBadgeStyle,
  apkDetailPickBadgeTextStyle,
  apkHomeBadgeStyle,
  apkHomeBadgeTextStyle,
  apkHomeFavoriteIconStyle,
  apkHomeFavoriteOverlayStyle,
  apkHomeMediaBodyStyle,
  apkHomeMediaCardButtonStyle,
  apkHomeMediaCardStyle,
  apkHomeMediaImageWrapStyle,
  apkHomeMediaTitleStyle,
  apkHomePriceRowStyle,
  apkHomePrimaryPriceStyle,
  apkHomeSecondaryPriceStyle,
  apkPickBadgeIconStyle,
  apkPickBadgeStyle,
  apkPickBadgeTextStyle,
  priceText
} from './common/showcaseCatalog'
export {
  APK_SHOWCASE_ITEM_UI,
  ApkHiddenBadgeIcon,
  ApkPickBadgeIcon,
  NdjcHomeStyleMediaCard,
  NdjcItemStatusBadge,
  NdjcItemStatusBadgeRow,
  apkAdminCatalogBottomStackStyle,
  apkAdminCatalogPriceMetaRowStyle,
  apkAdminCatalogViewsStyle,
  apkCatalogBodyStyle,
  apkCatalogCardStyle,
  apkCatalogCategoryChipStyle,
  apkCatalogMainButtonStyle,
  apkCatalogMediaStyle,
  apkCatalogMetaTextStyle,
  apkCatalogOriginalPriceStyle,
  apkCatalogPriceRowStyle,
  apkCatalogPriceStackStyle,
  apkCatalogPriceStyle,
  apkCatalogSpacerStyle,
  apkCatalogTitleStyle,
  apkDetailPickBadgeStyle,
  apkDetailPickBadgeTextStyle,
  apkHomeBadgeStyle,
  apkHomeBadgeTextStyle,
  apkHomeFavoriteIconStyle,
  apkHomeFavoriteOverlayStyle,
  apkHomeMediaBodyStyle,
  apkHomeMediaCardButtonStyle,
  apkHomeMediaCardStyle,
  apkHomeMediaImageWrapStyle,
  apkHomeMediaTitleStyle,
  apkHomePriceRowStyle,
  apkHomePrimaryPriceStyle,
  apkHomeSecondaryPriceStyle,
  apkPickBadgeIconStyle,
  apkPickBadgeStyle,
  apkPickBadgeTextStyle,
  priceText
}

import {
  APK_DETAIL_PAGE_UI,
  DetailFavoriteIcon,
  NdjcDetailHeroActionButton,
  apkDetailContentStyle,
  apkDetailDescriptionStyle,
  apkDetailDividerStyle,
  apkDetailFavoriteButtonStyle,
  apkDetailFavoriteWrapStyle,
  apkDetailHeaderRowStyle,
  apkDetailHeroActionButtonStyle,
  apkDetailHeroActionItemStyle,
  apkDetailHeroActionLabelStyle,
  apkDetailHeroActionsStyle,
  apkDetailHeroCounterStyle,
  apkDetailHeroImageButtonStyle,
  apkDetailHeroStyle,
  apkDetailNormalPriceStyle,
  apkDetailOriginalPriceStyle,
  apkDetailPriceRowStyle,
  apkDetailPrimaryPriceStyle,
  apkDetailRootStyle,
  apkDetailScrollStyle,
  apkDetailSectionLabelStyle,
  apkDetailSectionStyle,
  apkDetailShowMoreButtonStyle,
  apkDetailTagsRowStyle,
  apkDetailTitleBlockStyle,
  apkDetailTitleStyle
} from './common/showcaseDetail'
export {
  APK_DETAIL_PAGE_UI,
  DetailFavoriteIcon,
  NdjcDetailHeroActionButton,
  apkDetailContentStyle,
  apkDetailDescriptionStyle,
  apkDetailDividerStyle,
  apkDetailFavoriteButtonStyle,
  apkDetailFavoriteWrapStyle,
  apkDetailHeaderRowStyle,
  apkDetailHeroActionButtonStyle,
  apkDetailHeroActionItemStyle,
  apkDetailHeroActionLabelStyle,
  apkDetailHeroActionsStyle,
  apkDetailHeroCounterStyle,
  apkDetailHeroImageButtonStyle,
  apkDetailHeroStyle,
  apkDetailNormalPriceStyle,
  apkDetailOriginalPriceStyle,
  apkDetailPriceRowStyle,
  apkDetailPrimaryPriceStyle,
  apkDetailRootStyle,
  apkDetailScrollStyle,
  apkDetailSectionLabelStyle,
  apkDetailSectionStyle,
  apkDetailShowMoreButtonStyle,
  apkDetailTagsRowStyle,
  apkDetailTitleBlockStyle,
  apkDetailTitleStyle
}

import {
  APK_HOME_NAV_UI,
  ActiveSortFilterRow,
  HomeSortNavEqualRow,
  NdjcAccountCircleOutlinedIcon,
  NdjcBookmarkIcon,
  NdjcBookingsIcon,
  NdjcBottomTabVertical,
  NdjcChatBubbleIcon,
  NdjcNotificationsIcon,
  NdjcSearchOutlinedIcon,
  NdjcStorefrontIcon,
  NdjcTopSearchStorefrontIcon,
  ShowcaseBottomBar,
  ShowcaseBottomBarHost,
  SortNavEqualItem,
  SortRow,
  TagsFilterRow,
  TopSearchBar,
  apkBottomBarDividerStyle,
  apkBottomBarRowStyle,
  apkBottomBarStyle,
  apkBottomTabDotStyle,
  apkBottomTabIconBoxStyle,
  apkBottomTabIconStyle,
  apkBottomTabLabelStyle,
  apkBottomTabStyle,
  apkTopSearchBarStyle,
  apkTopSearchFilterButtonStyle,
  apkTopSearchIconStyle,
  apkTopSearchInnerRowStyle,
  apkTopSearchInputStyle,
  apkTopSearchInputWrapStyle,
  apkTopSearchOuterStyle,
  apkTopSearchRoundButtonStyle
} from './common/showcaseHomeNavigation'
export {
  APK_HOME_NAV_UI,
  ActiveSortFilterRow,
  HomeSortNavEqualRow,
  NdjcAccountCircleOutlinedIcon,
  NdjcBookmarkIcon,
  NdjcBookingsIcon,
  NdjcBottomTabVertical,
  NdjcChatBubbleIcon,
  NdjcNotificationsIcon,
  NdjcSearchOutlinedIcon,
  NdjcStorefrontIcon,
  NdjcTopSearchStorefrontIcon,
  ShowcaseBottomBar,
  ShowcaseBottomBarHost,
  SortNavEqualItem,
  SortRow,
  TagsFilterRow,
  TopSearchBar,
  apkBottomBarDividerStyle,
  apkBottomBarRowStyle,
  apkBottomBarStyle,
  apkBottomTabDotStyle,
  apkBottomTabIconBoxStyle,
  apkBottomTabIconStyle,
  apkBottomTabLabelStyle,
  apkBottomTabStyle,
  apkTopSearchBarStyle,
  apkTopSearchFilterButtonStyle,
  apkTopSearchIconStyle,
  apkTopSearchInnerRowStyle,
  apkTopSearchInputStyle,
  apkTopSearchInputWrapStyle,
  apkTopSearchOuterStyle,
  apkTopSearchRoundButtonStyle
}

import {
  APK_STORE_PROFILE_UI,
  APK_STORE_EDIT_UI,
  NdjcStaticMapPreview,
  StoreProfileMapPreview,
  UniversalStoreCoverPlaceholderCard,
  UniversalStoreLogoPlaceholder,
  UniversalStoreBrandHeader,
  UniversalStoreEmptyInfoText,
  UniversalStoreAboutSection,
  UniversalStoreAppAboutSection,
  UniversalStoreLocationSection,
  UniversalContactRow,
  UniversalStoreExtraContactsSection,
  ProfileReadOnlyRow,
  ProfileReadOnlyRowIfNotBlank,
  StoreProfileHeaderBlock,
  StoreSectionTitle,
  StoreInfoLine,
  StoreProfileSectionHeader,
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
  mapMarkerSvgUrl
} from './common/showcaseStoreProfile'
export {
  APK_STORE_PROFILE_UI,
  APK_STORE_EDIT_UI,
  NdjcStaticMapPreview,
  StoreProfileMapPreview,
  UniversalStoreCoverPlaceholderCard,
  UniversalStoreLogoPlaceholder,
  UniversalStoreBrandHeader,
  UniversalStoreEmptyInfoText,
  UniversalStoreAboutSection,
  UniversalStoreAppAboutSection,
  UniversalStoreLocationSection,
  UniversalContactRow,
  UniversalStoreExtraContactsSection,
  ProfileReadOnlyRow,
  ProfileReadOnlyRowIfNotBlank,
  StoreProfileHeaderBlock,
  StoreSectionTitle,
  StoreInfoLine,
  StoreProfileSectionHeader,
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
  mapMarkerSvgUrl
}

import {
  APK_ANNOUNCEMENT_UI,
  NdjcAnnouncementExpandIcon,
  apkAnnouncementBodyTextStyle,
  apkAnnouncementExpandedBodyInnerStyle,
  apkAnnouncementExpandedBodyOuterStyle,
  apkAnnouncementExpandedBodyStyle,
  apkAnnouncementExpandButtonStyle,
  apkAnnouncementFeedCardStyle,
  apkAnnouncementFeedDividerStyle,
  apkAnnouncementFeedImageButtonStyle,
  apkAnnouncementFeedInnerStyle,
  apkAnnouncementFeedPlaceholderStyle,
  apkAnnouncementMetaRowStyle,
  apkAnnouncementMetaTextStyle,
  apkAnnouncementTimePillStyle
} from './common/showcaseAnnouncement'
export {
  APK_ANNOUNCEMENT_UI,
  NdjcAnnouncementExpandIcon,
  apkAnnouncementBodyTextStyle,
  apkAnnouncementExpandedBodyInnerStyle,
  apkAnnouncementExpandedBodyOuterStyle,
  apkAnnouncementExpandedBodyStyle,
  apkAnnouncementExpandButtonStyle,
  apkAnnouncementFeedCardStyle,
  apkAnnouncementFeedDividerStyle,
  apkAnnouncementFeedImageButtonStyle,
  apkAnnouncementFeedInnerStyle,
  apkAnnouncementFeedPlaceholderStyle,
  apkAnnouncementMetaRowStyle,
  apkAnnouncementMetaTextStyle,
  apkAnnouncementTimePillStyle
}

import {
  APK_ADMIN_UI,
  NDJC_ADMIN_TOOL_UI,
  AdminBodySmallText,
  AdminCloudTitleText,
  AdminInlineSyncSpinner,
  AdminInlineSyncStatus,
  AdminSectionLabel,
  AdminSpacer,
  AdminStatusMessageText,
  AdminSyncNoticeText,
  AdminTitleMediumText,
  AdminTitleText,
  NdjcAdminCloudMark,
  NdjcAdminEntryButton,
  NdjcAdminEntryIcon,
  NdjcAdminPageProgressSlot,
  apkAdminActionButtonStyle,
  useNdjcCollapsibleAdminHeader
} from './common/showcaseAdmin'
export {
  APK_ADMIN_UI,
  NDJC_ADMIN_TOOL_UI,
  AdminBodySmallText,
  AdminCloudTitleText,
  AdminInlineSyncSpinner,
  AdminInlineSyncStatus,
  AdminSectionLabel,
  AdminSpacer,
  AdminStatusMessageText,
  AdminSyncNoticeText,
  AdminTitleMediumText,
  AdminTitleText,
  NdjcAdminCloudMark,
  NdjcAdminEntryButton,
  NdjcAdminEntryIcon,
  NdjcAdminPageProgressSlot,
  apkAdminActionButtonStyle,
  useNdjcCollapsibleAdminHeader
}
export type {
  NdjcAdminEntryIconName,
  NdjcCollapsibleAdminHeaderOptions,
  NdjcCollapsibleAdminHeaderState
} from './common/showcaseAdmin'

import {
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
  appointmentListTimeText
} from './common/showcaseBooking'
export {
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
  appointmentListTimeText
}
import {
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
  apkMerchantThreadRowStyle
} from './common/showcaseChat'
export {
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
  apkMerchantThreadRowStyle
}
export type {
  NdjcChatMessageMenuPlacement
} from './common/showcaseChat'

import {
  buildCatalogCardDisplay,
  buildHomeCardDisplay
} from '@/features/feature-showcase-web/catalog/showcaseCatalogDomain'
export { categoryForDish, dishImage, titleForDish } from '@/features/feature-showcase-web/catalog/showcaseCatalogDomain'


export function apkPrimaryButtonStyle(
  disabled?: boolean,
  isLoading?: boolean,
  pressed?: boolean
): React.CSSProperties {
  const enabled = !disabled && !isLoading
  const isPressed = Boolean(pressed && enabled)

  return {
    width: '100%',
    minHeight: APK_CORE_UI.primaryButtonHeight,
    border: 0,
    borderRadius: APK_CORE_UI.primaryButtonRadius,
    padding: `${APK_CORE_UI.primaryButtonPaddingY}px ${APK_CORE_UI.primaryButtonPaddingX}px`,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: enabled ? APK_CORE_UI.white : APK_CORE_UI.primaryButtonDisabledText,
    background: enabled ? APK_HOME_NAV_UI.topBannerGradientBottom : APK_CORE_UI.primaryButtonDisabledBg,
    backgroundClip: 'padding-box',
    boxShadow: enabled
      ? isPressed
        ? APK_CORE_UI.primaryButtonPressedElevation
        : APK_CORE_UI.primaryButtonElevation
      : 'none',
    fontSize: APK_CORE_UI.primaryButtonFontSize,
    lineHeight: NDJC_TEXT.lineHeights.label,
    fontWeight: NDJC_TEXT.weights.medium,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    outline: 'none',
    appearance: 'none',
    WebkitAppearance: 'none',
    transform: isPressed
      ? `scale(${APK_CORE_UI.primaryButtonPressedScale})`
      : 'scale(1)',
    transformOrigin: 'center center',
    transition: 'transform 120ms ease, box-shadow 120ms ease, opacity 120ms ease',
    willChange: enabled ? 'transform' : undefined,
    opacity: isLoading ? 0.86 : 1,
    cursor: enabled ? 'pointer' : 'not-allowed',
    WebkitTapHighlightColor: 'transparent',
    userSelect: 'none',
    touchAction: 'manipulation'
  }
}

export const apkMutedTextStyle: React.CSSProperties = {
  margin: 0,
  color: APK_CHAT_UI.muted,
  fontSize: NDJC_TEXT.sizes.label,
  lineHeight: NDJC_TEXT.lineHeights.label,
  fontWeight: NDJC_TEXT.weights.regular
}

export type NdjcIconButtonProps = {
  label: string
  icon: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
}

export function NdjcFilterIconButton({
  active,
  disabled = false,
  label = 'Open filters',
  icon,
  onClick,
  buttonRef,
  expanded
}: {
  active?: boolean
  disabled?: boolean
  label?: string
  icon?: React.ReactNode
  onClick: () => void
  buttonRef?: React.Ref<HTMLButtonElement>
  expanded?: boolean
}) {
  const [pressed, setPressed] = React.useState(false)
  const isActive = Boolean(active)

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={isActive}
      aria-haspopup={expanded === undefined ? undefined : 'dialog'}
      aria-expanded={expanded}
      disabled={disabled}
      className={cx('ndjc-filter-icon-button', isActive && 'is-active')}
      onClick={() => {
        if (disabled) return
        onClick()
      }}
      onPointerDown={() => {
        if (!disabled) {
          setPressed(true)
        }
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onKeyDown={event => {
        if (!disabled && (event.key === ' ' || event.key === 'Enter')) setPressed(true)
      }}
      onKeyUp={event => {
        if (event.key === ' ' || event.key === 'Enter') setPressed(false)
      }}
      onBlur={() => setPressed(false)}
      style={{
        width: 48,
        minWidth: 48,
        height: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        minHeight: APK_EDIT_ITEM_UI.fieldSingleLineHeight,
        border: 0,
        borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
        padding: 0,
        display: 'inline-grid',
        placeItems: 'center',
        color: disabled
          ? NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText
          : pressed
            ? NDJC_GLOBAL_UI_TOKENS.colors.surface
            : isActive
              ? NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText
              : NDJC_ADMIN_TOOL_UI.emphasis,
        background: disabled
          ? NDJC_UI_COLORS.navigationBackground
          : pressed
            ? NDJC_GLOBAL_UI_TOKENS.optionChip.pressedBackground
            : isActive
              ? NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground
              : NDJC_UI_COLORS.navigationBackground,
        boxShadow: isActive ? 'none' : `inset 0 0 0 1px ${NDJC_UI_COLORS.border}`,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.72 : 1,
        appearance: 'none',
        WebkitAppearance: 'none',
        WebkitTapHighlightColor: 'transparent',
        touchAction: 'manipulation',
        transform: pressed ? 'scale(0.96)' : 'scale(1)',
        transition: 'color 140ms ease, background 140ms ease, opacity 140ms ease, transform 120ms ease'
      }}
    >
      {icon ?? (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M8.8 7.5H20"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle
            cx="6"
            cy="7.5"
            r="2.8"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M4 16.5H15.2"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle
            cx="18"
            cy="16.5"
            r="2.8"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </svg>
      )}
    </button>
  )
}
export function SmallActiveChip({
  text,
  onClick
}: {
  text: string
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      className="ndjc-small-active-chip"
      style={apkFilterChipStyle(false)}
      onClick={onClick}
    >
      <span className="ndjc-small-active-chip-text" style={apkSmallActiveChipTextStyle}>
        {text}
      </span>

      <span
        className="ndjc-small-active-chip-remove"
        style={{
          color: APK_FILTER_UI.chipRemoveColor,
          fontWeight: NDJC_TEXT.weights.bold
        }}
        aria-hidden="true"
      >
        ×
      </span>
    </button>
  )
}


export function NdjcChatToolButton({
  label,
  icon,
  onClick,
  disabled,
  className
}: NdjcIconButtonProps) {
  return (
    <button
      type="button"
      className={cx('ndjc-chat-tool-button', className)}
      style={apkChatToolButtonStyle(disabled)}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
    >
      <span
        style={{
          width: APK_CHAT_UI.toolButtonIconSize,
          height: APK_CHAT_UI.toolButtonIconSize,
          display: 'grid',
          placeItems: 'center',
          fontSize: APK_CHAT_UI.toolButtonIconSize,
          lineHeight: NDJC_TEXT.lineHeights.label
        }}
        aria-hidden="true"
      >
        {icon}
      </span>
      <strong
        style={{
          fontSize: NDJC_TEXT.sizes.small,
          lineHeight: NDJC_TEXT.lineHeights.small,
          fontWeight: NDJC_TEXT.weights.medium
        }}
      >
        {label}
      </strong>
    </button>
  )
}

export function MutedText({
  children,
  text,
  className
}: {
  children?: React.ReactNode
  text?: string
  className?: string
}) {
  return (
    <p className={cx('ndjc-muted-text', className)} style={apkMutedTextStyle}>
      {text ?? children}
    </p>
  )
}

export function withUsd(value: number | string | null | undefined): string {
  const numericValue = typeof value === 'number' ? value : Number(value || 0)
  return priceText(numericValue)
}

export function ndjcMoneyTrim2(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return value.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

export function colors() {
  return {
    bg: 'var(--ndjc-apk-bg)',
    card: 'var(--ndjc-apk-card)',
    ink: 'var(--ndjc-apk-ink)',
    muted: 'var(--ndjc-apk-muted)',
    pink: 'var(--ndjc-apk-pink)',
    mint: 'var(--ndjc-apk-mint)'
  }
}

export function neuOutlinedTextFieldColors() {
  return colors()
}

export function requestExit(onBack?: () => void) {
  onBack?.()
}

export function scrollToField(id: string) {
  if (typeof document === 'undefined') return
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

export function hasHalfFilled(name: string, value: string): boolean {
  return Boolean(name.trim()) !== Boolean(value.trim())
}

export function normalizeAppointmentTimeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function splitAppointmentAvailableHours(value: string): [string, string] {
  const normalized = normalizeAppointmentTimeText(value)
  const parts = normalized.split(/[-–—]/).map(item => item.trim()).filter(Boolean)
  return [parts[0] || '09:00', parts[1] || '17:00']
}

export function appointmentTimeOptions(): string[] {
  return Array.from({ length: 48 }, (_, index) => {
    const hour = Math.floor(index / 2)
    const minute = index % 2 === 0 ? '00' : '30'

    return `${String(hour).padStart(2, '0')}:${minute}`
  })
}

export function appointmentFilterDateLabel(value: string): string {
  const raw = String(value || '').trim()

  if (raw.toLowerCase() === 'all') return 'All'

  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return raw

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return raw
  }

  const date = new Date(year, month - 1, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return raw
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  })
}

export function appointmentHistoryDateLabel(value: string): string {
  const raw = String(value || '').trim()

  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return raw || 'History date'

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return raw || 'History date'
  }

  const date = new Date(year, month - 1, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return raw || 'History date'
  }

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
}

export function appointmentCalendarMonthTitle(year: number, month: number): string {
  const date = new Date(year, Math.max(0, month - 1), 1)

  return date.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  })
}

export function appointmentCalendarDateValue(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

export function moveHistoryCalendarMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(year, Math.max(0, month - 1) + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}



export function parseTimeMsFromTimeText(value: string): number {
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : 0
}

export type { NdjcParsedChatPayloadUi, NdjcProductCardUi, NdjcParsedQuoteUi } from '@/features/feature-showcase-web/chat/showcaseChatDomain'
export {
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
  quotePreviewTextFromMessage
} from '@/features/feature-showcase-web/chat/showcaseChatDomain'

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const cleanText = text.trim()
  if (!cleanText) return false

  if (typeof document !== 'undefined') {
    const previousActiveElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    const textarea = document.createElement('textarea')
    textarea.value = cleanText
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.left = '0'
    textarea.style.top = '0'
    textarea.style.width = '1px'
    textarea.style.height = '1px'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    textarea.style.zIndex = '-1'

    document.body.appendChild(textarea)

    try {
      textarea.focus({ preventScroll: true })
    } catch {
      textarea.focus()
    }

    textarea.select()
    textarea.setSelectionRange(0, textarea.value.length)

    try {
      const copied = document.execCommand('copy')
      document.body.removeChild(textarea)

      if (previousActiveElement) {
        try {
          previousActiveElement.focus({ preventScroll: true })
        } catch {
          previousActiveElement.focus()
        }
      }

      if (copied) return true
    } catch {
      document.body.removeChild(textarea)

      if (previousActiveElement) {
        try {
          previousActiveElement.focus({ preventScroll: true })
        } catch {
          previousActiveElement.focus()
        }
      }
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(cleanText)
      return true
    }
  } catch {
    return false
  }

  return false
}

export function resetDragState() {
  return { draggingIndex: -1, targetIndex: -1 }
}

export function findTargetIndex(index: number, length: number): number {
  return Math.min(Math.max(index, 0), Math.max(length - 1, 0))
}

export function movePreview<T>(items: T[], from: number, to: number): T[] {
  const next = [...items]
  const safeFrom = findTargetIndex(from, next.length)
  const safeTo = findTargetIndex(to, next.length)
  const [item] = next.splice(safeFrom, 1)

  if (item !== undefined) {
    next.splice(safeTo, 0, item)
  }

  return next
}

export function rememberFindHighlightStyle(isOutgoing: boolean): React.CSSProperties {
  return {
    background: isOutgoing ? 'rgba(255,255,255,.24)' : 'rgba(255,143,151,.18)',
    borderRadius: 6,
    padding: '0 2px'
  }
}

export function highlightQueryText(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text

  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()
  const index = lowerText.indexOf(lowerQuery)

  if (index < 0) return text

  return (
    <>
      {text.slice(0, index)}
      <mark className="ndjc-find-highlight">{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  )
}

export function alignLastBubbleToFooterLine() {
  return undefined
}

export function AppointmentDatePill({
  title,
  subtitle,
  selected,
  disabled,
  onClick
}: {
  title: string
  subtitle?: string
  selected: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <NdjcOptionChip
      selected={selected}
      disabled={disabled}
      style={{ minWidth: 76, padding: '0 14px', borderRadius: 16 }}
      height={48}
      onClick={onClick}
    >
      <span
        style={{
          minWidth: 0,
          display: 'grid',
          justifyItems: 'center',
          gap: 2
        }}
      >
        <strong
          style={{
            maxWidth: '100%',
            color: 'currentColor',
            fontSize: APK_CORE_UI.pillFontSize,
            lineHeight: NDJC_TEXT.lineHeights.small,
            fontWeight: selected ? NDJC_TEXT.weights.bold : NDJC_TEXT.weights.medium,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {title}
        </strong>

        {subtitle ? (
          <span
            style={{
              maxWidth: '100%',
              color: selected
                ? 'currentColor'
                : disabled
                  ? APK_APPOINTMENT_UI.disabledText
                  : 'currentColor',
              opacity: 1,
              fontSize: NDJC_TEXT.sizes.small,
              lineHeight: NDJC_TEXT.lineHeights.small,
              fontWeight: NDJC_TEXT.weights.medium,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </NdjcOptionChip>
  )
}

export function AppointmentTimeSettingRow({
  label, value, onChange
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return <NdjcTextField label={label} value={value} inputMode="numeric" onChange={onChange} />
}

export function AppointmentDetailSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="ndjc-appointment-detail-section-title" style={{ ...(apkAppointmentSectionTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.sectionTitleText }}>
      {children}
    </h3>
  )
}

export function AppointmentContactCopyLine({
  label,
  value,
  onCopy
}: {
  label: string
  value?: string | null
  onCopy?: (label: string, value: string) => void
}) {
  const cleanValue = value?.trim() || ''
  const [copied, setCopied] = React.useState(false)
  const copiedTimerRef = React.useRef<number | null>(null)
  const canCopy = Boolean(onCopy && cleanValue && cleanValue !== 'No contact provided')

  React.useEffect(() => {
    return () => {
      if (copiedTimerRef.current != null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  if (!cleanValue) return null

  function markCopied(): void {
    if (typeof window === 'undefined') return

    if (copiedTimerRef.current != null) {
      window.clearTimeout(copiedTimerRef.current)
    }

    setCopied(true)

    copiedTimerRef.current = window.setTimeout(() => {
      setCopied(false)
      copiedTimerRef.current = null
    }, 1200)
  }

  function handleCopy(): void {
    if (!canCopy) return

    onCopy?.(label || 'Contact', cleanValue)
    markCopied()
  }

  return (
    <section
      className="ndjc-appointment-contact-copy-line"
      style={{
        width: '100%',
        display: 'grid',
        gridTemplateColumns: '92px minmax(0, 1fr)',
        gap: APK_EDIT_ITEM_UI.fieldGap,
        alignItems: 'start'
      }}
    >
      <span
        style={{
          margin: 0,
          color: APK_EDIT_ITEM_UI.body55,
          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
          fontWeight: NDJC_TEXT.weights.medium,
          whiteSpace: 'nowrap'
        }}
      >
        {label || 'Contact'}
      </span>

      <section
        style={{
          minWidth: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto',
          gap: 12,
          alignItems: 'center'
        }}
      >
        <strong
          style={{
            margin: 0,
            minWidth: 0,
            color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
            fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
            lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
            fontWeight: NDJC_TEXT.weights.medium,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {cleanValue}
        </strong>

        {canCopy ? (
          <button
            type="button"
            style={{
              border: 0,
              borderRadius: 0,
              padding: 0,
              color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
              background: 'transparent',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation',
              ...NDJC_TEXT_STYLES.button
            }}
            onClick={handleCopy}
            aria-label={`Copy ${label || 'Contact'}`}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        ) : null}
      </section>
    </section>
  )
}
export function UniversalStoreServicesSection({ services }: { services: string[] }) {
  const cleanServices = services.map(service => service.trim()).filter(Boolean)

  return (
    <section className="ndjc-apk-store-section" style={apkStoreSectionStyle}>
      <StoreProfileSectionHeader title="Business Scope" />

      {cleanServices.length ? (
        <div
          className="ndjc-apk-store-services-row"
          style={{
            width: '100%',
            display: 'flex',
            flexWrap: 'wrap',
            gap: APK_STORE_PROFILE_UI.servicesGap
          }}
          role="list"
        >
          {cleanServices.map((service, index) => (
            <span key={`${service}-${index}`} role="listitem">
              <NdjcCategoryChip selected readOnly>{service}</NdjcCategoryChip>
            </span>
          ))}
        </div>
      ) : (
        <UniversalStoreEmptyInfoText />
      )}
    </section>
  )
}

function StoreEditorRemoveButton({ label, onClick }: { label: string; onClick?: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick}
      style={{ width: 36, height: 36, border: 0, borderRadius: APK_EDIT_ITEM_UI.fieldRadius,
        background: 'transparent', color: NDJC_UI_COLORS.mutedControlText, cursor: 'pointer',
        display: 'grid', placeItems: 'center', padding: 0 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  )
}

export function StoreExtraContactsEditorRow({
  name, value, onNameChange, onValueChange, onRemove, onAdd
}: {
  name: string
  value: string
  onNameChange: (value: string) => void
  onValueChange: (value: string) => void
  onRemove?: () => void
  onAdd?: () => void
}) {
  return (
    <section className="ndjc-store-contact-fields">
      <NdjcTextField className="ndjc-store-contact-name" value={name} onChange={onNameChange}
        label="Name" placeholder={onAdd ? 'Contact name' : 'Name'} singleLine />
      <NdjcTextField className="ndjc-store-contact-value" value={value} onChange={onValueChange}
        label="Value" placeholder={onAdd ? 'Phone, email, or link' : 'Value'} singleLine />
      <div className="ndjc-store-contact-action">
        {onAdd ? (
          <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={!name.trim() || !value.trim()} onClick={onAdd}>
            Add
          </NdjcControlPillButton>
        ) : (
          <StoreEditorRemoveButton label={`Remove contact ${name || 'item'}`} onClick={onRemove} />
        )}
      </div>
    </section>
  )
}

export function StoreExtraContactsEditor({ children }: { children?: React.ReactNode }) {
  return (
    <section className="ndjc-store-extra-contacts-editor" style={{ width: '100%', display: 'grid', gap: APK_STORE_EDIT_UI.rowGap }}>
      <style>{`
        .ndjc-store-contact-fields,
        .ndjc-store-contact-column-labels {
          display: grid;
          grid-template-columns: minmax(0, 38fr) minmax(0, 62fr) 64px;
          column-gap: 8px;
          align-items: end;
          min-width: 0;
        }
        .ndjc-store-contact-action {
          display: flex;
          justify-content: center;
          align-items: center;
        }
        @media (min-width: 481px) {
          .ndjc-store-contact-fields .ndjc-field-label {
            position: absolute;
            width: 1px;
            height: 1px;
            padding: 0;
            margin: -1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
          }
        }
        @media (max-width: 480px) {
          .ndjc-store-contact-column-labels { display: none; }
          .ndjc-store-contact-fields {
            grid-template-columns: minmax(0, 1fr) 64px;
            row-gap: 8px;
          }
          .ndjc-store-contact-name { grid-column: 1; grid-row: 1; }
          .ndjc-store-contact-value { grid-column: 1; grid-row: 2; }
          .ndjc-store-contact-action { grid-column: 2; grid-row: 1 / span 2; align-self: center; }
        }
      `}</style>
      <div className="ndjc-store-contact-column-labels" aria-hidden="true" style={apkStoreEditLabelStyle}>
        <span>Name</span><span>Value</span><span />
      </div>
      {children}
    </section>
  )
}

export function StoreOtherContactMethodsEditor({ children }: { children?: React.ReactNode }) {
  return (
    <section
      className="ndjc-store-other-contact-methods-editor"
      style={{
        width: '100%',
        display: 'grid',
        gap: APK_STORE_EDIT_UI.rowGap
      }}
    >
      <h3
        style={{
          margin: 0,
          color: NDJC_UI_COLORS.titleText,
          ...NDJC_TEXT_STYLES.sectionTitle
        }}
      >
        Other contact methods
      </h3>

      <div style={apkStoreEditCardStyle}>
        {children}
      </div>
    </section>
  )
}

export function StoreServicesEditor({ services, onChange, onRemove, draft, onDraftChange, onAdd }: {
  services: string[]
  onChange: (index: number, value: string) => void
  onRemove: (index: number) => void
  draft: string
  onDraftChange: (value: string) => void
  onAdd: () => void
}) {
  const rowStyle: React.CSSProperties = {
    display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 64px', columnGap: 8, alignItems: 'end'
  }
  return (
    <section className="ndjc-store-services-editor" style={{ width: '100%', display: 'grid', gap: APK_STORE_EDIT_UI.rowGap }}>
      <div style={rowStyle} aria-hidden="true">
        <span style={apkStoreEditLabelStyle}>Service</span><span />
      </div>
      {services.map((service, index) => (
        <section key={index} style={rowStyle}>
          <NdjcTextField label={`Service ${index + 1}`} hideLabel value={service}
            onChange={value => onChange(index, value)} placeholder="Enter service name" singleLine />
          <div style={{ display: 'grid', placeItems: 'center', height: 36 }}>
            <StoreEditorRemoveButton label={`Remove service ${service || index + 1}`} onClick={() => onRemove(index)} />
          </div>
        </section>
      ))}
      <section style={rowStyle}>
        <NdjcTextField label="Add new service" hideLabel value={draft} onChange={onDraftChange}
          placeholder="Enter service name" singleLine />
        <NdjcControlPillButton tone="adminSecondary" fullWidth disabled={!draft.trim()} onClick={onAdd}>Add</NdjcControlPillButton>
      </section>
    </section>
  )
}

export function StoreProfileLogoPicker({
  src,
  enabled = true,
  errorMessage,
  onPick,
  onRemove,
  onPreview
}: {
  src?: string | null
  enabled?: boolean
  errorMessage?: string | null
  onPick?: () => void
  onRemove?: () => void
  onPreview?: (images: string[], startIndex: number) => void
}) {
  const logo = src?.trim() || ''

  return (
    <section
      className="ndjc-store-profile-logo-picker"
      style={{
        width: '100%',
        display: 'grid',
        gap: APK_STORE_EDIT_UI.labelBottomGap
      }}
    >
      <h3 style={{ ...(apkStoreEditPickerTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.titleText }}>Logo</h3>

      <p
        style={{
          margin: 0,
          color: NDJC_UI_COLORS.mutedControlText,
          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
        }}
      >
        JPG, PNG, or WebP. Up to 8MB.
      </p>

      <section
        style={{
          width: '100%',
          minWidth: 0
        }}
      >
        <div
          style={{
            width: `calc((100% - ${APK_STORE_EDIT_UI.imageCellGap * 2}px) / 3)`,
            minWidth: 0
          }}
        >
          <NdjcSingleEditableImage
            src={logo}
            label="Logo"
            enabled={enabled}
            onPick={onPick}
            onRemove={onRemove}
            onPreview={logo ? () => onPreview?.([logo], 0) : undefined}
          />
        </div>
      </section>

      {errorMessage ? (
        <EditItemErrorText className="ndjc-error-text">
          {errorMessage}
        </EditItemErrorText>
      ) : null}
    </section>
  )
}
export function StoreProfileCoverPicker({
  src,
  enabled = true,
  errorMessage,
  onPick,
  onRemove,
  onMove,
  onDraggingChange,
  onPreview
}: {
  src?: string | null
  enabled?: boolean
  errorMessage?: string | null
  onPick?: () => void
  onRemove?: (url: string) => void
  onMove?: (fromIndex: number, toIndex: number) => void
  onDraggingChange?: (isDragging: boolean) => void
  onPreview?: (images: string[], startIndex: number) => void
}) {
  const images = Array.from(
    new Set(
      (src || '')
        .replace(/\\n/g, '\n')
        .split('\n')
        .map(item => item.trim())
        .filter(Boolean)
    )
  ).slice(0, APK_STORE_EDIT_UI.maxCoverImages)

  return (
    <section
      className="ndjc-store-profile-cover-picker"
      style={{
        width: '100%',
        display: 'grid',
        gap: APK_STORE_EDIT_UI.labelBottomGap
      }}
    >
      <h3 style={{ ...(apkStoreEditPickerTitleStyle), ...NDJC_TEXT_STYLES.sectionTitle, color: NDJC_UI_COLORS.titleText }}>Cover (up to 9 images)</h3>

      <p
        style={{
          margin: 0,
          color: NDJC_UI_COLORS.mutedControlText,
          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
        }}
      >
        JPG, PNG, or WebP. Up to 12MB per image.
      </p>

      <section
        style={{
          width: '100%',
          minHeight: APK_STORE_EDIT_UI.coverPickerMinHeight
        }}
      >
        <NdjcEditableImageGrid
          imageUrls={images}
          maxImages={APK_STORE_EDIT_UI.maxCoverImages}
          enabled={enabled}
          onPickImage={onPick}
          onRemoveImage={onRemove}
          onMoveImage={onMove}
          onDraggingChange={onDraggingChange}
          onPreviewImages={onPreview}
        />
      </section>

      {errorMessage ? (
        <EditItemErrorText className="ndjc-error-text">
          {errorMessage}
        </EditItemErrorText>
      ) : null}
    </section>
  )
}

// Preserve the original card props for callers that do not supply display data.
export function NdjcCatalogItemCard(props: React.ComponentProps<typeof CatalogItemCardView>) {
  if (!('dish' in props)) return <CatalogItemCardView {...props} />
  const dish = props.dish
  return React.createElement(CatalogItemCardView, {
    ...props,
    dish: dish.cardDisplay ? dish : { ...dish, cardDisplay: buildCatalogCardDisplay(dish) }
  })
}

export function DishListCard(props: React.ComponentProps<typeof DishListCardView>) {
  const dish = props.dish
  return React.createElement(DishListCardView, {
    ...props,
    dish: dish.cardDisplay ? dish : { ...dish, cardDisplay: buildHomeCardDisplay(dish) }
  })
}
