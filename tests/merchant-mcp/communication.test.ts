import test from 'node:test'
import assert from 'node:assert/strict'
import { communicationOperations as ops } from '../../src/server/merchant-mcp/communication-operations'
test('chat accepts the existing cloud conversation ID and rejects query injection', () => {
  assert.equal(ops.chat_send.schema.safeParse({ conversationId: 'cloud:store_000001:guest-123', body: 'Hello' }).success, true)
  assert.equal(ops.chat_send.schema.safeParse({ conversationId: 'x&store_id=neq.x', body: 'Hello' }).success, false)
  assert.equal(ops.chat_send.schema.safeParse({ conversationId: 'x', body: '' }).success, false)
})
test('announcement and profile operations require valid revisions and changes', () => {
  assert.equal(ops.announcement_delete_drafts.schema.safeParse({ items: [] }).success, false)
  assert.equal(ops.store_profile_save.schema.safeParse({ expectedUpdatedAt: null, changes: {} }).success, false)
  assert.equal(ops.store_profile_save.schema.safeParse({ expectedUpdatedAt: null, changes: { title: 'Shop' } }).success, true)
})
