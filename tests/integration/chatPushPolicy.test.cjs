const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const source = fs.readFileSync('supabase/functions/_shared/chatPushPolicy.ts', 'utf8')
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS })
const mod = new Module('chatPushPolicy')
mod._compile(compiled, 'chatPushPolicy.js')
const { authorizedChatPushPreview } = mod.exports
const message = { id: 'm1', client_id: 'c1', role: 'client', plain_text: 'Hello', has_images: false }

test('chat push preview is derived from the stored message', () => {
  assert.equal(authorizedChatPushPreview(message, 'c1', 'public'), 'Hello')
  assert.equal(authorizedChatPushPreview({ ...message, plain_text: '', has_images: true }, 'c1', 'public'), 'Photo')
  assert.equal(authorizedChatPushPreview({ ...message, plain_text: 'x'.repeat(200) }, 'c1', 'public').length, 160)
})
test('chat push rejects mismatched conversation and sender role @CHAT-06', () => {
  assert.throws(() => authorizedChatPushPreview(message, 'c2', 'public'))
  assert.throws(() => authorizedChatPushPreview(message, 'c1', 'merchant'))
  assert.throws(() => authorizedChatPushPreview(message, null, 'public'))
})
