'use client'

import React from 'react'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState
} from '@/contracts/showcase-ui'
import type { ShowcaseCatalogItem } from '@/contracts/showcase-ui/catalog'
import {
  NdjcListLoadingStatus,
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  APK_SHELL_UI,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcTextField,
  NdjcSnackbarHost,
  NdjcUnifiedBackground,
  NdjcControlPillButton,
  NdjcFilterIconButton,
  NdjcToggleRow,
  NdjcSelectionCheckbox,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  NdjcBaseDialog,
  DeleteConfirmDialog,
  NdjcFilterBottomSheet,
  SortNavEqualItem,
  SortRow,
  NdjcCatalogItemCard,
  NdjcAdminPullRefreshContainer,
  CategoryChipsRow
} from '../showcaseCommonComponents'

function AdminDishRow({
  dish,
  selected,
  actions
}: {
  dish: ShowcaseCatalogItem
  selected: boolean
  actions: ShowcaseAdminActions
}) {
  return (
    <NdjcCatalogItemCard
      dish={dish}
      selected={selected}
      onOpen={actions.onEditDish}
      metaText={`${dish.clickCount} views`}
      showCategory={false}
      depositText={dish.bookingDepositRequired ? (dish.bookingDepositAmountSet ? 'Deposit required' : 'Deposit amount needed') : undefined}
      trailing={
        <NdjcSelectionCheckbox
          checked={selected}
          onCheckedChange={() => actions.onToggleSelectDish(dish.id)}
        />
      }
    />
  )
}

export function ShowcaseAdminItems({
  state,
  actions
}: {
  state: ShowcaseAdminUiState
  actions: ShowcaseAdminActions
}) {
  const [showItemsFilterSheet, setShowItemsFilterSheet] = React.useState(false)
  const [showDeleteSelectedConfirm, setShowDeleteSelectedConfirm] = React.useState(false)
  const [itemsDraftRecommended, setItemsDraftRecommended] = React.useState(state.filterRecommended)
  const [itemsDraftHiddenOnly, setItemsDraftHiddenOnly] = React.useState(state.filterHiddenOnly)
  const [itemsDraftDiscountOnly, setItemsDraftDiscountOnly] = React.useState(state.filterDiscountOnly)
  const [itemsDraftDepositOnly, setItemsDraftDepositOnly] = React.useState(state.filterDepositOnly)
  const [itemsDraftPriceMin, setItemsDraftPriceMin] = React.useState(state.priceMinDraft)
  const [itemsDraftPriceMax, setItemsDraftPriceMax] = React.useState(state.priceMaxDraft)

  React.useEffect(() => {
    if (!showItemsFilterSheet) {
      setItemsDraftRecommended(state.filterRecommended)
      setItemsDraftHiddenOnly(state.filterHiddenOnly)
      setItemsDraftDiscountOnly(state.filterDiscountOnly)
      setItemsDraftDepositOnly(state.filterDepositOnly)
      setItemsDraftPriceMin(state.priceMinDraft)
      setItemsDraftPriceMax(state.priceMaxDraft)
    }
  }, [showItemsFilterSheet, state.filterRecommended, state.filterHiddenOnly, state.filterDiscountOnly, state.filterDepositOnly, state.priceMinDraft, state.priceMaxDraft])

  const selectedCount = state.selectedDishIds.length
  const singleSelectedDishTitle = selectedCount === 1
    ? state.dishes.find(dish => dish.id === state.selectedDishIds[0])?.title || ''
    : ''

  const defaultSelected = state.itemsSortMode === 'Default'
  const lowHighSelected = state.itemsSortMode === 'PriceAsc'
  const highLowSelected = state.itemsSortMode === 'PriceDesc'

  const filterActive =
    state.filterRecommended ||
    state.filterHiddenOnly ||
    state.filterDiscountOnly ||
    state.filterDepositOnly ||
    state.appliedMinPrice != null ||
    state.appliedMaxPrice != null

  const adminItemsListPaddingX = '25px'
  const adminItemsExpandedHeaderContentHeight = 340
  const adminItemsCollapsedHeaderContentHeight = 238
  const {
    collapsed: adminItemsHeaderCollapsed,
    headerRef: adminItemsHeaderRef,
    headerBottomPadding: adminItemsHeaderBottomPadding,
    headerTotalHeight: adminItemsHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: adminItemsExpandedHeaderContentHeight,
    collapsedHeaderContentHeight: adminItemsCollapsedHeaderContentHeight,
    measureKey: [
      state.dishes.length,
      state.itemsSearchQuery,
      state.selectedCategory || '',
      state.itemsSortMode,
      state.selectedDishIds.join(','),
      state.manualCategories.join(','),
      state.filterRecommended,
      state.filterHiddenOnly,
      state.filterDiscountOnly,
      state.filterDepositOnly,
      state.appliedMinPrice ?? '',
      state.appliedMaxPrice ?? ''
    ].join('|')
  })
  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-admin-items-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-apk-admin-items-overlay-root"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <NdjcAdminPullRefreshContainer
          refreshing={state.isLoading}
          onRefresh={actions.onRefresh}
        >
