'use client'

import { NdjcPaginationFooter } from '../showcaseCommonComponents'

export function ChatQueryError({ message, onRetry }: {
  message: string
  onRetry: () => Promise<void> | void
}) {
  return (
    <section role="alert" style={{ width: '100%', textAlign: 'center' }}>
      <p>{message}</p>
      <NdjcPaginationFooter
        pagination={{ hasMore: true, isLoadingMore: false }}
        idleText="Retry"
        endText=""
        onLoadMore={onRetry}
      />
    </section>
  )
}
