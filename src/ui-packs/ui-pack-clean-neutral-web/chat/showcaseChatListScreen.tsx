'use client'

import React from 'react'
import { ChatQueryError } from './showcaseChatQueryError'
import type {
  ShowcaseChatThreadSummaryUi,
  ShowcaseMerchantChatListActions,
  ShowcasePaginationUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  NDJC_BOTTOM_BAR_RESERVE_CSS_VAR,
  cx,
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  APK_SHELL_UI,
  APK_PAGE_SHELL_UI,
  NDJC_ADMIN_TOOL_UI,
  APK_CHAT_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  useNdjcCollapsibleAdminHeader,
  NdjcBaseDialog,
  NdjcAdminPullRefreshContainer
} from '../showcaseCommonComponents'

function apkMerchantThreadMenuItemStyle(disabled = false): React.CSSProperties {
  return {
    width: '100%',
    minHeight: 44,
    border: 0,
    padding: '0 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    color: disabled ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.90)',
    background: APK_CHAT_UI.white,
    boxShadow: 'none',
    fontSize: 14,
    lineHeight: 1.35,
    fontWeight: 400,
    textAlign: 'left',
    cursor: disabled ? 'default' : 'pointer'
  }
}

function MerchantChatThreadRow({
  thread,
  actions,
  onRequestDelete,
  onRequestRename
}: {
  thread: ShowcaseChatThreadSummaryUi
  actions: ShowcaseMerchantChatListActions
  onRequestDelete: (threadId: string, title: string) => void
  onRequestRename: (threadId: string, title: string) => void
}) {
  const [menuExpanded, setMenuExpanded] = React.useState(false)
  const [pressed, setPressed] = React.useState(false)
  const longPressTimerRef = React.useRef<number | null>(null)
  const hasUnread = thread.unreadCount > 0
  const previewText = thread.lastMessage || 'No messages yet'

  function clearLongPressTimer(): void {
    if (longPressTimerRef.current == null) return

    window.clearTimeout(longPressTimerRef.current)
    longPressTimerRef.current = null
  }

  function openMenu(): void {
    clearLongPressTimer()
    setMenuExpanded(true)
  }

  function closeMenu(): void {
    clearLongPressTimer()
    setMenuExpanded(false)
  }

  function startLongPressTimer(): void {
    clearLongPressTimer()

    longPressTimerRef.current = window.setTimeout(() => {
      setMenuExpanded(true)
      longPressTimerRef.current = null
    }, 520)
  }

  React.useEffect(() => {
    return () => clearLongPressTimer()
  }, [])

  return (
    <section
      className={cx('ndjc-merchant-thread-row-wrap', thread.pinned && 'is-pinned', hasUnread && 'has-unread')}
      style={{
        position: 'relative',
        width: '100%',
        minWidth: 0
      }}
      onContextMenu={event => {
        event.preventDefault()
        openMenu()
      }}
    >
      <button
        type="button"
        className="ndjc-merchant-thread-row"
        style={{
          width: '100%',
          minWidth: 0,
          border: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
          borderRadius: APK_SHOWCASE_ITEM_UI.catalogCardRadius,
          padding: APK_SHOWCASE_ITEM_UI.catalogCardPadding,
          display: 'grid',
          gridTemplateRows: 'auto auto',
          gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap,
          color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
          background: NDJC_GLOBAL_UI_TOKENS.colors.surface,
          boxShadow: 'none',
          textAlign: 'left',
          cursor: 'pointer',
          transform: pressed ? `scale(${APK_SHOWCASE_ITEM_UI.catalogPressedScale})` : 'scale(1)',
          transformOrigin: 'center center',
          transition: `transform ${APK_SHOWCASE_ITEM_UI.catalogTransitionMs}ms ease`,
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'manipulation'
        }}
        onPointerDown={() => {
          setPressed(true)
          startLongPressTimer()
        }}
        onPointerUp={() => {
          setPressed(false)
          clearLongPressTimer()
        }}
        onPointerCancel={() => {
          setPressed(false)
          clearLongPressTimer()
        }}
        onPointerLeave={() => {
          setPressed(false)
          clearLongPressTimer()
        }}
        onClick={() => {
          setPressed(false)

          if (menuExpanded) {
            closeMenu()
            return
          }

          actions.onOpenThread(thread.conversationId, thread.title)
        }}
      >
        <section
          className="ndjc-merchant-thread-title-row"
          style={{
            width: '100%',
            minWidth: 0,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            alignItems: 'center',
            gap: 12
          }}
        >
          <section
            style={{
              minWidth: 0,
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <span
              style={{
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                fontWeight: hasUnread ? 700 : 600
              }}
            >
              {thread.title}
            </span>

            {thread.pinned ? (
              <>
                <span style={{ width: 8, flexShrink: 0 }} />

                <span
                  aria-label="Pinned"
                  title="Pinned"
                  style={{
                    width: 14,
                    height: 14,
                    flexShrink: 0,
                    display: 'inline-grid',
                    placeItems: 'center',
                    color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
                    fontSize: 13,
                    lineHeight: 1
                  }}
                >
                  📌
                </span>
              </>
            ) : null}
          </section>

          <span
            style={{
              color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
              fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
              lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
              fontWeight: hasUnread ? 600 : APK_EDIT_ITEM_UI.bodySmallFontWeight,
              whiteSpace: 'nowrap'
            }}
          >
            {thread.lastMessageAtText}
          </span>
        </section>

        <section
          className="ndjc-merchant-thread-preview-row"
          style={{
            width: '100%',
            minWidth: 0,
            display: 'grid',
            gridTemplateColumns: hasUnread ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)',
            alignItems: 'center',
            gap: hasUnread ? 10 : 0
          }}
        >
          <span
            style={{
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: NDJC_GLOBAL_UI_TOKENS.colors.controlWeakText,
              fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
              lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
              fontWeight: hasUnread ? 600 : APK_EDIT_ITEM_UI.bodySmallFontWeight
            }}
          >
            {previewText}
          </span>

          {hasUnread ? (
            <span
              className="ndjc-merchant-thread-unread"
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 999,
                padding: '0 8px',
                boxSizing: 'border-box',
                display: 'inline-grid',
                placeItems: 'center',
                color: NDJC_GLOBAL_UI_TOKENS.colors.surface,
                background: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
                fontSize: 11,
                lineHeight: 1,
                fontWeight: 700
              }}
            >
              {thread.unreadCount}
            </span>
          ) : null}
        </section>
      </button>

      {menuExpanded ? (
        <>
          <button
            type="button"
            aria-label="Dismiss conversation menu"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 20,
              border: 0,
              padding: 0,
              background: 'transparent',
              cursor: 'default'
            }}
            onClick={closeMenu}
          />

          <section
            className="ndjc-merchant-thread-menu"
            style={{
              position: 'absolute',
              zIndex: 21,
              top: 38,
              right: 8,
              width: 220,
              borderRadius: 14,
              padding: '6px 0',
              display: 'grid',
              gap: 0,
              color: APK_CHAT_UI.black,
              background: APK_CHAT_UI.white,
              boxShadow: '0 10px 24px rgba(0, 0, 0, 0.18)',
              overflow: 'hidden'
            }}
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              style={apkMerchantThreadMenuItemStyle()}
              onClick={() => {
                closeMenu()
                onRequestDelete(thread.conversationId, thread.title)
              }}
            >
              Archive conversation
            </button>

            <button
              type="button"
              role="menuitem"
              style={apkMerchantThreadMenuItemStyle()}
              onClick={() => {
                closeMenu()
                onRequestRename(thread.conversationId, thread.title)
              }}
            >
              Rename
            </button>

            <button
              type="button"
              role="menuitem"
              style={apkMerchantThreadMenuItemStyle()}
              onClick={() => {
                closeMenu()
                actions.onTogglePin(thread.conversationId, !thread.pinned)
              }}
            >
              {thread.pinned ? 'Unpin' : 'Pin'}
            </button>
          </section>
        </>
      ) : null}
    </section>
  )
}