<section
  className="ndjc-apk-admin-items-list-layer"
  style={{
    position: 'absolute',
    inset: 0,
    overflowY: 'auto',
    background: '#e9efed',
    padding: `${listTopPadding}px ${adminItemsListPaddingX} calc(${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px + env(safe-area-inset-bottom))`,
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap,
    WebkitOverflowScrolling: 'touch',
    overscrollBehavior: 'contain'
  }}
  onScroll={event => {
    handleCollapseScroll(event)

    ndjcHandleLoadMoreScroll(
      event,
      state.itemsPagination,
      actions.onLoadMoreItems
    )
  }}
>
          {state.initialListLoading ? <NdjcListLoadingStatus text="Loading items…" /> : state.dishes.length ? (
            <>
              {state.dishes.map(dish => (
                <AdminDishRow
                  key={dish.id}
                  dish={dish}
                  selected={state.selectedDishIds.includes(dish.id)}
                  actions={actions}
                />
              ))}

              <NdjcPaginationFooter
                pagination={state.itemsPagination}
                idleText="Load more"
                loadingText="Loading more..."
                endText="No more items"
                onLoadMore={actions.onLoadMoreItems}
                style={{
                  padding: '15px 0'
                }}
              />
            </>
          ) : (
            <NdjcInlineEmptyState
              title="No items yet"
              message="Add your first product from Admin → Add Item."
              verticalPadding={0}
              fillParentMaxSize
            />
          )}
        </section>



