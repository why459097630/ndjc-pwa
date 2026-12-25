'use client'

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
  NdjcSelectionCheckbox,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcFullscreenImageViewerScreen,
  NdjcSingleEditableImage,
  NdjcLinkedCatalogItemCard
} from '../showcaseCommonComponents'
import { AnnouncementFeedCard } from '../common/showcaseAnnouncement'

function AnnouncementDraftCard({
  item,
  selected,
  onOpen,
  onPreview,
  onToggleSelect
}: {
  item: ShowcaseAnnouncementCard
  selected: boolean
  onOpen: (id: string) => void
  onPreview: (id: string) => void
  onToggleSelect: (id: string) => void
}) {
  const coverUrl = item.cardCoverUrl !== undefined ? item.cardCoverUrl : item.coverUrl
  const previewText = String(item.bodyPreview || item.bodyText || 'This is a short preview...').trim()
  const timeText = String(item.timeText || 'Draft').trim()

  return (
    <NdjcLinkedCatalogItemCard
      title="Draft announcement"
      titleStyle={{
        color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
        fontSize: 15,
        lineHeight: 1.25,
        fontWeight: 700,
        letterSpacing: '-0.15px'
      }}
      imageUrl={coverUrl}
      selected={selected}
      available={Boolean(coverUrl)}
      allowClickWhenUnavailable
      imageUnavailableText="No image"
      showSelectedOutline={false}
      onOpen={() => onPreview(item.id)}
      middle={
        <span
          className="ndjc-announcement-draft-preview"
          style={{
            width: '100%',
            minWidth: 0,
            display: 'block',
            color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
            fontSize: 12,
            lineHeight: 1.25,
            fontWeight: 400,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {previewText}
        </span>
      }
      bottom={
        <span
          className="ndjc-announcement-draft-meta-row"
          style={{
            width: '100%',
            minWidth: 0,
            display: 'block',
            color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
            fontSize: 12,
            lineHeight: 1.25,
            fontWeight: 400,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {timeText}
        </span>
      }
      trailing={
        <span
          className="ndjc-announcement-draft-trailing"
          style={{
            height: APK_SHOWCASE_ITEM_UI.catalogImageSize,
            minWidth: APK_CORE_UI.checkboxSize,
            display: 'grid',
            gridTemplateRows: '28px auto 1fr auto',
            alignItems: 'start',
            justifyItems: 'end'
          }}
          onPointerDown={event => {
            event.stopPropagation()
          }}
          onClick={event => {
            event.stopPropagation()
          }}
        >
          <span aria-hidden="true" />

          <NdjcSelectionCheckbox
            selected={selected}
            onClick={() => onToggleSelect(item.id)}
            label="Select announcement draft"
          />

          <span aria-hidden="true" />

          <button
            type="button"
            className="ndjc-announcement-draft-edit-button"
            style={{
              border: 0,
              borderRadius: 0,
              padding: 0,
              display: 'block',
              color: NDJC_GLOBAL_UI_TOKENS.colors.controlEmphasis,
              background: 'transparent',
              boxShadow: 'none',
              fontSize: 12,
              lineHeight: 1.25,
              fontWeight: 700,
              cursor: 'pointer',
              WebkitTapHighlightColor: 'transparent',
              touchAction: 'manipulation'
            }}
            onPointerDown={event => {
              event.stopPropagation()
            }}
            onClick={event => {
              event.preventDefault()
              event.stopPropagation()
              onOpen(item.id)
            }}
          >
            Edit
          </button>
        </span>
      }
    />
  )
}

function ShowcaseAdminAnnouncementEditPreview({
  item,
  onClose,
  onOpenImage
}: {
  item: ShowcaseAnnouncementCard | null
  onClose: () => void
  onOpenImage?: (url: string) => void
}) {
  if (!item) return null

  return (
    <section
      className="ndjc-admin-announcement-preview-dialog-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        padding: '0 16px',
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0, 0, 0, 0.34)'
      }}
      onClick={onClose}
    >
      <section
        className="ndjc-admin-announcement-preview-dialog-card"
        style={{
          width: '100%',
          maxWidth: 420,
          minWidth: 0
        }}
        onClick={event => {
          event.stopPropagation()
        }}
      >
        <AnnouncementFeedCard
          card={item}
          coverUrl={item.feedCoverUrl !== undefined ? item.feedCoverUrl : item.coverUrl}
          forceExpand
          onOpenAnnouncement={() => {}}
          onExpandAnnouncement={() => {}}
          onOpenImagePreview={url => onOpenImage?.(url)}
        />
      </section>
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
  const [showDeleteDraftConfirm, setShowDeleteDraftConfirm] = React.useState(false)
  const [showPublishConfirm, setShowPublishConfirm] = React.useState(false)
  const [announcementComposerCollapsedByUser, setAnnouncementComposerCollapsedByUser] = React.useState(false)
  const [isAnnouncementEditorCompact, setIsAnnouncementEditorCompact] = React.useState(false)
  const announcementCoverInputRef = React.useRef<HTMLInputElement | null>(null)
  const headerRef = React.useRef<HTMLElement | null>(null)
  const [headerHeight, setHeaderHeight] = React.useState(0)

  React.useEffect(() => {
    if (!state.composerExpanded) {
      setAnnouncementComposerCollapsedByUser(false)
    }
  }, [state.composerExpanded])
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
  const selectedDraftCount = state.selectedIds.length
  const hasEditorCover = Boolean(cover?.trim())
  const showAnnouncementComposer = state.composerExpanded && !announcementComposerCollapsedByUser
  const canStartNewAnnouncement = (state.canStartNew || announcementComposerCollapsedByUser) && !state.isSubmitting
  const canPublishFromEditor = showAnnouncementComposer && hasEditorCover && selectedDraftCount === 0
  const canPublishSelectedDraft = !hasEditorCover && selectedDraftCount === 1
  const canPublishAnnouncement = (canPublishFromEditor || canPublishSelectedDraft) && !state.isSubmitting
  const publishText = canPublishSelectedDraft ? 'Publish 1' : 'Publish'
  const announcementEditHeaderBottomPadding = APK_EDIT_ITEM_UI.sectionCardGap
  const announcementEditListPaddingX = '25px'
  const announcementContentFieldHeight = isAnnouncementEditorCompact ? 100 : 120
  const listTopPadding = headerHeight + APK_SHOWCASE_ITEM_UI.adminItemsListGap
  const deleteText = `Delete ${state.selectedIds.length}`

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
            <>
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
                    selected={state.selectedIds.includes(item.id)}
                    onOpen={id => {
                      setAnnouncementComposerCollapsedByUser(false)
                      actions.onOpenItem(id)
                    }}
                    onPreview={actions.onPreviewItem}
                    onToggleSelect={actions.onToggleSelect}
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
            </>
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
                message="Tap New to create an announcement draft."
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
                gap: APK_EDIT_ITEM_UI.sectionCardGap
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
                <h1
                  style={{
                    margin: 0,
                    color: NDJC_ADMIN_TOOL_UI.emphasis,
                    fontSize: APK_EDIT_ITEM_UI.titleFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
                    letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
                    textRendering: 'geometricPrecision'
                  }}
                >
                  <span style={{ display: 'block' }}>Publish</span>
                  <span style={{ display: 'block' }}>announcement</span>
                </h1>

                <p
                  style={{
                    margin: 0,
                    color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodyMediumFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodyMediumLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodyMediumFontWeight
                  }}
                >
                  Only one announcement can be published at a time.
                </p>

                <p
                  style={{
                    margin: 0,
                    color: APK_EDIT_ITEM_UI.body55,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.draftItems.length} drafts
                </p>
              </section>

              <section
                className="ndjc-admin-announcement-new-row"
                style={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: APK_EDIT_ITEM_UI.fieldGap,
                  alignItems: 'center'
                }}
              >
                <NdjcControlPillButton
                  disabled={!canStartNewAnnouncement}
                  active={canStartNewAnnouncement}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (!canStartNewAnnouncement) return
                    setAnnouncementComposerCollapsedByUser(false)
                    actions.onStartNew()
                  }}
                >
                  New
                </NdjcControlPillButton>

                <NdjcControlPillButton
                  disabled={!canPublishAnnouncement}
                  active={canPublishAnnouncement}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (!canPublishAnnouncement) return
                    setShowPublishConfirm(true)
                  }}
                >
                  {state.submittingAction === 'publish' ? 'Publishing...' : publishText}
                </NdjcControlPillButton>
              </section>
            </section>

            {showAnnouncementComposer ? (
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

                <section
                  className="ndjc-admin-announcement-editor-action-row"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: APK_EDIT_ITEM_UI.fieldGap
                  }}
                >
                  <NdjcControlPillButton
                    disabled={!state.canSaveDraft || state.isSubmitting}
                    isLoading={state.submittingAction === 'save'}
                    active={state.canSaveDraft && !state.isSubmitting}
                    tone="adminAction"
                    fullWidth
                    onClick={() => {
                      if (state.isSubmitting) return
                      actions.onSaveDraft()
                    }}
                  >
                    {state.submittingAction === 'save' ? 'Saving...' : 'Save draft'}
                  </NdjcControlPillButton>

                  <NdjcControlPillButton
                    disabled={state.isSubmitting}
                    active={!state.isSubmitting}
                    tone="adminAction"
                    fullWidth
                    onClick={() => {
                      if (state.isSubmitting) return
                      setAnnouncementComposerCollapsedByUser(true)
                    }}
                  >
                    Collapse
                  </NdjcControlPillButton>
                </section>
              </section>
            ) : null}

            <section
              className="ndjc-admin-announcement-selection-tools"
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: APK_EDIT_ITEM_UI.fieldGap,
                alignItems: 'center'
              }}
            >
              <NdjcControlPillButton
                disabled={!state.selectedIds.length}
                active={Boolean(state.selectedIds.length)}
                tone="adminAction"
                fullWidth
                onClick={actions.onClearSelection}
              >
                Clear
              </NdjcControlPillButton>

              <NdjcControlPillButton
                disabled={!state.canDeleteSelected || state.isSubmitting}
                active={state.canDeleteSelected && !state.isSubmitting}
                tone="adminAction"
                fullWidth
                onClick={() => {
                  if (state.isSubmitting) return
                  setShowDeleteDraftConfirm(true)
                }}
              >
                {state.submittingAction === 'delete' ? 'Deleting...' : deleteText}
              </NdjcControlPillButton>
            </section>
          </section>
        </section>

        <NdjcSnackbarHost message={state.statusMessage || state.successMessage} />

        <ShowcaseAdminAnnouncementEditPreview
          item={state.previewVisible ? state.previewItem : null}
          onClose={actions.onDismissPreview}
          onOpenImage={url => {
            const cleanUrl = url.trim()
            if (!cleanUrl) return

            setCoverPreview({
              images: [cleanUrl],
              startIndex: 0
            })
          }}
        />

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
          message="You have unsaved item changes. Leave this page and discard them?"
          confirmText="Discard"
          dismissText="Stay"
          destructiveConfirm
          onConfirmClick={actions.onConfirmExit}
          onDismissClick={actions.onDismissExitConfirm}
          onDismissRequest={actions.onDismissExitConfirm}
        />
      ) : null}

        {showDeleteDraftConfirm ? (
          <NdjcBaseDialog
            title="Delete selected drafts?"
            message={`This will permanently delete ${state.selectedIds.length} selected draft item(s).`}
            confirmText="Delete"
            dismissText="Cancel"
            destructiveConfirm
            confirmEnabled={!state.isSubmitting}
            confirmLoading={state.submittingAction === 'delete'}
            onConfirmClick={() => {
              if (state.isSubmitting) return

              void Promise.resolve(actions.onDeleteSelected())
                .then(() => {
                  setShowDeleteDraftConfirm(false)
                })
            }}
            onDismissClick={() => {
              if (state.isSubmitting) return
              setShowDeleteDraftConfirm(false)
            }}
            onDismissRequest={() => {
              if (state.isSubmitting) return
              setShowDeleteDraftConfirm(false)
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