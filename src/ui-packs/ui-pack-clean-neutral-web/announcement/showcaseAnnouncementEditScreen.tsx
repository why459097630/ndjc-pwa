'use client'

import { NdjcSecondaryButton } from '../common/showcaseControls'
import { NDJC_TEXT_STYLES } from '../common/showcaseTextConfig'
import { NDJC_TEXT } from '../common/showcaseTextConfig'
import { NdjcTwoColumnGrid, NdjcListContent } from '../common/showcaseLayout'
import { NdjcIconButton } from '../common/showcaseControls'
import { NdjcConversationTimePill } from '../showcaseChatScreens'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { EditItemBodySmallText, EditItemBodyText } from '../common/showcaseEditItem'

import React from 'react'
import type {
  ShowcaseAnnouncementCard,
  ShowcaseAnnouncementEditActions,
  ShowcaseAnnouncementEditUiState
} from '@/contracts/showcase-ui'
import {
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  APK_SHELL_UI,
  APK_PAGE_SHELL_UI,
  APK_CORE_UI,
  NDJC_ADMIN_TOOL_UI,
  APK_SHOWCASE_ITEM_UI,
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcControlPillButton,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcFullscreenImageViewerScreen,
  NdjcSingleEditableImage,
} from '../showcaseCommonComponents'
import { AnnouncementFeedCard } from '../common/showcaseAnnouncement'

const draftActionSlotStyle: React.CSSProperties = {
  position: 'relative', width: 24, height: 24, flex: '0 0 24px'
}

const draftActionButtonStyle: React.CSSProperties = {
  position: 'absolute', top: -8, left: -8,
  color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted
}

function AnnouncementDraftCard({
  item, disabled, onEdit, onDelete, onOpenImage
}: {
  item: ShowcaseAnnouncementCard
  disabled: boolean
  onEdit: () => void
  onDelete: () => void
  onOpenImage: (url: string) => void
}) {
  return (
    <section style={{ width: '100%', display: 'grid', gap: 8 }}>
      <NdjcConversationTimePill text={item.timeText || 'Draft'} />
      <AnnouncementFeedCard
        card={item}
        coverUrl={item.feedCoverUrl !== undefined ? item.feedCoverUrl : item.coverUrl}
        onOpenAnnouncement={onEdit}
        onExpandAnnouncement={() => {}}
        onOpenImagePreview={onOpenImage}
        leadingActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={draftActionSlotStyle}>
              <NdjcIconButton
              aria-label="Edit draft"
              style={draftActionButtonStyle}
              disabled={disabled}
              onClick={disabled ? undefined : onEdit}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 20 4.5-1 11-11-3.5-3.5-11 11L4 20Z M14.5 6l3.5 3.5" /></svg>
              </NdjcIconButton>
            </span>
            <span style={draftActionSlotStyle}>
              <NdjcIconButton
              aria-label="Delete draft"
              style={draftActionButtonStyle}
              disabled={disabled}
              onClick={disabled ? undefined : onDelete}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" /></svg>
              </NdjcIconButton>
            </span>
          </div>
        }
      />
    </section>
  )
}

function AnnouncementPublishConfirm({
  isSubmitting,
  isPublishing,
  onConfirm,
  onDismiss
}: {
  isSubmitting: boolean
  isPublishing: boolean
  onConfirm: () => void
  onDismiss: () => void
}) {
  return (
    <NdjcBaseDialog
      title="Publish announcement?"
      message="This will publish the current announcement immediately."
      confirmText="Publish"
      dismissText="Cancel"
      confirmEnabled={!isSubmitting}
      confirmLoading={isPublishing}
      onConfirmClick={onConfirm}
      onDismissClick={onDismiss}
      onDismissRequest={onDismiss}
    />
  )
}

