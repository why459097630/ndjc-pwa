'use client'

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
  NdjcPillButton,
  NdjcPillBadge,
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
  const selectedIndex = selectedCategoryName ? state.adminCategories.indexOf(selectedCategoryName) : -1

  React.useEffect(() => {
    if (!categorySubmitting && selectedCategoryName && selectedIndex < 0) setSelectedCategoryName(null)
  }, [categorySubmitting, selectedCategoryName, selectedIndex])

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
          <section
            className="ndjc-apk-admin-categories-root-card"
            style={{
              width: '100%',
              maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
              alignSelf: 'center',
              boxSizing: 'border-box',
              background: 'transparent',
              boxShadow: 'none',
              borderRadius: 0,
              padding: 0
            }}
          >
            <section
              className="ndjc-apk-admin-categories-card-column"
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <h1
                style={{
                  margin: 0,
                  color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
                  fontSize: APK_EDIT_ITEM_UI.titleFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.titleLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.titleFontWeight,
                  letterSpacing: APK_EDIT_ITEM_UI.titleLetterSpacing,
                  textRendering: 'geometricPrecision'
                }}
              >
                Categories
              </h1>

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <p
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                }}
              >
                Create, reorder, rename, or delete item categories.
              </p>

              <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

              <h2
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.sectionLabelColor,
                  fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.sectionTitleLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.sectionTitleFontWeight
                }}
              >
                Create category
              </h2>

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <p
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                }}
              >
                Category names must be unique.
              </p>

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

              <h2
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.sectionLabelColor,
                  fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.sectionTitleLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.sectionTitleFontWeight
                }}
              >
                Manage categories
              </h2>

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <p
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                }}
              >
                Select a category to rename, delete, or move it.
              </p>

              <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

              <section
                className="ndjc-apk-admin-categories-selected-row"
                style={{
                  width: '100%',
                  minHeight: 28,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  gap: 8
                }}
              >
                <span
                  style={{
                    flexShrink: 0,
                    color: APK_EDIT_ITEM_UI.body55,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  Selected category
                </span>

                <NdjcPillBadge selected={Boolean(selectedCategoryName)}>
                  {selectedCategoryName || 'None'}
                </NdjcPillBadge>
              </section>

              <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

              <section
                className="ndjc-apk-admin-categories-action-row"
                style={{
                  width: '100%',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: APK_EDIT_ITEM_UI.fieldGap
                }}
              >
                <NdjcControlPillButton
                  disabled={!selectedCategoryName || categorySubmitting}
                  active={Boolean(selectedCategoryName) && !categorySubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (categorySubmitting) return
                    const name = selectedCategoryName
                    if (!name) return
                    clearDialogFeedback()
                    setRenameFrom(name)
                    setRenameTo(name)
                    setShowRenameDialog(true)
                  }}
                >
                  {categorySubmittingAction === 'rename' ? 'Renaming...' : 'Rename'}
                </NdjcControlPillButton>

                <NdjcControlPillButton
                  disabled={!selectedCategoryName || categorySubmitting}
                  active={Boolean(selectedCategoryName) && !categorySubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (categorySubmitting) return
                    const name = selectedCategoryName
                    if (!name) return
                    clearDialogFeedback()
                    actions.onRequestDeleteCategory(name)
                  }}
                >
                  {categorySubmittingAction === 'delete' ? 'Deleting...' : 'Delete'}
                </NdjcControlPillButton>
              </section>

              <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

              <section style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: APK_EDIT_ITEM_UI.fieldGap }}>
                <NdjcControlPillButton
                  disabled={selectedIndex <= 0 || categorySubmitting}
                  active={selectedIndex > 0 && !categorySubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (selectedCategoryName && selectedIndex > 0 && !categorySubmitting) actions.onMoveCategory(selectedCategoryName, -1)
                  }}
                >
                  Move up
                </NdjcControlPillButton>
                <NdjcControlPillButton
                  disabled={selectedIndex < 0 || selectedIndex >= state.adminCategories.length - 1 || categorySubmitting}
                  active={selectedIndex >= 0 && selectedIndex < state.adminCategories.length - 1 && !categorySubmitting}
                  tone="adminAction"
                  fullWidth
                  onClick={() => {
                    if (selectedCategoryName && selectedIndex < state.adminCategories.length - 1 && !categorySubmitting) actions.onMoveCategory(selectedCategoryName, 1)
                  }}
                >
                  Move down
                </NdjcControlPillButton>
              </section>

              <div style={{ height: APK_EDIT_ITEM_UI.sectionTop, flexShrink: 0 }} />

              <h2
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.sectionLabelColor,
                  fontSize: APK_EDIT_ITEM_UI.sectionTitleFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.sectionTitleLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.sectionTitleFontWeight
                }}
              >
                All categories
              </h2>

              <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

              <p
                style={{
                  margin: 0,
                  color: APK_EDIT_ITEM_UI.body55,
                  fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                  lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                  fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                }}
              >
                Tap a category to select it for management.
              </p>

              <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

              <section
                className="ndjc-apk-admin-categories-flow-row"
                style={{
                  width: '100%',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: APK_EDIT_ITEM_UI.chipGap
                }}
              >
                {state.initialListLoading && <NdjcListLoadingStatus text="Loading categories…" />}
                {state.adminCategories.map(category => (
                  <NdjcPillButton
                    key={category}
                    selected={selectedCategoryName === category}
                    disabled={categorySubmitting}
                    onClick={() => {
                      if (categorySubmitting) return
                      setSelectedCategoryName(category)
                    }}
                  >
                    {category}
                  </NdjcPillButton>
                ))}
              </section>
            </section>
          </section>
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