'use client'

import React from 'react'
import type {
  ShowcaseEditDishActions,
  ShowcaseEditDishUiState
} from '@/contracts/showcase-ui'
import {
  NDJC_GLOBAL_UI_TOKENS,
  APK_EDIT_ITEM_UI,
  NdjcTextField,
  NdjcUnifiedBackground,
  NdjcPillButton,
  NdjcControlPillButton,
  NdjcToggleRow, NdjcSelectField,
  NdjcSnackbarHost,
  NdjcBaseDialog,
  NdjcEditableImageGrid,
  EditItemSpacer,
  EditItemHeaderText,
  EditItemSectionTitle,
  EditItemBodySmallText,
  EditItemErrorText,
  EditItemFieldBlock,
  EditItemSectionCard
} from '../showcaseCommonComponents'

export function ShowcaseEditDish({
  state,
  actions
}: {
  state: ShowcaseEditDishUiState
  actions: ShowcaseEditDishActions
}) {
  const [isDraggingImages, setIsDraggingImages] = React.useState(false)
  const editImageInputRef = React.useRef<HTMLInputElement | null>(null)
  const editScrollRef = React.useRef<HTMLElement | null>(null)
  const nameFieldRef = React.useRef<HTMLElement | null>(null)
  const priceFieldRef = React.useRef<HTMLElement | null>(null)
  const discountFieldRef = React.useRef<HTMLElement | null>(null)
  const descriptionFieldRef = React.useRef<HTMLElement | null>(null)
  const categoryFieldRef = React.useRef<HTMLElement | null>(null)
  const imagesFieldRef = React.useRef<HTMLElement | null>(null)
  const lastValidationScrollSignatureRef = React.useRef('')

  function openEditImagePicker(): void {
    editImageInputRef.current?.click()
  }

  function handleEditImageFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.target.files || [])

    files.forEach(file => {
      actions.onImagePicked(file)
    })

    event.target.value = ''
  }

  const descriptionMax = 200
  const descriptionText = state.description
  const descriptionLength = Math.min(descriptionText.length, descriptionMax)



  function scrollEditFieldIntoView(target: HTMLElement | null): void {
    const scrollRoot = editScrollRef.current

    if (!target || !scrollRoot) return

    const fieldShell = target.closest('.ndjc-apk-edit-modern-field')
    const scrollTarget = fieldShell instanceof HTMLElement ? fieldShell : target

    const rootRect = scrollRoot.getBoundingClientRect()
    const targetRect = scrollTarget.getBoundingClientRect()
    const safeTop = NDJC_GLOBAL_UI_TOKENS.layout.keyboardFocusTopGap
    const safeBottom = Math.max(rootRect.height * 0.58, safeTop + 180)

    const targetTopInRoot = targetRect.top - rootRect.top
    const targetBottomInRoot = targetRect.bottom - rootRect.top

    if (targetTopInRoot >= safeTop && targetBottomInRoot <= safeBottom) return

    const nextTop = scrollRoot.scrollTop + targetTopInRoot - safeTop

    scrollRoot.scrollTo({
      top: Math.max(0, nextTop),
      behavior: 'smooth'
    })
  }

  function handleEditScrollFocusCapture(event: React.FocusEvent<HTMLElement>): void {
    const target = event.target

    if (!(target instanceof HTMLElement)) return

    const tagName = target.tagName.toLowerCase()
    const isEditableTarget =
      tagName === 'input' ||
      tagName === 'textarea' ||
      target.getAttribute('contenteditable') === 'true'

    if (!isEditableTarget) return

    window.setTimeout(() => {
      scrollEditFieldIntoView(target)
    }, 120)
  }

  React.useEffect(() => {
    if (state.isBlocking || state.isSaving) return

    const validationSignature = [
      state.nameRequiredError ? 'name' : '',
      state.priceRequiredError ? 'price-required' : '',
      state.priceErrorText ? 'price-invalid' : '',
      state.discountValidationError ? 'discount-invalid' : '',
      state.descriptionRequiredError ? 'description' : '',
      state.categoryRequiredError ? 'category' : '',
      state.imagesRequiredError ? 'images' : ''
    ]
      .filter(Boolean)
      .join('|')

    if (!validationSignature) {
      lastValidationScrollSignatureRef.current = ''
      return
    }

    if (lastValidationScrollSignatureRef.current === validationSignature) return

    lastValidationScrollSignatureRef.current = validationSignature

    const targetRef =
      state.nameRequiredError ? nameFieldRef :
      state.priceRequiredError || state.priceErrorText ? priceFieldRef :
      state.discountValidationError ? discountFieldRef :
      state.descriptionRequiredError ? descriptionFieldRef :
      state.categoryRequiredError ? categoryFieldRef :
      state.imagesRequiredError ? imagesFieldRef :
      null

    window.requestAnimationFrame(() => {
      scrollEditFieldIntoView(targetRef?.current || null)
    })
  }, [
    state.nameRequiredError,
    state.priceRequiredError,
    state.priceErrorText,
    state.discountValidationError,
    state.descriptionRequiredError,
    state.categoryRequiredError,
    state.imagesRequiredError,
    state.isBlocking,
    state.isSaving
  ])

  return (
    <NdjcUnifiedBackground
      className="ndjc-apk-edit-screen"
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
    >
      <input
        ref={editImageInputRef}
        type="file"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={handleEditImageFileChange}
      />

      <section
        ref={editScrollRef}
        className="ndjc-apk-edit-scroll-column"
        style={{
          width: '100%',
          height: '100%',
          minHeight: 0,
          overflowY: state.isBlocking || isDraggingImages ? 'hidden' : 'auto',
          padding: `${APK_EDIT_ITEM_UI.topContentPadding}px ${APK_EDIT_ITEM_UI.screenPadding}px calc(${APK_EDIT_ITEM_UI.bottomContentPadding}px + env(safe-area-inset-bottom))`,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          touchAction: isDraggingImages ? 'none' : 'pan-y',
          scrollPaddingTop: NDJC_GLOBAL_UI_TOKENS.layout.keyboardFocusTopGap,
          scrollPaddingBottom: APK_EDIT_ITEM_UI.bottomContentPadding,
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain'
        }}
        onFocusCapture={handleEditScrollFocusCapture}
      >
        <section
          className="ndjc-apk-edit-root-card"
          style={{
            width: '100%',
            maxWidth: NDJC_GLOBAL_UI_TOKENS.layout.contentMaxWidth,
            alignSelf: 'center',
            boxSizing: 'border-box',
            borderRadius: 0,
            padding: 0,
            background: 'transparent',
            boxShadow: 'none',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <section
            className="ndjc-apk-edit-card-column"
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <EditItemHeaderText
              title={state.isNew ? 'Create item' : 'Edit item'}
              subtitle={state.isNew
                ? 'Set details, category, and visibility.'
                : 'Update details, category, and visibility.'}
            />

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionBottom} />

            <EditItemSectionCard className="ndjc-apk-edit-details-card">
              <EditItemSectionTitle
                title="Details"
                subtitle="Fields marked * are required. Sale price is optional."
              />

              <section
                className="ndjc-apk-edit-fields-column"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.fieldGap
                }}
              >
                <EditItemFieldBlock ref={nameFieldRef}>
                  <NdjcTextField
                    value={state.name}
                    onChange={actions.onNameChange}
                    label="Name *"
                    placeholder="Item name"
                    singleLine
                    isError={state.nameRequiredError}
                  />

                  {state.nameRequiredError ? (
                    <EditItemErrorText>
                      Name is required.
                    </EditItemErrorText>
                  ) : null}
                </EditItemFieldBlock>

                <EditItemFieldBlock ref={priceFieldRef}>
                  <NdjcTextField
                    value={state.originalPrice}
                    onChange={actions.onPriceChange}
                    label="Price *"
                    placeholder="0"
                    type="text"
                    inputMode="decimal"
                    singleLine
                    isError={state.priceRequiredError || Boolean(state.priceErrorText)}
                  />

                  {state.priceRequiredError || state.priceErrorText ? (
                    <EditItemErrorText>
                      {state.priceErrorText || 'Price is required.'}
                    </EditItemErrorText>
                  ) : null}
                </EditItemFieldBlock>

                <EditItemFieldBlock ref={discountFieldRef}>
                  <NdjcTextField
                    value={state.discountPrice}
                    onChange={actions.onDiscountPriceChange}
                    label="Sale price"
                    placeholder="Optional"
                    type="text"
                    inputMode="decimal"
                    singleLine
                    isError={Boolean(state.discountErrorText)}
                  />

                  <section
                    className="ndjc-apk-edit-helper-block"
                    style={{
                      width: '100%',
                      display: 'grid',
                      gap: APK_EDIT_ITEM_UI.labelGap
                    }}
                  >
                    <EditItemBodySmallText>
                      Leave empty if no discount. If set, it should be lower than Price.
                    </EditItemBodySmallText>

                    {state.discountErrorText ? (
                      <EditItemErrorText>
                        {state.discountErrorText}
                      </EditItemErrorText>
                    ) : null}
                  </section>
                </EditItemFieldBlock>

                <EditItemFieldBlock>
                  <NdjcTextField
                    value={state.bookingDuration}
                    onChange={actions.onBookingDurationChange}
                    label="Service duration (minutes)"
                    placeholder="Store default"
                    type="text"
                    inputMode="numeric"
                    singleLine
                    isError={state.bookingDurationError}
                  />
                  <EditItemBodySmallText>Leave empty to use the store's default duration.</EditItemBodySmallText>
                  {state.bookingDurationError ? (
                    <EditItemErrorText>Enter a whole number from 1 to 1440.</EditItemErrorText>
                  ) : null}
                </EditItemFieldBlock>

                <EditItemSpacer height={Math.max(0, APK_EDIT_ITEM_UI.midGap - APK_EDIT_ITEM_UI.fieldGap)} />

                <EditItemFieldBlock ref={descriptionFieldRef}>
                  <NdjcTextField
                    value={descriptionText}
                    onChange={value => actions.onDescriptionChange(value.slice(0, descriptionMax))}
                    label="Description *"
                    placeholder="Description"
                    multiline
                    minLines={3}
                    isError={state.descriptionRequiredError}
                  />

                  {state.descriptionRequiredError ? (
                    <EditItemErrorText>
                      Description is required.
                    </EditItemErrorText>
                  ) : null}
                </EditItemFieldBlock>

                <section
                  className="ndjc-apk-edit-description-helper-row"
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: APK_EDIT_ITEM_UI.fieldGap
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0
                    }}
                  >
                    <EditItemBodySmallText>
                      Appears on the item detail page.
                    </EditItemBodySmallText>
                  </span>

                  <span
                    style={{
                      color: NDJC_GLOBAL_UI_TOKENS.colors.textMuted,
                      fontSize: APK_EDIT_ITEM_UI.bodySmallFontSize,
                      lineHeight: APK_EDIT_ITEM_UI.bodySmallLineHeight,
                      fontWeight: APK_EDIT_ITEM_UI.bodySmallFontWeight,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {descriptionLength}/{descriptionMax}
                  </span>
                </section>
              </section>
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionTop} />

            <EditItemSectionCard className="ndjc-apk-edit-organization-card">
              <EditItemSectionTitle
                title="Organization"
                subtitle="Required. You can select an existing category or type to create a new one."
              />

              <EditItemFieldBlock ref={categoryFieldRef}>
                <NdjcTextField
                  value={state.category || ''}
                  onChange={value => actions.onCategorySelected(value || null)}
                  label="Category *"
                  placeholder="Category"
                  singleLine
                  isError={state.categoryRequiredError}
                />

                {state.categoryRequiredError ? (
                  <EditItemErrorText>
                    Category is required.
                  </EditItemErrorText>
                ) : null}
              </EditItemFieldBlock>

              {state.availableCategories.length > 0 ? (
                <section
                  className="ndjc-apk-edit-category-panel"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.spacer8
                  }}
                >
                  <EditItemBodySmallText>
                    Or select an existing category:
                  </EditItemBodySmallText>

                  <section
                    className="ndjc-apk-edit-category-chip-row"
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: APK_EDIT_ITEM_UI.chipGap
                    }}
                  >
                    {state.availableCategories.map(category => (
                      <NdjcPillButton
                        key={category}
                        selected={state.category === category}
                        onClick={() => actions.onCategorySelected(category)}
                      >
                        {category}
                      </NdjcPillButton>
                    ))}
                  </section>
                </section>
              ) : null}
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionTop} />

            <EditItemSectionCard className="ndjc-apk-edit-media-card">
              <EditItemSectionTitle
                title="Media"
                subtitle="Images displayed on the item detail page."
              />

              <section
                ref={imagesFieldRef}
                className="ndjc-apk-edit-images-block"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.labelGap
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    color: state.imagesRequiredError
                      ? APK_EDIT_ITEM_UI.error80
                      : APK_EDIT_ITEM_UI.sectionLabelColor,
                    fontSize: APK_EDIT_ITEM_UI.labelFontSize,
                    lineHeight: APK_EDIT_ITEM_UI.labelLineHeight,
                    fontWeight: APK_EDIT_ITEM_UI.labelFontWeight
                  }}
                >
                  Images *
                </h2>

                <EditItemBodySmallText>
                  Add images displayed on the item detail page. At least 1 image is required. The first image is used as the cover. Up to 9 images. JPG, PNG, or WebP. Up to 12MB per image.
                </EditItemBodySmallText>

                <EditItemSpacer height={APK_EDIT_ITEM_UI.mediaGridTop} />

                <NdjcEditableImageGrid
                  imageUrls={state.imageUrls}
                  displayUrls={state.imageDisplayUrls}
                  maxImages={state.maxImages}
                  onPickImage={openEditImagePicker}
                  onRemoveImage={actions.onRemoveImage}
                  onMoveImage={actions.onMoveImage}
                  onDraggingChange={setIsDraggingImages}
                />

                {state.imageUploadErrorMessage ? (
                  <EditItemErrorText>
                    {state.imageUploadErrorMessage}
                  </EditItemErrorText>
                ) : null}

                {state.imagesRequiredError ? (
                  <EditItemErrorText>
                    At least 1 image is required.
                  </EditItemErrorText>
                ) : null}
              </section>
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionTop} />

            <EditItemSectionCard>
              <EditItemSectionTitle title="Booking deposits" subtitle="Set whether this service requires a deposit." />
                <section style={{ display: 'grid', gap: APK_EDIT_ITEM_UI.smallGap }}>
                  <NdjcToggleRow label="Require booking deposit" checked={state.bookingDepositRequired}
                    enabled={!state.isSaving && (state.canEnableBookingDeposit || state.bookingDepositRequired)}
                    onChange={actions.onToggleBookingDeposit} />
                  <EditItemBodySmallText>{state.canEnableBookingDeposit
                    ? 'Use the booking default or set a custom deposit for this service.'
                    : 'Enable booking and deposits and connect a verified Stripe account first.'}</EditItemBodySmallText>
                  {state.bookingDepositRequired && <>
                    <NdjcSelectField label="Deposit method" value={state.depositMode} disabled={state.isSaving}
                      onChange={value => actions.onDepositModeChange(value as typeof state.depositMode)}>
                      <option value="default">Use booking default · {state.depositDefaultText}</option>
                      <option value="fixed">Custom fixed amount</option>
                      <option value="percent">Custom percentage</option>
                    </NdjcSelectField>
                    {state.depositMode !== 'default' && <NdjcTextField
                      label={state.depositMode === 'percent' ? 'Deposit percentage' : 'Deposit amount · ' + state.depositCurrency.toUpperCase()}
                      value={state.depositInput} inputMode={state.depositMode === 'percent' ? 'numeric' : 'decimal'}
                      disabled={state.isSaving} isError={state.depositInvalid} onChange={actions.onDepositInputChange} />}
                    <EditItemBodySmallText>{state.depositPreviewText
                      ? 'Booking deposit · ' + state.depositPreviewText
                      : 'Enter a valid deposit no greater than the service price.'}</EditItemBodySmallText>
                  </>}
                </section>
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.sectionTop} />

            <EditItemSectionCard className="ndjc-apk-edit-visibility-card">
              <EditItemSectionTitle
                title="Visibility"
                subtitle="Choose how this item appears in the list."
              />

              <section
                className="ndjc-apk-edit-visibility-column"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: APK_EDIT_ITEM_UI.midGap
                }}
              >
                <section
                  className="ndjc-apk-edit-toggle-block"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.smallGap
                  }}
                >
                  <NdjcToggleRow
                    label="Pick"
                    checked={state.isRecommended}
                    onChange={actions.onToggleRecommended}
                  />

                  <EditItemBodySmallText>
                    Marks this item as Pick in the list.
                  </EditItemBodySmallText>
                </section>

                <section
                  className="ndjc-apk-edit-toggle-block"
                  style={{
                    width: '100%',
                    display: 'grid',
                    gap: APK_EDIT_ITEM_UI.smallGap
                  }}
                >
                  <NdjcToggleRow
                    label="Hidden from list"
                    checked={state.isHidden}
                    onChange={actions.onToggleHidden}
                  />

                  <EditItemBodySmallText>
                    Hides this item from customers. It can still be edited.
                  </EditItemBodySmallText>
                </section>
              </section>
            </EditItemSectionCard>

            <EditItemSpacer height={APK_EDIT_ITEM_UI.saveHintTop} />

            <section
              className="ndjc-apk-edit-submit-area"
              style={{
                width: '100%',
                display: 'grid',
                gap: APK_EDIT_ITEM_UI.submitButtonTopGap
              }}
            >
              <EditItemBodySmallText>
                {state.isNew
                  ? 'After creation, the item is visible unless Hidden from list is enabled.'
                  : 'Changes take effect after saving.'}
              </EditItemBodySmallText>

              <NdjcControlPillButton
                active
                tone="adminAction"
                fullWidth
                disabled={state.isBlocking || state.isSaving}
                isLoading={state.isSaving}
                onClick={() => {
                  actions.onSave()
                }}
              >
                {state.isSaving ? 'Saving...' : state.isNew ? 'Create' : 'Save'}
              </NdjcControlPillButton>
            </section>


          </section>
        </section>
      </section>

      <NdjcSnackbarHost message={state.statusMessage} />

      {state.showErrorDialog && state.errorMessage ? (
        <NdjcBaseDialog
          title="Cannot save item"
          message={state.errorMessage}
          confirmText="OK"
          onConfirmClick={actions.onDismissError}
          onDismissRequest={actions.onDismissError}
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
    </NdjcUnifiedBackground>
  )
}