export function ShowcaseAdminAnnouncementEdit({
  state,
  actions
}: {
  state: ShowcaseAnnouncementEditUiState
  actions: ShowcaseAnnouncementEditActions
}) {
  const [coverPreview, setCoverPreview] = React.useState<{
    images: string[]
    startIndex: number
  } | null>(null)
  const [deleteDraftId, setDeleteDraftId] = React.useState<string | null>(null)
  const [pendingEditId, setPendingEditId] = React.useState<string | null>(null)
  const [showPublishConfirm, setShowPublishConfirm] = React.useState(false)
  const [isAnnouncementEditorCompact, setIsAnnouncementEditorCompact] = React.useState(false)
  const announcementCoverInputRef = React.useRef<HTMLInputElement | null>(null)
  const headerRef = React.useRef<HTMLElement | null>(null)
  const [headerHeight, setHeaderHeight] = React.useState(0)

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const mediaQuery = window.matchMedia('(max-width: 480px)')

    const updateCompactState = () => {
      setIsAnnouncementEditorCompact(mediaQuery.matches)
    }

    updateCompactState()

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateCompactState)

      return () => {
        mediaQuery.removeEventListener('change', updateCompactState)
      }
    }

    mediaQuery.addListener(updateCompactState)

    return () => {
      mediaQuery.removeListener(updateCompactState)
    }
  }, [])
  React.useEffect(() => {
    const target = headerRef.current
    if (!target) return

    const updateHeight = () => {
      setHeaderHeight(target.getBoundingClientRect().height)
    }

    updateHeight()

    if (typeof ResizeObserver === 'undefined') {
      window.setTimeout(updateHeight, 0)
      return
    }

    const observer = new ResizeObserver(updateHeight)
    observer.observe(target)

    return () => observer.disconnect()
  }, [
    state.bodyDraft,
    state.coverDraftUrl,
    state.composerExpanded,
    state.canStartNew,
    state.canDeleteSelected,
    state.canSaveDraft,
    state.canPublish,
    state.isSubmitting,
    state.isBlockingInput,
    state.selectedIds.length
  ])

  function openAnnouncementCoverPicker(): void {
    if (state.isBlockingInput) return

    announcementCoverInputRef.current?.click()
  }

  function handleAnnouncementCoverFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.[0] ?? null
    event.currentTarget.value = ''

    if (!file) return

    actions.onPickCover(file)
  }

  const maxChars = 100
  const body = state.bodyDraft
  const cover = state.coverDraftUrl
  const canPublishAnnouncement = state.canPublish && !state.isSubmitting
  const announcementEditHeaderBottomPadding = APK_EDIT_ITEM_UI.sectionCardGap
  const announcementEditListPaddingX = `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px`
  const announcementContentFieldHeight = isAnnouncementEditorCompact ? 100 : 120
  const listTopPadding = headerHeight + APK_SHOWCASE_ITEM_UI.adminItemsListGap

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-admin-announcement-edit-screen"
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <input
          ref={announcementCoverInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleAnnouncementCoverFileChange}
        />

        <section
          className="ndjc-admin-announcement-grid-layer"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            width: '100%',
            height: '100%',
            minHeight: 0,
            background: APK_SHELL_UI.pageBg,
            padding: `${listTopPadding}px ${announcementEditListPaddingX} calc(${APK_PAGE_SHELL_UI.screenPadding}px + env(safe-area-inset-bottom))`,
            boxSizing: 'border-box',
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gridTemplateRows: state.draftItems.length || state.isSubmitting || state.pagination.hasMore ? undefined : 'minmax(0, 1fr)',
            gridAutoRows: state.draftItems.length || state.isSubmitting || state.pagination.hasMore ? 'max-content' : undefined,
            alignContent: state.draftItems.length || state.isSubmitting || state.pagination.hasMore ? 'start' : 'stretch',
            gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap
          }}
          onScroll={event => ndjcHandleLoadMoreScroll(
            event,
            state.pagination,
            actions.onLoadMore
          )}
        >
          {state.draftItems.length || state.isSubmitting || state.pagination.hasMore ? (
            <NdjcListContent style={{ display: 'grid', gap: APK_SHOWCASE_ITEM_UI.adminItemsListGap }}>
              {!state.draftItems.length && !state.isSubmitting && (
                <NdjcInlineEmptyState
                  title="No drafts in loaded announcements"
                  message="Load more to check older announcements."
                  verticalPadding={0}
                />
              )}
              {state.draftItems.map(item => (
                <div
                  key={item.id}
                  style={{
                    width: '100%',
                    minWidth: 0,
                    gridColumn: '1 / -1'
                  }}
                >
                  <AnnouncementDraftCard
                    item={item}
                    disabled={state.isSubmitting}
                    onEdit={() => {
                      if (state.editingId === item.id) return
                      if (state.hasUnsavedChanges) setPendingEditId(item.id)
                      else actions.onOpenItem(item.id)
                    }}
                    onDelete={() => setDeleteDraftId(item.id)}
                    onOpenImage={url => setCoverPreview({ images: [url], startIndex: 0 })}
                  />
                </div>
              ))}

              <div
                style={{
                  gridColumn: '1 / -1'
                }}
              >
                <NdjcPaginationFooter
                  pagination={state.pagination}
                  idleText="Load more"
                  loadingText="Loading more..."
                  endText="No more drafts"
                  onLoadMore={actions.onLoadMore}
                />
              </div>
            </NdjcListContent>
          ) : (
            <section
              style={{
                gridColumn: '1 / -1',
                width: '100%',
                height: '100%',
                minHeight: 0,
                display: 'grid',
                placeItems: 'center'
              }}
            >
              <NdjcInlineEmptyState
                title="No drafts yet"
                message="Add a cover above to save or publish an announcement."
                verticalPadding={0}
              />
            </section>
          )}
        </section>

        <section
          ref={headerRef}
          className="ndjc-admin-announcement-header-wrap"
          style={{
            position: 'absolute',
            zIndex: 3,
            top: 0,
            left: 0,
            right: 0,
            width: '100%',
            boxSizing: 'border-box',
            background: APK_SHELL_UI.pageBg,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            borderBottom: `1px solid ${NDJC_GLOBAL_UI_TOKENS.colors.divider}`,
            boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)',
            padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px ${announcementEditHeaderBottomPadding}px`
          }}
        >
          <section
            className="ndjc-admin-announcement-header-column"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              margin: '0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: APK_EDIT_ITEM_UI.fieldGap
            }}
          >
            <section
              className="ndjc-admin-announcement-title-action-row"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: NDJC_GLOBAL_UI_TOKENS.pageTitle.contentGap
              }}
            >
              <section
                className="ndjc-admin-announcement-title-block"
                style={{
                  minWidth: 0,
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.titleToHint
                }}
              >
                <NdjcPageTitle
                  style={{
                    margin: 0,
                    color: NDJC_ADMIN_TOOL_UI.emphasis,
                  }}
                >
                  Publish announcement
                </NdjcPageTitle>

                <EditItemBodyText>
                  Only one announcement can be published at a time.
                </EditItemBodyText>

                <EditItemBodySmallText>
                  {state.draftItems.length} drafts
                </EditItemBodySmallText>
              </section>

            </section>

            <section
                className="ndjc-admin-announcement-composer-inline"
                style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_EDIT_ITEM_UI.sectionCardGap
                }}
              >
                <section
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)',
                    gap: APK_EDIT_ITEM_UI.fieldGap,
                    alignItems: 'start'
                  }}
                >
                  <section
                    style={{
                      minWidth: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7
                    }}
                  >
                    <p
                      style={{
                        margin: 0,
                        color: NDJC_GLOBAL_UI_TOKENS.colors.textStrong,
                        fontSize: APK_EDIT_ITEM_UI.labelFontSize,
                        lineHeight: APK_EDIT_ITEM_UI.labelLineHeight,
                        fontWeight: APK_EDIT_ITEM_UI.labelFontWeight
                      }}
                    >
                      Cover image *
                    </p>

                    <NdjcSingleEditableImage
                      src={cover}
                      label="Cover"
                      enabled={!state.isBlockingInput}
                      onPick={openAnnouncementCoverPicker}
                      onRemove={actions.onRemoveCover}
                      onPreview={cover?.trim() ? () => {
                        const cleanCoverUrl = cover.trim()
                        if (!cleanCoverUrl) return

                        setCoverPreview({
                          images: [cleanCoverUrl],
                          startIndex: 0
                        })
                      } : undefined}
                    />

                    {state.coverUploadErrorMessage ? (
                      <p
                        style={{
                          margin: 0,
                          color: APK_EDIT_ITEM_UI.error80,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {state.coverUploadErrorMessage}
                      </p>
                    ) : null}
                  </section>

                  <section
                    style={{
                      minWidth: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: APK_EDIT_ITEM_UI.fieldGap
                    }}
                  >
                    <NdjcTextField
                      value={body}
                      onChange={value => actions.onBodyChange(value.slice(0, maxChars))}
                      label="Content"
                      placeholder="Write details"
                      singleLine={false}
                      minLines={3}
                      fieldMinHeightOverride={announcementContentFieldHeight}
                      fieldHeightOverride={announcementContentFieldHeight}
                    />

                    <section
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <span style={{ flex: 1, minWidth: 0 }} />

                      <span
                        style={{
                          color: APK_EDIT_ITEM_UI.body55,
                          fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                          lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                          fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {Math.min(body.length, maxChars)}/{maxChars}
                      </span>
                    </section>
                  </section>
                </section>

                <NdjcTwoColumnGrid
                  className="ndjc-admin-announcement-editor-action-row"
                >
                  <NdjcSecondaryButton
                    disabled={!state.canSaveDraft || state.isSubmitting}
                    isLoading={state.submittingAction === 'save'}
                    fullWidth
                    onClick={() => {
                      if (state.isSubmitting) return
                      actions.onSaveDraft()
                    }}
                  >
                    {state.submittingAction === 'save' ? 'Saving...' : 'Save draft'}
                  </NdjcSecondaryButton>

                  <NdjcControlPillButton
                    disabled={!canPublishAnnouncement}
                    active={canPublishAnnouncement}
                    tone="adminAction"
                    fullWidth
                    onClick={() => {
                      if (canPublishAnnouncement) setShowPublishConfirm(true)
                    }}
                  >
                    {state.submittingAction === 'publish' ? 'Publishing...' : 'Publish'}
                  </NdjcControlPillButton>
                </NdjcTwoColumnGrid>
              </section>

          </section>
        </section>

        <NdjcSnackbarHost message={state.statusMessage || state.successMessage} />

        {coverPreview ? (
          <NdjcFullscreenImageViewerScreen
            images={coverPreview.images}
            startIndex={coverPreview.startIndex}
            onDismiss={() => setCoverPreview(null)}
          />
        ) : null}

      {state.pendingExitTarget ? (
        <NdjcBaseDialog
          title="Discard unsaved changes?"
          message="You have unsaved announcement changes. Leave this page and discard them?"
          confirmText="Discard"
          dismissText="Stay"
          destructiveConfirm
          onConfirmClick={actions.onConfirmExit}
          onDismissClick={actions.onDismissExitConfirm}
          onDismissRequest={actions.onDismissExitConfirm}
        />
      ) : null}

        {pendingEditId ? (
          <NdjcBaseDialog
            title="Discard unsaved changes?"
            message="Open this draft and discard the current unsaved changes?"
            confirmText="Discard"
            dismissText="Stay"
            destructiveConfirm
            onConfirmClick={() => {
              actions.onOpenItem(pendingEditId)
              setPendingEditId(null)
            }}
            onDismissClick={() => setPendingEditId(null)}
            onDismissRequest={() => setPendingEditId(null)}
          />
        ) : null}

        {deleteDraftId ? (
          <NdjcBaseDialog
            title="Delete draft?"
            message="This will permanently delete this draft."
            confirmText="Delete"
            dismissText="Cancel"
            destructiveConfirm
            confirmEnabled={!state.isSubmitting}
            confirmLoading={state.submittingAction === 'delete'}
            onConfirmClick={() => {
              if (state.isSubmitting) return
              void Promise.resolve(actions.onDeleteDraft(deleteDraftId)).then(() => setDeleteDraftId(null))
            }}
            onDismissClick={() => {
              if (!state.isSubmitting) setDeleteDraftId(null)
            }}
            onDismissRequest={() => {
              if (!state.isSubmitting) setDeleteDraftId(null)
            }}
          />
        ) : null}

        {showPublishConfirm ? (
          <AnnouncementPublishConfirm
            isSubmitting={state.isSubmitting}
            isPublishing={state.submittingAction === 'publish'}
            onConfirm={() => {
              if (state.isSubmitting) return

              void Promise.resolve(actions.onPushNow())
                .then(() => {
                  setShowPublishConfirm(false)
                })
            }}
            onDismiss={() => {
              if (state.isSubmitting) return
              setShowPublishConfirm(false)
            }}
          />
        ) : null}

      </section>
    </NdjcUnifiedBackground>
  )
}
