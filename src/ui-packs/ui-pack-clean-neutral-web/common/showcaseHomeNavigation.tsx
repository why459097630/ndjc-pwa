'use client'

import {
  APK_HOME_NAV_UI
} from './showcaseLayout'
export {
  APK_HOME_NAV_UI,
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
  NdjcBottomTabVertical,
  ShowcaseBottomBar,
  ShowcaseBottomBarHost
} from './showcaseLayout'

import React from 'react'
import {
  NDJC_BOTTOM_BAR_HEIGHT_CSS_VAR,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  cx
} from './showcaseTokens'
import {
  APK_SHELL_UI,
  NdjcBottomBarHostContext
} from './showcaseLayout'
import type {
  BottomActions,
  ShowcaseBottomBarTab
} from './showcaseLayout'
import {
  APK_EDIT_ITEM_UI,
  APK_FILTER_UI,
  apkFilterChipStyle,
  apkFilterLazyRowStyle,
  apkSortNavItemStyle,
  apkSortNavOuterItemStyle,
  apkSortNavTextStyle
} from './showcaseControls'
import { NDJC_ADMIN_TOOL_UI } from './showcaseAdmin'

export const apkTopSearchOuterStyle: React.CSSProperties = {
  width: '100%',
  padding: `calc(${APK_HOME_NAV_UI.topBarTopPadding}px + env(safe-area-inset-top)) ${APK_HOME_NAV_UI.topBarHorizontalPadding}px ${APK_HOME_NAV_UI.topBarBottomPadding}px`,
  display: 'grid',
  background: APK_SHELL_UI.pageBg,
  boxSizing: 'border-box'
}

export const apkTopSearchBarStyle: React.CSSProperties = {
  width: '100%',
  height: APK_HOME_NAV_UI.topBannerHeight,
  borderRadius: APK_HOME_NAV_UI.topBannerRadius,
  display: 'grid',
  alignItems: 'center',
  color: APK_HOME_NAV_UI.searchTextColor,
  background: '#ffffff',
  border: '1px solid rgba(0, 0, 0, 0.035)',
  boxShadow: '0 8px 22px rgba(0, 0, 0, 0.025)',
  overflow: 'hidden',
  boxSizing: 'border-box'
}

export const apkTopSearchInnerRowStyle: React.CSSProperties = {
  width: '100%',
  padding: `${APK_HOME_NAV_UI.topBannerInnerPaddingY}px ${APK_HOME_NAV_UI.topBannerInnerPaddingX}px`,
  display: 'grid',
  gridTemplateColumns: `minmax(0, 1fr) ${APK_HOME_NAV_UI.profileButtonSize}px`,
  gap: 8,
  alignItems: 'center',
  boxSizing: 'border-box'
}

export const apkTopSearchInputWrapStyle: React.CSSProperties = {
  minWidth: 0,
  height: APK_HOME_NAV_UI.searchBarHeight,
  display: 'grid',
  gridTemplateColumns: `${APK_HOME_NAV_UI.searchIconSize}px ${APK_HOME_NAV_UI.searchTextStartSpacing}px minmax(0, 1fr)`,
  alignItems: 'center'
}

export const apkTopSearchIconStyle: React.CSSProperties = {
  width: APK_HOME_NAV_UI.searchIconSize,
  height: APK_HOME_NAV_UI.searchIconSize,
  display: 'grid',
  placeItems: 'center',
  color: '#111111',
  fontSize: APK_HOME_NAV_UI.searchIconSize,
  lineHeight: 1,
  fontWeight: 800
}

export const apkTopSearchInputStyle: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  height: '100%',
  border: 0,
  outline: 0,
  color: '#111111',
  background: 'transparent',
  fontSize: APK_HOME_NAV_UI.searchFontSize,
  lineHeight: `${APK_HOME_NAV_UI.searchFontSize}px`,
  fontWeight: 500
}

export const apkTopSearchFilterButtonStyle: React.CSSProperties = {
  height: APK_HOME_NAV_UI.profileButtonSize,
  minWidth: 54,
  border: 0,
  borderRadius: 999,
  padding: '0 12px',
  display: 'inline-grid',
  placeItems: 'center',
  color: '#111111',
  background: 'transparent',
  boxShadow: 'none',
  fontSize: 12,
  lineHeight: 1,
  fontWeight: 700,
  whiteSpace: 'nowrap'
}

export const apkTopSearchRoundButtonStyle: React.CSSProperties = {
  width: APK_HOME_NAV_UI.profileButtonSize,
  minWidth: APK_HOME_NAV_UI.profileButtonSize,
  height: APK_HOME_NAV_UI.profileButtonSize,
  border: 0,
  borderRadius: 999,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  color: '#111111',
  background: 'transparent',
  boxShadow: 'none',
  fontSize: APK_HOME_NAV_UI.profileIconSize,
  lineHeight: 1,
  fontWeight: 500,
  boxSizing: 'border-box'
}

