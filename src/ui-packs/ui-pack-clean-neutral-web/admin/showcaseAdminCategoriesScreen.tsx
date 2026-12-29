'use client'

import { NdjcSecondaryButton } from '../common/showcaseControls'
import { NdjcReorderCategoryChip } from '../common/showcaseReorderCategoryChip'
import { useLongPressVerticalReorder } from '@/core/interactions/useLongPressVerticalReorder'
import { NdjcTwoColumnGrid } from '../common/showcaseLayout'
import { NdjcPageContent } from '../common/showcaseLayout'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { EditItemSectionTitle, EditItemBodySmallText } from '../common/showcaseEditItem'

import React from 'react'
import type {
  ShowcaseAdminActions,
  ShowcaseAdminUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcControlPillButton,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcAdminPullRefreshContainer
} from '../showcaseCommonComponents'

export function ShowcaseAdminCategories({
  state,
  actions
}: {
  state: ShowcaseAdminUiState
  actions: ShowcaseAdminActions
}) {
  const [newCategory, setNewCategory] = React.useState('')
  const [selectedCategoryName, setSelectedCategoryName] = React.useState<string | null>(null)
  const [showRenameDialog, setShowRenameDialog] = React.useState(false)
  const [renameFrom, setRenameFrom] = React.useState<string | null>(null)
  const [renameTo, setRenameTo] = React.useState('')
  const [dialogFeedbackRequested, setDialogFeedbackRequested] = React.useState(false)
  const [dialogFeedback, setDialogFeedback] = React.useState<string | null>(null)

  const categorySubmittingAction = state.categorySubmittingAction
  const categorySubmitting = Boolean(categorySubmittingAction)
  const reorder = useLongPressVerticalReorder({
    items: state.adminCategories,
    disabled: categorySubmitting,
    onDragStart: setSelectedCategoryName,
    onReorder: actions.onReorderCategories
  })

  React.useEffect(() => {
    if (!categorySubmitting && selectedCategoryName && !state.adminCategories.includes(selectedCategoryName)) setSelectedCategoryName(null)
  }, [categorySubmitting, selectedCategoryName, state.adminCategories])

  React.useEffect(() => {
    if (dialogFeedbackRequested && state.snackbarMessage) setDialogFeedback(state.snackbarMessage)
  }, [dialogFeedbackRequested, state.snackbarMessage])

  function clearDialogFeedback(): void {
    setDialogFeedbackRequested(false)
    setDialogFeedback(null)
  }

  function closeRenameDialog(): void {
    clearDialogFeedback()
    setShowRenameDialog(false)
    setRenameFrom(null)
    setRenameTo('')
  }

  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-admin-categories-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-apk-admin-categories-box"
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
            className="ndjc-apk-admin-categories-scroll-column"
            style={{
              width: '100%',
              height: '100%',
              minHeight: 0,
              overflowY: 'auto',
              padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              WebkitOverflowScrolling: 'touch'
            }}
          >
          <NdjcPageContent
            className="ndjc-apk-admin-categories-root-card"
          >
            <section
              className="ndjc-apk-admin-categories-card-column"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <NdjcPageTitle
                style={{
                  margin: 0,
                  color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
                }}
              >
                Categories
              </NdjcPageTitle>

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <EditItemBodySmallText>
                Create, reorder, rename, or delete item categories.
              </EditItemBodySmallText>

              <div style={{ height: NDJC_GLOBAL_UI_TOKENS.pageTitle.contentGap, flexShrink: 0 }} />

              <EditItemSectionTitle title="Create category" />

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <EditItemBodySmallText>
                Category names must be unique.
              </EditItemBodySmallText>

              <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

              <NdjcTextField
                value={newCategory}
                onChange={setNewCategory}
                label="Category name"
                placeholder="Enter category name"
                singleLine
              />

              <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

              <NdjcControlPillButton
                disabled={!newCategory.trim() || categorySubmitting}
                active={Boolean(newCategory.trim()) && !categorySubmitting}
                tone="adminAction"
                fullWidth
                onClick={async () => {
                  if (categorySubmitting) return
                  const submitted = newCategory
                  if (await actions.onAddCategory(submitted)) {
                    setNewCategory(current => current === submitted ? '' : current)
                  }
                }}
              >
                {categorySubmittingAction === 'add' ? 'Adding...' : 'Add category'}
              </NdjcControlPillButton>

              <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

              <EditItemSectionTitle title="Manage categories" />

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <EditItemBodySmallText>
                Tap to select a category. Hold and drag to reorder.
              </EditItemBodySmallText>

              <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

              <NdjcTwoColumnGrid className="ndjc-apk-admin-categories-action-row">
                <NdjcSecondaryButton
                  disabled={!selectedCategoryName || categorySubmitting || reorder.busy}
                  fullWidth
                  onClick={() => {
                    if (categorySubmitting || reorder.busy) return
                    const name = selectedCategoryName
                    if (!name) return
                    clearDialogFeedback()
                    setRenameFrom(name)
                    setRenameTo(name)
                    setShowRenameDialog(true)
                  }}
                >
                  {categorySubmittingAction === 'rename' ? 'Renaming...' : 'Rename'}
                </NdjcSecondaryButton>

                <NdjcSecondaryButton
                  disabled={!selectedCategoryName || categorySubmitting || reorder.busy}
                  fullWidth
                  onClick={() => {
                    if (categorySubmitting || reorder.busy) return
                    const name = selectedCategoryName
                    if (!name) return
                    clearDialogFeedback()
                    actions.onRequestDeleteCategory(name)
                  }}
                >
                  {categorySubmittingAction === 'delete' ? 'Deleting...' : 'Delete'}
                </NdjcSecondaryButton>
              </NdjcTwoColumnGrid>

              <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

              <div
                ref={reorder.containerRef}
                role="group"
                aria-label="Categories. Hold to reorder, or use Alt and the arrow keys."
                className="ndjc-apk-admin-categories-flow-row"
                style={{
                  position: 'relative',
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: APK_EDIT_ITEM_UI.chipGap
                }}
              >
                {state.initialListLoading && <NdjcListLoadingStatus text="Loading categories…" />}
                {reorder.items.map(category => (
                  <NdjcReorderCategoryChip
                    key={category}
                    name={category}
                    selected={selectedCategoryName === category}
                    dragging={reorder.activeKey === category}
                    offsetY={reorder.activeKey === category ? reorder.offsetY : 0}
                    disabled={categorySubmitting || reorder.busy}
                    onSelect={() => setSelectedCategoryName(category)}
                  />
                ))}
              </div>
            </section>
          </NdjcPageContent>
          </section>
        </NdjcAdminPullRefreshContainer>

        <NdjcSnackbarHost message={state.snackbarMessage || state.statusMessage} />
      </section>

      {showRenameDialog && renameFrom ? (
        <NdjcBaseDialog
          title="Rename category"
          confirmText="Rename"
          dismissText="Cancel"
          confirmEnabled={renameTo.trim().length > 0 && renameTo.trim() !== renameFrom && !categorySubmitting}
          confirmLoading={categorySubmittingAction === 'rename'}
          onConfirmClick={async () => {
            if (categorySubmitting) return
            const nextName = renameTo.trim()
            setDialogFeedbackRequested(true)
            if (await actions.onRenameCategory(renameFrom, nextName)) {
              setSelectedCategoryName(nextName)
              closeRenameDialog()
            }
          }}
          onDismissClick={() => {
            if (categorySubmitting) return
            closeRenameDialog()
          }}
          onDismissRequest={() => {
            if (categorySubmitting) return
            closeRenameDialog()
          }}
          textContent={
            <>
              <NdjcTextField
                value={renameTo}
                onChange={value => {
                  setRenameTo(value)
                  clearDialogFeedback()
                }}
                label="Category name"
                placeholder="Enter category name"
                singleLine
              />
              {dialogFeedback ? <p role="alert" style={{ margin: 0 }}>{dialogFeedback}</p> : null}
            </>
          }
        />
      ) : null}

      {state.pendingDeleteCategory ? (
        <NdjcBaseDialog
          title="Delete category?"
          message={`This will delete "${state.pendingDeleteCategory}".${dialogFeedback ? ' ' + dialogFeedback : ''}`}
          confirmText="Delete"
          dismissText="Cancel"
          destructiveConfirm
          confirmEnabled={!categorySubmitting}
          confirmLoading={categorySubmittingAction === 'delete'}
          onConfirmClick={() => {
            if (categorySubmitting) return
            setDialogFeedbackRequested(true)
            actions.onConfirmPendingDeleteCategory()
          }}
          onDismissClick={() => {
            if (categorySubmitting) return
            clearDialogFeedback()
            actions.onDismissCategoryDeleteDialogs()
          }}
          onDismissRequest={() => {
            if (categorySubmitting) return
            clearDialogFeedback()
            actions.onDismissCategoryDeleteDialogs()
          }}
        />
      ) : null}

      {state.cannotDeleteCategory ? (
        <NdjcBaseDialog
          title="Cannot delete"
          message={`Category "${state.cannotDeleteCategory}" still has items. Remove/move those items first.`}
          confirmText="OK"
          onConfirmClick={actions.onDismissCategoryDeleteDialogs}
          onDismissRequest={actions.onDismissCategoryDeleteDialogs}
        />
      ) : null}
    </NdjcUnifiedBackground>
  )
}
