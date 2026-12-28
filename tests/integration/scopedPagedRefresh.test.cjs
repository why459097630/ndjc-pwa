const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

test('background reads preserve the loaded window, reconcile changed heads and periodically refresh tails', async () => {
  let now = 1_000_000
  const exports = {}
  const source = ts.transpileModule(readFileSync('src/features/feature-showcase-web/view-model/showcasePagedRead.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  vm.runInNewContext(source, { exports, Date: { now: () => now } })
  const owner = {}
  let rows = ['a', 'b', 'c', 'd', 'e', 'f']
  let offsets = []
  const read = async offset => { offsets.push(offset); return rows.slice(offset, offset + 2) }
  const run = (previous, background) => exports.refreshScopedPagedRead(read, 2, previous, x => x, () => true, owner, 'scope', background)
  let snapshot = await run({ rows, nextOffset: 6, hasMore: true }, false)
  assert.deepEqual(offsets, [0, 2, 4])
  offsets = []
  snapshot = await run(snapshot, true)
  assert.deepEqual(offsets, [0])
  assert.equal(snapshot.rows.length, 6)
  rows = ['z', ...rows]
  offsets = []
  snapshot = await run(snapshot, true)
  assert.deepEqual(offsets, [0, 2, 4])
  assert.equal(snapshot.rows[0], 'z')
  now += 300_001
  offsets = []
  await run(snapshot, true)
  assert.deepEqual(offsets, [0, 2, 4])
})

test('superseded background reads cannot publish', async () => {
  const exports = {}
  const source = ts.transpileModule(readFileSync('src/features/feature-showcase-web/view-model/showcasePagedRead.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }).outputText
  vm.runInNewContext(source, { exports, Date })
  const result = await exports.refreshScopedPagedRead(async () => ['a'], 1, undefined, x => x, () => false, {}, 'scope', true)
  assert.equal(result, null)
})