export function ShowcaseMerchantChatListScreen({
  threads,
  searchQuery,
  initialLoading,
  refreshing,
  pagination,
  actions
}: {
  threads: ShowcaseChatThreadSummaryUi[]
  searchQuery: string
  initialLoading: boolean
  refreshing: boolean
  pagination: ShowcasePaginationUiState
  actions: ShowcaseMerchantChatListActions
}) {
  const [renameDialogOpen, setRenameDialogOpen] = React.useState(false)
  const [renameThreadId, setRenameThreadId] = React.useState<string | null>(null)
  const [renameText, setRenameText] = React.useState('')
  const [pendingDeleteThreadId, setPendingDeleteThreadId] = React.useState<string | null>(null)
  const [threadSubmittingAction, setThreadSubmittingAction] = React.useState<'rename' | 'delete' | null>(null)
  const chatListPaddingX = '25px'
  const chatListExpandedHeaderContentHeight = 165
  const chatListCollapsedHeaderContentHeight = 110
  const {
    collapsed: chatListHeaderCollapsed,
    headerRef,
    headerBottomPadding: chatListHeaderBottomPadding,
    headerTotalHeight: chatListHeaderHeight,
    listTopPadding,
    handleCollapseScroll
  } = useNdjcCollapsibleAdminHeader({
    headerBottomPadding: APK_EDIT_ITEM_UI.sectionCardGap,
    collapsedHeaderBottomPadding: 8,
    expandedHeaderContentHeight: chatListExpandedHeaderContentHeight,
    collapsedHeaderContentHeight: chatListCollapsedHeaderContentHeight,
    measureKey: [
      threads.length,
      searchQuery,
      pagination.isLoadingMore,
      pagination.hasMore
    ].join('|')
  })

  function openRenameDialog(threadId: string, title: string): void {
    setRenameThreadId(threadId)
    setRenameText(title)
    setRenameDialogOpen(true)
  }

  function closeRenameDialog(): void {
    if (threadSubmittingAction) return

    setRenameDialogOpen(false)
    setRenameThreadId(null)
    setRenameText('')
  }

  function requestDeleteThread(threadId: string): void {
    setPendingDeleteThreadId(threadId)
  }

  function dismissDeleteThreadDialog(): void {
    if (threadSubmittingAction) return

    setPendingDeleteThreadId(null)
  }

  const visibleThreads = threads
  const queryIsBlank = searchQuery.trim().length === 0

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-merchant-chat-list-screen"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <NdjcAdminPullRefreshContainer
          refreshing={refreshing}
          onRefresh={actions.onRefresh}
        >
          <section
            className="ndjc-merchant-chat-list-scroll"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              width: '100%',
              height: '100%',
              minHeight: 0,
              background: '#e9efed',
              padding: `${listTopPadding}px ${chatListPaddingX} calc(var(${NDJC_BOTTOM_BAR_RESERVE_CSS_VAR}, ${APK_PAGE_SHELL_UI.tabBottomReserve}px) + ${APK_SHOWCASE_ITEM_UI.adminItemsListGap}px)`,
              overflowY: 'auto',
              overflowX: 'hidden',
              WebkitOverflowScrolling: 'touch',
              display: 'flex',
              flexDirection: 'column',
              gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap,
              boxSizing: 'border-box'
            }}
            onScroll={event => {
              handleCollapseScroll(event)

              ndjcHandleLoadMoreScroll(
                event,
                pagination.error ? { hasMore: false, isLoadingMore: false } : pagination,
                actions.onLoadMore
              )
            }}
          >
            {pagination.error ? <ChatQueryError message={pagination.error} onRetry={actions.onLoadMore} /> : null}
            {initialLoading ? <NdjcListLoadingStatus text="Loading conversations…" /> : visibleThreads.length ? (
              <section
                className="ndjc-merchant-chat-list-items"
                style={{
                  width: '100%',
                  maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                  margin: '0 auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
                }}
              >
                {visibleThreads.map(thread => (
                  <MerchantChatThreadRow
                    key={thread.conversationId}
                    thread={thread}
                    actions={actions}
                    onRequestDelete={requestDeleteThread}
                    onRequestRename={openRenameDialog}
                  />
                ))}

                <NdjcPaginationFooter
                  pagination={pagination.error ? { hasMore: false, isLoadingMore: false } : pagination}
                  idleText="Load more"
                  loadingText="Loading more..."
                  endText={pagination.error ? "" : "No more conversations"}
                  onLoadMore={actions.onLoadMore}
                />
              </section>
            ) : pagination.error ? null : (
              <section
                className="ndjc-merchant-chat-list-empty-wrap"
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
                  title={queryIsBlank ? 'No messages yet' : 'No results'}
                  message={queryIsBlank
                    ? 'New conversations will appear here.'
                    : 'Try a different name.'}
                  verticalPadding={0}
                />
              </section>
            )}
          </section>

          <section
            className="ndjc-merchant-chat-header-wrap"
            style={{
              position: 'absolute',
              zIndex: 3,
              top: 0,
              left: 0,
              right: 0,
              width: '100%',
              height: chatListHeaderHeight,
              boxSizing: 'border-box',
              background: APK_SHELL_UI.pageBg,
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
              borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
              boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
              padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${chatListHeaderBottomPadding}px`,
              overflow: 'hidden',
              transition: 'height 180ms cubic-bezier(0.2, 0, 0, 1), padding-bottom 180ms cubic-bezier(0.2, 0, 0, 1)'
            }}
          >
            <section
              ref={headerRef}
              className="ndjc-merchant-chat-header-column"
              style={{
                width: '100%',
                maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
                margin: '0 auto',
                display: 'flex',
                flexDirection: 'column',
                gap: chatListHeaderCollapsed
                  ? 4
                  : APK_EDIT_ITEM_UI.sectionCardGap,
                transition: 'gap 180ms cubic-bezier(0.2, 0, 0, 1)'
              }}
            >
              <section
                className="ndjc-merchant-chat-title-block"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: chatListHeaderCollapsed ? 0 : APK_EDIT_ITEM_UI.titleToHint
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
                    transform: chatListHeaderCollapsed
                      ? 'translateY(-3px) scale(0.78)'
                      : 'translateY(0) scale(1)',
                    willChange: 'transform',
                    transition: 'transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  Customer messages
                </h1>

                <p
                  style={{
                    margin: 0,
                    height: chatListHeaderCollapsed ? 0 : 21,
                    color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight,
                    opacity: chatListHeaderCollapsed ? 0 : 1,
                    overflow: 'hidden',
                    transform: chatListHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                    willChange: 'opacity, transform',
                    transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  Manage conversations.
                </p>

                <p
                  style={{
                    margin: 0,
                    height: chatListHeaderCollapsed ? 0 : 17,
                    color: APK_EDIT_ITEM_UI.body55,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                    opacity: chatListHeaderCollapsed ? 0 : 1,
                    overflow: 'hidden',
                    transform: chatListHeaderCollapsed ? 'translateY(-4px)' : 'translateY(0)',
                    willChange: 'opacity, transform',
                    transition: 'opacity 160ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1)'
                  }}
                >
                  {visibleThreads.length} conversations
                </p>
              </section>

              <NdjcTextField
                value={searchQuery}
                onChange={actions.onSearchQueryChange}
                label="Search customers"
                placeholder="Search customers"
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
        </NdjcAdminPullRefreshContainer>

        {renameDialogOpen ? (
          <NdjcBaseDialog
            title="Rename conversation"
            confirmText="Save"
            dismissText="Cancel"
            confirmEnabled={renameText.trim().length > 0 && !threadSubmittingAction}
            confirmLoading={threadSubmittingAction === 'rename'}
            onConfirmClick={() => {
              const id = renameThreadId

              if (!id?.trim() || threadSubmittingAction) return

              setThreadSubmittingAction('rename')
              void Promise.resolve(actions.onRenameThread(id, renameText))
                .then(() => {
                  setRenameDialogOpen(false)
                  setRenameThreadId(null)
                  setRenameText('')
                })
                .catch(() => {})
                .finally(() => {
                  setThreadSubmittingAction(null)
                })
            }}
            onDismissClick={closeRenameDialog}
            onDismissRequest={closeRenameDialog}
            textContent={
              <NdjcTextField
                value={renameText}
                onChange={setRenameText}
                label="Name"
                singleLine
              />
            }
          />
        ) : null}

        {pendingDeleteThreadId ? (
          <NdjcBaseDialog
            title="Archive conversation?"
            message="Hide this conversation from your list. Its history and name are kept. A new customer message will restore it."
            confirmText="Archive"
            dismissText="Cancel"
            destructiveConfirm
            confirmEnabled={!threadSubmittingAction}
            confirmLoading={threadSubmittingAction === 'delete'}
            onConfirmClick={() => {
              const id = pendingDeleteThreadId

              if (!id.trim() || threadSubmittingAction) return

              setThreadSubmittingAction('delete')
              void Promise.resolve(actions.onDeleteThread(id))
                .then(() => {
                  setPendingDeleteThreadId(null)
                })
                .catch(() => {})
                .finally(() => {
                  setThreadSubmittingAction(null)
                })
            }}
            onDismissClick={dismissDeleteThreadDialog}
            onDismissRequest={dismissDeleteThreadDialog}
          />
        ) : null}
      </section>
    </NdjcUnifiedBackground>
  )
}

export function ShowcaseMerchantChatList({
  threads,
  searchQuery,
  initialLoading,
  refreshing,
  pagination,
  actions
}: {
  threads: ShowcaseChatThreadSummaryUi[]
  searchQuery: string
  initialLoading: boolean
  refreshing: boolean
  pagination: ShowcasePaginationUiState
  actions: ShowcaseMerchantChatListActions
}) {
  return (
    <ShowcaseMerchantChatListScreen
      threads={threads}
      searchQuery={searchQuery}
      initialLoading={initialLoading}
      refreshing={refreshing}
      pagination={pagination}
      actions={actions}
    />
  )
}