'use client'

import React from 'react'
import type {
  ShowcaseAnnouncementsActions,
  ShowcaseAnnouncementsUiState
} from '@/contracts/showcase-ui'
import {
  NdjcListLoadingStatus,
  ShowcaseBottomBar,
  NdjcUnifiedBackground,
  NdjcInlineEmptyState,
  NdjcControlPillButton,
  NdjcPaginationFooter,
  ndjcHandleLoadMoreScroll,
  NdjcFullscreenImageViewerScreen
} from '../showcaseCommonComponents'
import {
  NdjcConversationPageScaffold,
  NdjcConversationTimePill
} from '../showcaseChatScreens'
import { AnnouncementFeedCard } from '../common/showcaseAnnouncement'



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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {state.announcementNotificationsEnabled !== true ? (
            <NdjcControlPillButton active tone="adminAction" disabled={state.announcementNotificationsBusy}
              onClick={() => actions.onSetAnnouncementNotifications(true)}>
              Enable activity notifications
            </NdjcControlPillButton>
          ) : null}
          {state.announcementNotificationsEnabled !== false ? (
            <NdjcControlPillButton tone="adminAction" disabled={state.announcementNotificationsBusy}
              onClick={() => actions.onSetAnnouncementNotifications(false)}>
              Turn off activity notifications
            </NdjcControlPillButton>
          ) : null}
        </div>
        {state.announcementLoadError ? (
          <>
            <NdjcInlineEmptyState title="Unable to load announcements" message={state.announcementLoadError} verticalPadding={0} />
            <NdjcControlPillButton tone="adminAction" onClick={actions.onRefresh}>Try again</NdjcControlPillButton>
          </>
        ) : null}
        {state.unavailableAnnouncementId ? (
          <NdjcInlineEmptyState
            title="Announcement unavailable"
            message="This update may have been removed."
            verticalPadding={0}
          />
        ) : null}
        {state.initialListLoading && <NdjcListLoadingStatus text="Loading announcements…" />}
        {state.items.length === 0 && !state.initialListLoading && !state.isLoading && !state.focusedAnnouncementId && !state.unavailableAnnouncementId && !state.announcementLoadError ? (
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
                  coverUrl={item.feedCoverUrl !== undefined ? item.feedCoverUrl : item.coverUrl}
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