<section
  className="ndjc-apk-admin-items-header-card"
  style={{
    position: 'absolute',
    zIndex: 3,
    top: 0,
    left: 0,
    right: 0,
    width: '100%',
    height: adminItemsHeaderHeight,
    boxSizing: 'border-box',
    background: APK_SHELL_UI.pageBg,
    backdropFilter: 'none',
    WebkitBackdropFilter: 'none',
    borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
    padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${adminItemsHeaderBottomPadding}px`,
    overflow: 'hidden',
    contain: 'layout paint',
    transition: 'none'
  }}
>
<section
  ref={adminItemsHeaderRef}
  className="ndjc-apk-admin-items-header-column"
  style={{
    width: '100%',
    maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column',
    gap: adminItemsHeaderCollapsed ? 4 : APK_EDIT_ITEM_UI.sectionCardGap
  }}
>
<section
  className="ndjc-apk-admin-items-title-block"
  style={{
    width: '100%',
    display: 'grid',
    gap: adminItemsHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint
  }}
>
<h1
  style={{
    margin: 0,
    color: NDJC_ADMIN_TOOL_UI.emphasis,
    fontSize: APK_EDIT_ITEM_UI.titleFontSize,
    lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
    fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
    letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
    textRendering: 'geometricPrecision',
    transformOrigin: 'left top',
    transform: adminItemsHeaderCollapsed ? 'translateY(-3px) scale(0.78)' : 'translateY(0) scale(1)',
    willChange: 'transform',
    transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
  }}
>
  Items
</h1>

  <p
    style={{
      margin: 0,
      height: adminItemsHeaderCollapsed ? 0 : 21,
      color: APK_EDIT_ITEM_UI.body70,
      fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
      lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
      fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
      opacity: adminItemsHeaderCollapsed ? 0 : 1,
      overflow: 'hidden',
      transform: adminItemsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
      willChange: 'opacity, transform',
      transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
    }}
  >
    Manage your product catalog and visibility.
  </p>

  <p
    style={{
      margin: 0,
      height: adminItemsHeaderCollapsed ? 0 : 17,
      color: APK_EDIT_ITEM_UI.body55,
      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
      lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
      fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
      opacity: adminItemsHeaderCollapsed ? 0 : 1,
      overflow: 'hidden',
      transform: adminItemsHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
      willChange: 'opacity, transform',
      transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
    }}
  >
    {state.dishes.length} items • Loaded locally
  </p>
</section>

            <section
              className="ndjc-admin-items-search-filter-row"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 48px',
                gap: APK_EDIT_ITEM_UI.fieldGap,
                alignItems: 'end'
              }}
            >
              <NdjcTextField
                value={state.itemsSearchQuery}
                onChange={actions.onItemsSearchQueryChange}
                label="Search items"
                placeholder="Search by item name"
                singleLine
                leadingIcon={(
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M10.8 18.1a7.3 7.3 0 1 1 0-14.6 7.3 7.3 0 0 1 0 14.6Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M16.1 16.1 21 21"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              />

              <NdjcFilterIconButton
                active={filterActive}
                label="Open item filters"
                onClick={() => {
                  setItemsDraftRecommended(state.filterRecommended)
                  setItemsDraftHiddenOnly(state.filterHiddenOnly)
                  setItemsDraftDiscountOnly(state.filterDiscountOnly)
      setItemsDraftDepositOnly(state.filterDepositOnly)
                  setItemsDraftPriceMin(state.priceMinDraft)
                  setItemsDraftPriceMax(state.priceMaxDraft)
                  setShowItemsFilterSheet(true)
                }}
              />
            </section>

            <SortRow
              columns={5}
              variant="segmented"
              ariaLabel="Sort items"
              compact
            >
              <SortNavEqualItem
                text="Default"
                selected={defaultSelected}
                onClick={() => actions.onItemsSortModeChange('Default')}
                variant="segmented"
                compact
              />

              <SortNavEqualItem
                text="Price ↑"
                selected={lowHighSelected}
                onClick={() => actions.onItemsSortModeChange('PriceAsc')}
                variant="segmented"
                compact
              />

              <SortNavEqualItem
                text="Price ↓"
                selected={highLowSelected}
                onClick={() => actions.onItemsSortModeChange('PriceDesc')}
                variant="segmented"
                compact
              />

              <SortNavEqualItem
                text="A–Z"
                selected={state.itemsSortMode === 'NameAsc'}
                onClick={() => actions.onItemsSortModeChange('NameAsc')}
                variant="segmented"
                compact
              />

              <SortNavEqualItem
                text="Z–A"
                selected={state.itemsSortMode === 'NameDesc'}
                onClick={() => actions.onItemsSortModeChange('NameDesc')}
                variant="segmented"
                compact
              />
            </SortRow>

            <CategoryChipsRow
              selectedCategory={state.selectedCategory}
              manualCategories={state.manualCategories}
              onCategorySelected={actions.onSelectCategory}
              showAllChip
              useOuterHorizontalPadding={false}
            />

            <p
              style={{
                margin: 0,
                color: APK_EDIT_ITEM_UI.body55,
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
              }}
            >
              Select items to delete or clear selection.
            </p>

            <section
              className="ndjc-admin-items-bulk-row"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: APK_EDIT_ITEM_UI.fieldGap
              }}
            >
              <NdjcControlPillButton
                disabled={selectedCount <= 0}
                active={selectedCount > 0}
                tone="adminAction"
                fullWidth
                onClick={actions.onClearSelectedDishes}
              >
                Clear
              </NdjcControlPillButton>

              <NdjcControlPillButton
                disabled={selectedCount <= 0}
                active={selectedCount > 0}
                tone="adminAction"
                fullWidth
                onClick={() => setShowDeleteSelectedConfirm(true)}
              >
                Delete {selectedCount}
              </NdjcControlPillButton>
            </section>
          </section>
        </section>
        </NdjcAdminPullRefreshContainer>
      </section>

      <NdjcSnackbarHost message={state.snackbarMessage} />

      <NdjcFilterBottomSheet
        open={showItemsFilterSheet}
        title="Filter"
        priceMinDraft={itemsDraftPriceMin}
        onPriceMinDraftChange={setItemsDraftPriceMin}
        priceMaxDraft={itemsDraftPriceMax}
        onPriceMaxDraftChange={setItemsDraftPriceMax}
        showPriceFields
        showHeaderDivider={false}
        onClose={() => {
          setItemsDraftRecommended(state.filterRecommended)
          setItemsDraftHiddenOnly(state.filterHiddenOnly)
          setItemsDraftDiscountOnly(state.filterDiscountOnly)
      setItemsDraftDepositOnly(state.filterDepositOnly)
          setItemsDraftPriceMin(state.priceMinDraft)
          setItemsDraftPriceMax(state.priceMaxDraft)
          setShowItemsFilterSheet(false)
        }}
        onClear={() => {
          setItemsDraftRecommended(false)
          setItemsDraftHiddenOnly(false)
          setItemsDraftDiscountOnly(false)
          setItemsDraftDepositOnly(false)
          setItemsDraftPriceMin('')
          setItemsDraftPriceMax('')
        }}
        onApply={() => {
          actions.onApplyItemsFilters({
            recommendedOnly: itemsDraftRecommended,
            hiddenOnly: itemsDraftHiddenOnly,
            discountOnly: itemsDraftDiscountOnly,
            depositOnly: itemsDraftDepositOnly,
            minPriceDraft: itemsDraftPriceMin,
            maxPriceDraft: itemsDraftPriceMax
          })
          setShowItemsFilterSheet(false)
        }}
      >
        <NdjcToggleRow
          label="Pick"
          checked={itemsDraftRecommended}
          onChange={setItemsDraftRecommended}
        />

        <NdjcToggleRow
          label="Hidden"
          checked={itemsDraftHiddenOnly}
          onChange={setItemsDraftHiddenOnly}
        />

        <NdjcToggleRow
          label="On sale"
          checked={itemsDraftDiscountOnly}
          onChange={setItemsDraftDiscountOnly}
        />

        <NdjcToggleRow
          label="Requires deposit"
          checked={itemsDraftDepositOnly}
          onChange={setItemsDraftDepositOnly}
        />
      </NdjcFilterBottomSheet>

      {showDeleteSelectedConfirm && selectedCount > 0 ? (
        <NdjcBaseDialog
          title={selectedCount === 1 ? 'Delete selected item?' : 'Delete selected items?'}
          message={selectedCount === 1 ? `This will permanently remove "${singleSelectedDishTitle}".` : `This will permanently remove ${selectedCount} selected items.`}
          confirmText="Delete"
          dismissText="Cancel"
          onConfirmClick={() => {
            setShowDeleteSelectedConfirm(false)
            actions.onDeleteSelectedDishes()
          }}
          onDismissClick={() => setShowDeleteSelectedConfirm(false)}
          onDismissRequest={() => setShowDeleteSelectedConfirm(false)}
          destructiveConfirm
        />
      ) : null}

      {state.pendingDeleteDishId ? (
        <DeleteConfirmDialog
          title="Delete item?"
          message="This item will be removed from the catalog."
          confirmText="Delete"
          cancelText="Cancel"
          onConfirm={actions.onConfirmPendingDelete}
          onCancel={actions.onDismissPendingDelete}
        />
      ) : null}
    </NdjcUnifiedBackground>
  )
}