export function NdjcSearchOutlinedIcon() {
  return (
    <svg
      width={APK_HOME_NAV_UI.searchIconSize}
      height={APK_HOME_NAV_UI.searchIconSize}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M9.5 3C5.91 3 3 5.91 3 9.5S5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57L19.29 20 20.7 18.59l-5.56-5.56A6.47 6.47 0 0 0 16 9.5C16 5.91 13.09 3 9.5 3Zm0 2C11.99 5 14 7.01 14 9.5S11.99 14 9.5 14 5 11.99 5 9.5 7.01 5 9.5 5Z" />
    </svg>
  )
}

export function NdjcAccountCircleOutlinedIcon() {
  return (
    <svg
      width={APK_HOME_NAV_UI.profileIconSize}
      height={APK_HOME_NAV_UI.profileIconSize}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2Zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3Zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22Z" />
    </svg>
  )
}

export function NdjcTopSearchStorefrontIcon() {
  return (
    <svg
      width={APK_HOME_NAV_UI.profileIconSize}
      height={APK_HOME_NAV_UI.profileIconSize}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M4.5 10.5h15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M5.5 10.5l1-5h11l1 5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 10.5V19h11v-8.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 19v-4.5h5V19"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SortNavEqualItem({
  text,
  selected,
  onClick,
  variant = 'equal'
}: {
  text: string
  selected: boolean
  onClick: () => void
  variant?: 'equal' | 'segmented'
}) {
  const [pressed, setPressed] = React.useState(false)

  if (variant === 'segmented') {
    return (
      <button
        type="button"
        className={cx('ndjc-sort-nav-equal-item', 'ndjc-sort-nav-segmented-item', selected && 'is-selected')}
        onClick={onClick}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        role="tab"
        aria-selected={selected}
        aria-pressed={selected}
        style={{
          width: '100%',
          minWidth: 0,
          height: 28,
          minHeight: 28,
          border: 0,
          borderRadius: NDJC_ADMIN_TOOL_UI.segmentedInnerRadius,
          padding: '0 10px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: selected ? NDJC_ADMIN_TOOL_UI.white : NDJC_ADMIN_TOOL_UI.weakText,
          background: selected ? NDJC_ADMIN_TOOL_UI.emphasis : 'transparent',
          boxShadow: 'none',
          fontSize: 12,
          lineHeight: 1,
          fontWeight: selected ? 700 : 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          cursor: 'pointer',
          appearance: 'none',
          WebkitAppearance: 'none',
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'manipulation',
          transform: pressed ? 'scale(0.97)' : 'scale(1)',
          transition: 'background 140ms ease, color 140ms ease, transform 120ms ease'
        }}
      >
        <span
          style={{
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {text}
        </span>
      </button>
    )
  }

  return (
    <div
      className="ndjc-sort-nav-equal-item-host"
      style={apkSortNavOuterItemStyle()}
      role="presentation"
    >
      <button
        type="button"
        className={cx('ndjc-sort-nav-equal-item', selected && 'is-selected')}
        style={apkSortNavItemStyle(selected, pressed)}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onClick={onClick}
        role="tab"
        aria-selected={selected}
        aria-pressed={selected}
      >
        <span style={apkSortNavTextStyle}>{text}</span>
      </button>
    </div>
  )
}

export function SortRow({
  children,
  columns = APK_FILTER_UI.rowEqualColumns,
  variant = 'equal',
  ariaLabel = 'Sort and filter'
}: {
  children: React.ReactNode
  columns?: number
  variant?: 'equal' | 'segmented'
  ariaLabel?: string
}) {
  if (variant === 'segmented') {
    return (
      <section
        className="ndjc-sort-row ndjc-sort-row-segmented"
        style={{
          width: '100%',
          height: 36,
          padding: 4,
          boxSizing: 'border-box',
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gap: 4,
          alignItems: 'center',
          borderRadius: NDJC_ADMIN_TOOL_UI.segmentedOuterRadius,
          background: APK_EDIT_ITEM_UI.fieldBackground,
          boxShadow: 'none'
        }}
        role="tablist"
        aria-label={ariaLabel}
      >
        {children}
      </section>
    )
  }

  return (
    <section
      className="ndjc-sort-row"
      style={{
        width: '100%',
        padding: `0 ${APK_FILTER_UI.rowHorizontalPadding}px`,
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        alignItems: 'center',
        boxSizing: 'border-box'
      }}
      role="tablist"
      aria-label={ariaLabel}
    >
      {children}
    </section>
  )
}

export function ActiveSortFilterRow({
  children
}: {
  children: React.ReactNode
}) {
  return (
    <section
      className="ndjc-active-sort-filter-row"
      style={{
        width: '100%',
        padding: `${APK_FILTER_UI.activeRowPaddingY}px 0`,
        ...apkFilterLazyRowStyle
      }}
      role="list"
    >
      {children}
    </section>
  )
}

export function TopSearchBar({
  value,
  placeholder = 'Search…',
  onChange,
  onProfileClick,
  onFilterClick
}: {
  value: string
  placeholder?: string
  onChange: (value: string) => void
  onProfileClick?: () => void
  onFilterClick?: () => void
}) {
  return (
    <section className="ndjc-top-search-bar" style={apkTopSearchOuterStyle}>
      <div className="ndjc-top-search-banner" style={apkTopSearchBarStyle}>
        <div className="ndjc-top-search-inner-row" style={apkTopSearchInnerRowStyle}>
          <div className="ndjc-top-search-input-wrap" style={apkTopSearchInputWrapStyle}>
            <span className="ndjc-top-search-icon" style={apkTopSearchIconStyle} aria-hidden="true">
              <NdjcSearchOutlinedIcon />
            </span>

            <span aria-hidden="true" />

            <input
              value={value}
              placeholder={placeholder}
              aria-label="Search"
              style={apkTopSearchInputStyle}
              onChange={event => onChange(event.target.value)}
            />
          </div>

          {onFilterClick ? (
            <button
              type="button"
              className="ndjc-top-search-filter-button"
              style={apkTopSearchFilterButtonStyle}
              onClick={onFilterClick}
              aria-label="Filter"
            >
              Filter
            </button>
          ) : null}

          {onProfileClick ? (
            <button
              type="button"
              className="ndjc-top-search-profile-button"
              style={apkTopSearchRoundButtonStyle}
              onClick={onProfileClick}
              aria-label="Open store admin"
            >
              <NdjcTopSearchStorefrontIcon />
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

export function TagsFilterRow({
  allTags,
  selectedTags,
  onToggleTag,
  onClearTags
}: {
  allTags: string[]
  selectedTags: string[]
  onToggleTag: (tag: string) => void
  onClearTags: () => void
}) {
  if (!allTags.length) return null

  return (
    <section
      className="ndjc-tags-filter-row"
      style={{
        width: '100%',
        padding: '4px 0',
        ...apkFilterLazyRowStyle
      }}
      role="list"
    >
      <button
        type="button"
        className={cx('ndjc-filter-chip', selectedTags.length === 0 && 'is-selected')}
        style={apkFilterChipStyle(selectedTags.length === 0)}
        onClick={onClearTags}
        aria-pressed={selectedTags.length === 0}
      >
        <span>All</span>
      </button>

      {allTags.map(tag => {
        const selected = selectedTags.includes(tag)

        return (
          <button
            key={tag}
            type="button"
            className={cx('ndjc-filter-chip', selected && 'is-selected')}
            style={apkFilterChipStyle(selected)}
            onClick={() => onToggleTag(tag)}
            aria-pressed={selected}
          >
            <span>{tag}</span>
          </button>
        )
      })}
    </section>
  )
}

export function HomeSortNavEqualRow({
  sortMode,
  onSortModeChange,
  filterRecommendedOnly,
  filterOnSaleOnly,
  appliedMinPrice,
  appliedMaxPrice,
  showFilterMenu,
  onFilterClick
}: {
  sortMode: string
  onSortModeChange: (value: 'Default' | 'PriceAsc' | 'PriceDesc') => void
  filterRecommendedOnly: boolean
  filterOnSaleOnly: boolean
  appliedMinPrice: number | null
  appliedMaxPrice: number | null
  showFilterMenu: boolean
  onFilterClick: () => void
}) {
  const hasToggleFilter = filterRecommendedOnly || filterOnSaleOnly
  const hasPriceFilter = appliedMinPrice != null || appliedMaxPrice != null
  const filterActive = showFilterMenu || hasToggleFilter || hasPriceFilter

  return (
    <SortRow columns={4}>
      <SortNavEqualItem
        text="Default"
        selected={sortMode === 'Default'}
        onClick={() => onSortModeChange('Default')}
      />

      <SortNavEqualItem
        text="Low–High"
        selected={sortMode === 'PriceAsc'}
        onClick={() => onSortModeChange('PriceAsc')}
      />

      <SortNavEqualItem
        text="High–Low"
        selected={sortMode === 'PriceDesc'}
        onClick={() => onSortModeChange('PriceDesc')}
      />

      <SortNavEqualItem
        text="Filter"
        selected={filterActive}
        onClick={onFilterClick}
      />
    </SortRow>
  )
}
