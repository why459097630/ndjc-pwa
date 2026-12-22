'use client'

import React from 'react'
import { ChatQueryError } from './showcaseChatQueryError'
import type {
  ShowcaseChatMediaActions,
  ShowcaseChatUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  APK_SHELL_UI,
  APK_PAGE_SHELL_UI,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcUnifiedBackground,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  NdjcShimmerImage,
  NdjcFullscreenImageViewerScreen
} from '../showcaseCommonComponents'

export function ShowcaseChatMedia({
  state,
  actions
}: {
  state: ShowcaseChatUiState
  actions: ShowcaseChatMediaActions
}) {
  const [preview, setPreview] = React.useState<{
    images: string[]
    startIndex: number
  } | null>(null)
  const chatMediaListPaddingX = '25px'
  const chatMediaExpandedHeaderContentHeight = 80
  const chatMediaCollapsedHeaderContentHeight = 30
  const {
    collapsed: chatMediaHeaderCollapsed,
    headerRef,
    headerBottomPadding: chatMediaHeaderBottomPadding,
    headerTotalHeight: chatMediaHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: chatMediaExpandedHeaderContentHeight,
    collapsedHeaderContentHeight: chatMediaCollapsedHeaderContentHeight,
    measureKey: [
      state.mediaItems.length,
      state.mediaPagination.isLoadingMore,
      state.mediaPagination.hasMore
    ].join('|')
  })

  const mediaItems = state.mediaItems

  const mediaByDate = React.useMemo(() => {
    const grouped = new Map<string, typeof mediaItems>()

    mediaItems.forEach(item => {
      const current = grouped.get(item.dayKey) || []
      current.push(item)
      grouped.set(item.dayKey, current)
    })

    return Array.from(grouped.entries()).sort((left, right) => right[0].localeCompare(left[0]))
  }, [mediaItems])

  const allImagesSorted = React.useMemo(() => {
    return mediaItems.map(item => item.url)
  }, [mediaItems])

  return (
    <NdjcUnifiedBackground
      className="ndjc-chat-media-gallery-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-chat-media-gallery-shell"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <section
          className="ndjc-chat-media-gallery-list-layer"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            width: '100%',
            minHeight: 0,
            background: '#e9efed',
            padding: `${listTopPadding}px ${chatMediaListPaddingX} calc(var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, ${APK_PAGE_SHELL_UI.tabBottomReserve}px) + ${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px)`,
            boxSizing: 'border-box',
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            display: 'flex',
            flexDirection: 'column',
            gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
          }}
          onScroll={event => {
            handleCollapseScroll(event)

            ndjcHandleLoadMoreScroll(
              event,
              state.mediaPagination.error ? { hasMore: false, isLoadingMore: false } : state.mediaPagination,
              actions.onLoadMoreMediaItems
            )
          }}
        >
          {state.mediaPagination.error ? <ChatQueryError message={state.mediaPagination.error} onRetry={actions.onLoadMoreMediaItems} /> : null}
          {state.initialListLoading ? <NdjcListLoadingStatus text="Loading photos…" /> : mediaItems.length > 0 ? (
            <section
              className="ndjc-chat-media-gallery-groups"
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto',
                display: 'flex',
                flexDirection: 'column',
                gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
              }}
            >
              {mediaByDate.map(([dayKey, itemsInDay]) => (
                <section
                  key={dayKey}
                  className="ndjc-chat-media-gallery-group"
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
                  }}
                >
                  <section
                    style={{
                      width: 'fit-content',
                      minHeight: 28,
                      borderRadius: NDJC_ADMIN_TOOL_UI.segmentedOuterRadius,
                      padding: '0 10px',
                      boxSizing: 'border-box',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                      background: NDJC_GLOBAL_UI_TOKENS.colors.surfaceSoft
                    }}
                  >
                    <span
                      style={{
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                        fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                        lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                        fontWeight: 600,
                        display: 'block'
                      }}
                    >
                      {dayKey}
                    </span>
                  </section>

                  <section
                    className="ndjc-chat-media-gallery-grid"
                    style={{
                      width: '100%',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
                    }}
                  >
                    {itemsInDay.map(item => {
                      const startIndex = allImagesSorted.indexOf(item.url)

                      return (
                        <button
                          key={`${item.messageId}-${item.url}`}
                          type="button"
                          className="ndjc-chat-media-gallery-tile"
                          style={{
                            width: '100%',
                            aspectRatio: '1 / 1',
                            border: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
                            borderRadius: APK_SHOWCASE_ITEM_UI.catalogCardRadius,
                            padding: 0,
                            display: 'block',
                            color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                            background: NDJC_GLOBAL_UI_TOKENS.colors.surface,
                            boxShadow: 'none',
                            overflow: 'hidden',
                            cursor: 'pointer',
                            transform: 'scale(1)',
                            transition: 'transform 120ms ease, border-color 120ms ease'
                          }}
                          onPointerDown={event => {
                            event.currentTarget.style.transform = 'scale(0.97)'
                            event.currentTarget.style.borderColor = `rgba(43, 48, 51, 0.18)`
                          }}
                          onPointerUp={event => {
                            event.currentTarget.style.transform = 'scale(1)'
                            event.currentTarget.style.borderColor = NDJC_GLOBAL_UI_TOKENS.colors.divider
                          }}
                          onPointerCancel={event => {
                            event.currentTarget.style.transform = 'scale(1)'
                            event.currentTarget.style.borderColor = NDJC_GLOBAL_UI_TOKENS.colors.divider
                          }}
                          onPointerLeave={event => {
                            event.currentTarget.style.transform = 'scale(1)'
                            event.currentTarget.style.borderColor = NDJC_GLOBAL_UI_TOKENS.colors.divider
                          }}
                          onClick={() => {
                            setPreview({
                              images: allImagesSorted,
                              startIndex: startIndex >= 0 ? startIndex : 0
                            })
                          }}
                        >
                          <NdjcShimmerImage
                            src={item.url}
                            alt="Shared photo"
                            placeholderCornerRadius={APK_SHOWCASE_ITEM_UI.catalogCardRadius}
                            contentScale="cover"
                          />
                        </button>
                      )
                    })}
                  </section>
                </section>
              ))}

              <NdjcPaginationFooter
                pagination={state.mediaPagination.error ? { hasMore: false, isLoadingMore: false } : state.mediaPagination}
                idleText="Load more"
                loadingText="Loading more..."
                endText={state.mediaPagination.error ? "" : "No more photos"}
                onLoadMore={actions.onLoadMoreMediaItems}
              />
            </section>
          ) : state.mediaPagination.error ? null : !state.mediaPagination.isLoadingMore ? (
            <section
              style={{
                width: '100%',
                height: '100%',
                minHeight: 0,
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto',
                display: 'grid',
                placeItems: 'center',
                boxSizing: 'border-box'
              }}
            >
              <NdjcInlineEmptyState
                title="No photos yet"
                message="Photos shared here will appear automatically."
                verticalPadding={0}
              />
            </section>
          ) : (
            <section
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto'
              }}
            >
              <NdjcPaginationFooter
                pagination={state.mediaPagination.error ? { hasMore: false, isLoadingMore: false } : state.mediaPagination}
                idleText="Load more"
                loadingText="Loading more..."
                endText=""
                onLoadMore={actions.onLoadMoreMediaItems}
              />
            </section>
          )}
        </section>

        <section
          className="ndjc-chat-media-gallery-header-card"
          style={{
            position: 'absolute',
            zIndex: 3,
            top: 0,
            left: 0,
            right: 0,
            width: '100%',
            height: chatMediaHeaderHeight,
            boxSizing: 'border-box',
            background: APK_SHELL_UI.pageBg,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
            padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${chatMediaHeaderBottomPadding}px`,
            overflow: 'hidden',
            transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
          }}
        >
          <section
            ref={headerRef}
            className="ndjc-chat-media-gallery-header-column"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              margin: '0 auto',
              display: 'grid',
              gap: chatMediaHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint,
              transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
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
                transform: chatMediaHeaderCollapsed
                  ? 'translateY(-3px) scale(0.78)'
                  : 'translateY(0) scale(1)',
                willChange: 'transform',
                transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              Shared photos
            </h1>

            <p
              style={{
                margin: 0,
                height: chatMediaHeaderCollapsed ? 0 : 21,
                color: APK_EDIT_ITEM_UI.body70,
                fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                opacity: chatMediaHeaderCollapsed ? 0 : 1,
                overflow: 'hidden',
                transform: chatMediaHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                willChange: 'opacity, transform',
                transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              Images exchanged in this conversation.
            </p>

            <p
              style={{
                margin: 0,
                height: chatMediaHeaderCollapsed ? 0 : 17,
                color: APK_EDIT_ITEM_UI.body55,
                fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                opacity: chatMediaHeaderCollapsed ? 0 : 1,
                overflow: 'hidden',
                transform: chatMediaHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                willChange: 'opacity, transform',
                transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              {mediaItems.length} photos
            </p>
          </section>
        </section>
      </section>

      {preview ? (
        <NdjcFullscreenImageViewerScreen
          images={preview.images}
          startIndex={preview.startIndex}
          onDismiss={() => setPreview(null)}
          onSave={actions.onSavePreviewImage}
        />
      ) : null}
    </NdjcUnifiedBackground>
  )
}