'use client'
import { EditItemErrorText } from '../common/showcaseEditItem'
import { NdjcPageTitle } from '../common/showcaseTypography'
import { EditItemBodySmallText, EditItemBodyText } from '../common/showcaseEditItem'

import React from 'react'
import { SHOWCASE_MIN_PASSWORD_LENGTH, validateShowcasePasswordChange } from '@/contracts/showcasePasswordRules'
import type {
  ShowcaseChangePasswordActions,
  ShowcaseChangePasswordUiState
} from '@/contracts/showcase-ui'
import {
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  NdjcTextField,
  NdjcPasswordVisibilityToggle,
  NdjcUnifiedBackground,
  NdjcControlPillButton
} from '../showcaseCommonComponents'

export function ShowcaseChangePassword({
  state,
  actions
}: {
  state: ShowcaseChangePasswordUiState
  actions: ShowcaseChangePasswordActions
}) {
  const [currentPasswordVisible, setCurrentPasswordVisible] = React.useState(false)
  const [nextPasswordVisible, setNextPasswordVisible] = React.useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = React.useState(false)

  const canSubmitPasswordChange = !validateShowcasePasswordChange(state.current, state.next, state.confirm) && !state.isSaving
  const fieldError = state.next && !state.next.trim()
    ? 'Password cannot contain only spaces.'
    : state.next && state.next.length < SHOWCASE_MIN_PASSWORD_LENGTH
      ? 'New password must be at least 8 characters.'
      : state.confirm && state.next !== state.confirm
      ? 'Passwords do not match.'
      : state.current && state.next && state.current === state.next
        ? 'New password must differ from the current password.'
        : null
  const error = state.error || fieldError

  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-change-password-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <section
        className="ndjc-apk-change-password-content"
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          minHeight: 0,
          padding: `${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingTop}px ${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingX}px calc(${NDJC_GLOBAL_UI_TOKENS.layout.contentPaddingBottom}px + env(safe-area-inset-bottom))`,
          boxSizing: 'border-box',
          overflowY: 'auto',
          overflowX: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        <section
          className="ndjc-apk-login-card"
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
            className="ndjc-apk-change-password-column"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'stretch'
            }}
          >
            <NdjcPageTitle
              style={{
                margin: 0,
                color: NDJC_GLOBAL_UI_TOKENS.colors.textPrimary,
              }}
            >
              Change password
            </NdjcPageTitle>

            <div style={{ height: APK_EDIT_ITEM_UI.titleToHint, flexShrink: 0 }} />

            <EditItemBodyText>
              Update your credentials for this account.
            </EditItemBodyText>

            <div style={{ height: APK_EDIT_ITEM_UI.hintToContent, flexShrink: 0 }} />

            <NdjcTextField
              value={state.current}
              disabled={state.isSaving}
              onChange={actions.onCurrentChange}
              label="Current password"
              placeholder="Enter current password"
              type={currentPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="current-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={currentPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setCurrentPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <NdjcTextField
              value={state.next}
              disabled={state.isSaving}
              onChange={actions.onNextChange}
              label="New password"
              placeholder="Enter new password"
              type={nextPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="new-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={nextPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setNextPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: 6, flexShrink: 0 }} />

            <EditItemBodySmallText>
              Use at least 8 characters. Avoid common passwords.
            </EditItemBodySmallText>

            <div style={{ height: APK_EDIT_ITEM_UI.fieldGap, flexShrink: 0 }} />

            <NdjcTextField
              value={state.confirm}
              disabled={state.isSaving}
              onChange={actions.onConfirmChange}
              label="Confirm new password"
              placeholder="Confirm new password"
              type={confirmPasswordVisible ? 'text' : 'password'}
              singleLine
              autoComplete="new-password"
              trailingIcon={
                <NdjcPasswordVisibilityToggle
                  visible={confirmPasswordVisible}
                  disabled={state.isSaving}
                  onToggle={() => setConfirmPasswordVisible(current => !current)}
                />
              }
            />

            <div style={{ height: 4, flexShrink: 0 }} />

            <EditItemBodySmallText>
              Must match the new password.
            </EditItemBodySmallText>

            {error ? (
              <>
                <div style={{ height: 10, flexShrink: 0 }} />

                <EditItemErrorText className="ndjc-error-text">
                  {error}
                </EditItemErrorText>
              </>
            ) : null}

            {state.success ? (
              <>
                <div style={{ height: 10, flexShrink: 0 }} />

                <p
                  style={{
                    margin: 0,
                    color: APK_EDIT_ITEM_UI.body70,
                    fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight
                  }}
                >
                  {state.success}
                </p>
              </>
            ) : null}

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonTopGap, flexShrink: 0 }} />

            <NdjcControlPillButton
              active
              tone="adminAction"
              fullWidth
              disabled={!canSubmitPasswordChange || state.isSaving}
              onClick={actions.onSubmit}
            >
              {state.isSaving ? 'Updating...' : 'Update password'}
            </NdjcControlPillButton>

            <div style={{ height: APK_EDIT_ITEM_UI.submitButtonBottomGap, flexShrink: 0 }} />

          </section>
        </section>
      </section>
    </NdjcUnifiedBackground>
  )
}
