'use client'

import React from 'react'
import type {
  ShowcaseAnnouncementCard,
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState
} from '@/contracts/showcase-ui'
import { selectAnnouncementCoverUrl } from '@/features/feature-showcase-web/showcaseImageVariants'
import {
  apkSheetHeaderRootStyle,
  apkSheetHeaderRowStyle,
  apkSheetHeaderCopyStyle,
  apkSheetHeaderTitleStyle,
  apkSheetHeaderSubtitleStyle,
  apkSheetDividerStyle,
  apkSheetCloseButtonStyle,
  APK_ANNOUNCEMENT_UI,
  apkAnnouncementTimePillStyle,
  ShowcaseBottomBar,
  NdjcUnifiedBackground,
  NdjcInlineEmptyState,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  NdjcFullscreenImageViewerScreen
} from './showcaseCommonComponents'
import {
  NdjcConversationPageScaffold,
  NdjcConversationTimePill
} from './showcaseChatScreens'
import { AnnouncementFeedCard } from './common/showcaseAnnouncement'

function AnnouncementTimePill({ timeText }: { timeText: string }) {
  return (
    <div
      className="ndjc-announcement-time-pill-wrap"
      style={{
        width: '100%',
        display: 'grid',
        placeItems: 'center',
        padding: `${APK_ANNOUNCEMENT_UI.timePillWrapPaddingY}px 0`
      }}
    >
      <span className="ndjc-announcement-time-pill" style={apkAnnouncementTimePillStyle}>
        {timeText || 'Just now'}
      </span>
    </div>
  )
}

function ShowcaseAnnouncementsPreview({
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
    <section className="ndjc-sheet-backdrop">
      <section className="ndjc-announcement-preview-sheet">
        <header className="ndjc-sheet-header" style={apkSheetHeaderRootStyle}>
          <div className="ndjc-sheet-header-row" style={apkSheetHeaderRowStyle}>
            <div className="ndjc-sheet-header-copy" style={apkSheetHeaderCopyStyle}>
              <h2 id="ndjc-announcement-preview-sheet-title" style={apkSheetHeaderTitleStyle}>
                Announcement preview
              </h2>

              <p style={apkSheetHeaderSubtitleStyle}>
                {item.timeText}
              </p>
            </div>

            <button
              type="button"
              className="ndjc-sheet-close-button"
              style={apkSheetCloseButtonStyle}
              onClick={onClose}
              aria-label="Close sheet"
            >
              ×
            </button>
          </div>

          <div className="ndjc-sheet-header-divider" style={apkSheetDividerStyle} aria-hidden="true" />
        </header>

        <AnnouncementFeedCard
          card={item}
          coverUrl={selectAnnouncementCoverUrl(item, 'announcementFeed')}
          forceExpand
          onOpenAnnouncement={() => {}}
          onExpandAnnouncement={() => {}}
          onOpenImagePreview={url => onOpenImage?.(url)}
        />
      </section>
    </section>
  )
}

export function ShowcaseAnnouncementsScreen({
  state,
  actions
}: {
  state: ShowcaseAnnouncementsUiState
  actions: ShowcaseAnnouncementsActions
}) {
  const [previewImage, setPreviewImage] = React.useState<{
    images: string[]
    startIndex: number
  } | null>(null)
  const itemRefs = React.useRef<Record<string, HTMLElement | null>>({})
  const handleSavePreviewImage = React.useCallback(() => {}, [])

  React.useLayoutEffect(() => {
    const targetId = state.focusedAnnouncementId
    if (!targetId) return

    const exists = state.items.some(item => item.id === targetId)
    if (!exists) return

    itemRefs.current[targetId]?.scrollIntoView({
      block: 'start',
      behavior: 'auto'
    })

    actions.onOpenAnnouncement(targetId)
    actions.onConsumeFocusedAnnouncement()
  }, [
    state.focusedAnnouncementId,
    state.items,
    actions.onOpenAnnouncement,
    actions.onConsumeFocusedAnnouncement
  ])

  return (
    <NdjcUnifiedBackground
      topNav={{
        onBack: actions.onBack,
        onHome: actions.onBackToHome
      }}
      bottomBar={
<ShowcaseBottomBar
  actions={actions}
  activeTab="Announcements"
  showAppointments={state.bottomBar.showAppointments}
  showChatDot={state.bottomBar.showChatDot}
  showBookingsDot={state.bottomBar.showBookingsDot}
  showAnnouncementsDot={state.bottomBar.showAnnouncementsDot}
/>
      }
    >
      <NdjcConversationPageScaffold
        wrapWithUnifiedBackground={false}
        showTopBar
        title={state.title || 'Announcements'}
        subtitle={undefined}
        actions={actions}
        className="ndjc-apk-announcements-screen"
        contentPaddingTop={12}
        contentPaddingBottom={16}
        contentTrailingSpacerHeight={40}
        verticalItemSpacing={10}
        fillContentWhenEmpty={state.items.length === 0 && !state.isLoading}
        onContentScroll={(event: React.UIEvent<HTMLElement>) => ndjcHandleLoadMoreScroll(
          event,
          state.pagination,
          actions.onLoadMore
        )}
      >
        {state.items.length === 0 && !state.isLoading ? (
          <NdjcInlineEmptyState
            title="No updates yet"
            message="New announcements will appear here when the business posts them."
            verticalPadding={0}
            fillParentMaxSize
          />
        ) : (
          <>
            {state.items.map(item => (
              <section
                key={item.id}
                ref={node => {
                  itemRefs.current[item.id] = node
                }}
                className="ndjc-apk-announcement-feed-block"
                style={{
                  width: '100%',
                  display: 'grid',
                  gap: 8,
                  boxSizing: 'border-box'
                }}
              >
                <NdjcConversationTimePill text={item.timeText} />

                <AnnouncementFeedCard
                  card={item}
                  coverUrl={selectAnnouncementCoverUrl(item, 'announcementFeed')}
                  forceExpand={state.focusedAnnouncementId === item.id}
                  onOpenAnnouncement={() => actions.onOpenAnnouncement(item.id)}
                  onExpandAnnouncement={() => actions.onTrackAnnouncementView(item.id)}
                  onOpenImagePreview={url => {
                    actions.onOpenAnnouncementImage(item.id)
                    setPreviewImage({
                      images: [url],
                      startIndex: 0
                    })
                  }}
                />
              </section>
            ))}

            <NdjcPaginationFooter
              pagination={state.pagination}
              idleText="Load more"
              loadingText="Loading more..."
              endText="No more updates"
              onLoadMore={actions.onLoadMore}
            />
          </>
        )}

        {previewImage ? (
          <NdjcFullscreenImageViewerScreen
            images={previewImage.images}
            startIndex={previewImage.startIndex}
            onDismiss={() => setPreviewImage(null)}
            onSave={handleSavePreviewImage}
          />
        ) : null}
      </NdjcConversationPageScaffold>
    </NdjcUnifiedBackground>
  )
}