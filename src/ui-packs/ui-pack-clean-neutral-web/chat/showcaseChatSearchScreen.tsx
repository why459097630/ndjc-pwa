'use client'

import React from 'react'
import { ChatQueryError } from './showcaseChatQueryError'
import type {
  ShowcaseChatActions,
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
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  highlightQueryText
} from '../showcaseCommonComponents'

export function ShowcaseChatSearchResults({
  state,
  actions
}: {
  state: ShowcaseChatUiState
  actions: ShowcaseChatActions
}) {
  const results = state.searchResults
  const [pressedSearchResultKey, setPressedSearchResultKey] = React.useState<string | null>(null)
  const chatSearchListPaddingX = '25px'
  const chatSearchExpandedHeaderContentHeight = 165
  const chatSearchCollapsedHeaderContentHeight = 110
  const {
    collapsed: chatSearchHeaderCollapsed,
    headerRef,
    headerBottomPadding: chatSearchHeaderBottomPadding,
    headerTotalHeight: chatSearchHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: chatSearchExpandedHeaderContentHeight,
    collapsedHeaderContentHeight: chatSearchCollapsedHeaderContentHeight,
    measureKey: [
      state.findQuery,
      results.length,
      state.searchPagination.isLoadingMore,
      state.searchPagination.hasMore
    ].join('|')
  })

  const hint = state.findQuery.trim()
    ? `${results.length} result${results.length === 1 ? '' : 's'}`
    : 'Type a keyword to search your chat history'

  return (
    <NdjcUnifiedBackground
      className="ndjc-chat-search-results-screen"
      topNav={{
        onBack: actions.onCloseSearchResults,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-chat-search-results-shell"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <section
          className="ndjc-chat-search-results-list-layer"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            width: '100%',
            minHeight: 0,
            background: '#e9efed',
            padding: `${listTopPadding}px ${chatSearchListPaddingX} calc(var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, ${APK_PAGE_SHELL_UI.tabBottomReserve}px) + ${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px)`,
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
              state.searchPagination.error ? { hasMore: false, isLoadingMore: false } : state.searchPagination,
              actions.onLoadMoreSearchResults
            )
          }}
        >
          {state.searchPagination.error ? <ChatQueryError message={state.searchPagination.error} onRetry={actions.onLoadMoreSearchResults} /> : null}
          {state.initialListLoading ? <NdjcListLoadingStatus text="Loading results…" /> : results.length ? (
            <section
              className="ndjc-chat-search-results-list"
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto',
                display: 'flex',
                flexDirection: 'column',
                gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
              }}
            >
              {results.map(result => {
                const resultKey = `${result.conversationId}-${result.messageId || 'name'}-${result.createdAtText}`
                const pressed = pressedSearchResultKey === resultKey

                return (
                  <section
                    key={resultKey}
                    className="ndjc-chat-search-result-row"
                    style={{
                      width: '100%',
                      border: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
                      borderRadius: APK_SHOWCASE_ITEM_UI.catalogCardRadius,
                      background: NDJC_GLOBAL_UI_TOKENS.colors.surface,
                      boxShadow: 'none',
                      overflow: 'hidden',
                      transform: pressed ? `scale(${APK_SHOWCASE_ITEM_UI.catalogPressedScale})` : 'scale(1)',
                      transformOrigin: 'center center',
                      transition: `transform ${APK_SHOWCASE_ITEM_UI.catalogTransitionMs}ms ease`
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        width: '100%',
                        border: 0,
                        padding: APK_SHOWCASE_ITEM_UI.catalogCardPadding,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                        background: 'transparent',
                        boxShadow: 'none',
                        textAlign: 'left',
                        cursor: 'pointer',
                        WebkitTapHighlightColor: 'transparent',
                        touchAction: 'manipulation'
                      }}
                      onPointerDown={() => {
                        setPressedSearchResultKey(resultKey)
                      }}
                      onPointerUp={() => {
                        setPressedSearchResultKey(null)
                      }}
                      onPointerCancel={() => {
                        setPressedSearchResultKey(null)
                      }}
                      onPointerLeave={() => {
                        setPressedSearchResultKey(null)
                      }}
                      onClick={() => {
                        setPressedSearchResultKey(null)
                        actions.onOpenThreadFromSearch(result.conversationId, result.messageId)
                      }}
                    >
                      <section
                        style={{
                          width: '100%',
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0, 1fr) auto',
                          alignItems: 'center',
                          gap: APK_EDIT_ITEM_UI.fieldGap
                        }}
                      >
                        <span
                          style={{
                            minWidth: 0,
                            color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                            fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                            lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {result.senderLabel}
                        </span>

                        <span
                          style={{
                            flexShrink: 0,
                            color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                            fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                            lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                            fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {result.createdAtText}
                        </span>
                      </section>

                      <div style={{ height: APK_SHOWCASE_ITEM_UI.adminItemsListGap, flexShrink: 0 }} />

                      <p
                        style={{
                          margin: 0,
                          color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                          fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                          fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}
                      >
                        {highlightQueryText(result.snippet, state.findQuery)}
                      </p>
                    </button>
                  </section>
                )
              })}

              <NdjcPaginationFooter
                pagination={state.searchPagination.error ? { hasMore: false, isLoadingMore: false } : state.searchPagination}
                idleText="Load more"
                loadingText="Loading more..."
                endText={state.searchPagination.error ? "" : "No more results"}
                onLoadMore={actions.onLoadMoreSearchResults}
              />
            </section>
          ) : state.searchPagination.error ? null : state.findQuery.trim() && !state.searchPagination.isLoadingMore ? (
            <section
              className="ndjc-chat-search-results-empty-wrap"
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
                title="No results found"
                message="Try a different keyword."
                verticalPadding={0}
              />
            </section>
          ) : state.findQuery.trim() ? (
            <section
              className="ndjc-chat-search-results-pagination-wrap"
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto'
              }}
            >
              <NdjcPaginationFooter
                pagination={state.searchPagination.error ? { hasMore: false, isLoadingMore: false } : state.searchPagination}
                idleText="Load more"
                loadingText="Loading more..."
                endText=""
                onLoadMore={actions.onLoadMoreSearchResults}
              />
            </section>
          ) : (
            <section
              className="ndjc-chat-search-results-empty-wrap"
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
                title="Search your chat history"
                message="Enter a keyword to find messages in this conversation."
                verticalPadding={0}
              />
            </section>
          )}
        </section>

        <section
          className="ndjc-chat-search-results-header-card"
          style={{
            position: 'absolute',
            zIndex: 3,
            top: 0,
            left: 0,
            right: 0,
            width: '100%',
            height: chatSearchHeaderHeight,
            boxSizing: 'border-box',
            background: APK_SHELL_UI.pageBg,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
            padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${chatSearchHeaderBottomPadding}px`,
            overflow: 'hidden',
            transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
          }}
        >
          <section
            ref={headerRef}
            className="ndjc-chat-search-results-header-column"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: chatSearchHeaderCollapsed
                ? 4
                : APK_EDIT_ITEM_UI.sectionCardGap,
              transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
            }}
          >
            <section
              className="ndjc-chat-search-results-title-block"
              style={{
                width: '100%',
                display: 'grid',
                gap: chatSearchHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint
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
                  transform: chatSearchHeaderCollapsed
                    ? 'translateY(-3px) scale(0.78)'
                    : 'translateY(0) scale(1)',
                  willChange: 'transform',
                  transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                }}
              >
                Chat history
              </h1>

              <p
                style={{
                  margin: 0,
                  height: chatSearchHeaderCollapsed ? 0 : 21,
                  color: APK_EDIT_ITEM_UI.body70,
                  fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                  opacity: chatSearchHeaderCollapsed ? 0 : 1,
                  overflow: 'hidden',
                  transform: chatSearchHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                  willChange: 'opacity, transform',
                  transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                }}
              >
                Search your conversation history.
              </p>

              <p
                style={{
                  margin: 0,
                  height: chatSearchHeaderCollapsed ? 0 : 17,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                  opacity: chatSearchHeaderCollapsed ? 0 : 1,
                  overflow: 'hidden',
                  transform: chatSearchHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                  willChange: 'opacity, transform',
                  transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                }}
              >
                {hint}
              </p>
            </section>

            <NdjcTextField
              value={state.findQuery}
              onChange={actions.onFindQueryChange}
              label="Search messages"
              placeholder="Search messages"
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
          </section>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}