'use client'

import { NdjcCollapsibleWorkspaceHeader, useNdjcCollapsibleAdminHeader } from '../common/showcaseCollapsibleWorkspace'

import { NDJC_UI_COLORS } from '../common/showcaseColorConfig'
import { NDJC_TEXT } from '../common/showcaseTextConfig'
import { NdjcSearchIcon } from '../common/showcaseLayout'
import { NdjcListContent } from '../common/showcaseLayout'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { NdjcCenteredListState } from '../common/showcaseLayout'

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
  const chatSearchListPaddingX = `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px`
  const {
    collapsed: chatSearchHeaderCollapsed,
    headerRef,
    headerBottomPadding: chatSearchHeaderBottomPadding,
    headerTotalHeight: chatSearchHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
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
          className="ndjc-chat-search-results-list-layer ndjc-workspace-scroll"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            width: '100%',
            minHeight: 0,
            background: NDJC_UI_COLORS.pageBackground,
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
            <NdjcListContent
              className="ndjc-chat-search-results-list"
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
                            fontWeight: NDJC_TEXT.weights.bold,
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
            </NdjcListContent>
          ) : state.searchPagination.error ? null : state.findQuery.trim() && !state.searchPagination.isLoadingMore ? (
            <NdjcCenteredListState
              className="ndjc-chat-search-results-empty-wrap"
            >
              <NdjcInlineEmptyState
                title="No results found"
                message="Try a different keyword."
                verticalPadding={0}
              />
            </NdjcCenteredListState>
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
            <NdjcCenteredListState
              className="ndjc-chat-search-results-empty-wrap"
            >
              <NdjcInlineEmptyState
                title="Search your chat history"
                message="Enter a keyword to find messages in this conversation."
                verticalPadding={0}
              />
            </NdjcCenteredListState>
          )}
        </section>

        <NdjcCollapsibleWorkspaceHeader
          className="ndjc-chat-search-results-header-card" height={chatSearchHeaderHeight} bottomPadding={chatSearchHeaderBottomPadding}
          collapsed={chatSearchHeaderCollapsed} contentRef={headerRef}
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
              gap: chatSearchHeaderCollapsed ? NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.collapsedControlGap : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap,

            }}
          >
            <section
              className="ndjc-chat-search-results-title-block"
              style={{
                width: '100%',
                display: 'grid',
                gap: chatSearchHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint,
                marginBottom: chatSearchHeaderCollapsed ? 0 : NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.titleToControls - NDJC_GLOBAL_UI_TOKENS.workspaceSpacing.controlRowGap
              }}
            >
              <NdjcPageTitle
                style={{
                  margin: 0,
                  color: NDJC_ADMIN_TOOL_UI.emphasis,
                  transformOrigin: 'left top',
                  transform: chatSearchHeaderCollapsed
                    ? 'translateY(-3px) scale(0.78)'
                    : 'translateY(0) scale(1)',

                  transition: 'transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
                }}
              >
                Chat history
              </NdjcPageTitle>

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

                  transition: 'opacity var(--ndjc-workspace-fade-duration) var(--ndjc-workspace-easing), transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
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

                  transition: 'opacity var(--ndjc-workspace-fade-duration) var(--ndjc-workspace-easing), transform var(--ndjc-workspace-duration) var(--ndjc-workspace-easing)'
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
                <NdjcSearchIcon />
              )}
            />
          </section>
        </NdjcCollapsibleWorkspaceHeader>
      </section>
    </NdjcUnifiedBackground>
  )
}