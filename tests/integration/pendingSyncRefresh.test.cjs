const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function loadRetry() {
  const path = 'src/features/feature-showcase-web/view-model/useShowcaseBootstrapModule.ts'
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
  const fn = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'runShowcaseRetryPendingSync')
  assert.ok(fn)
  const code = ts.transpileModule(fn.getText(source), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const exports = {}
  vm.runInNewContext(code, {
    exports, nowMillis: () => 100, selectRetryablePendingSyncOperations: ops => ops,
    isBrowser: () => false, setStoreMerchantSessionFromAuthSession: () => {},
    bindMerchantSessionToRepository: () => {}, ShowcaseRetryOps: { RetryPendingSync: 'RetryPendingSync' },
    SyncOverviewStates: { Idle: 'Idle', Syncing: 'Syncing' }
  })
  return exports.runShowcaseRetryPendingSync
}

test('pending sync refreshes the current page without invoking a full cloud load', async () => {
  const retry = loadRetry()
  for (const operations of [[], [{ id: 'legacy', type: 'dish-upsert' }]]) {
    let refreshed = 0
    const remaining = [...operations]
    const noop = () => {}
    const context = {
      pendingSyncOperations: operations, pendingSyncOperationsRef: { current: remaining },
      ensureValidMerchantSessionLoadedForCloud: async () => ({}), repository: {},
      setSyncOverviewState: noop, setSyncErrorMessage: noop, setLastRetryOp: noop,
      markPendingSyncing: noop, setLastSyncAt: noop,
      removePendingSync: () => { remaining.length = 0 },
      loadFromCloud: () => { throw new Error('Full cloud load must not run') }
    }
    await retry(context, async () => { refreshed++ })
    assert.equal(refreshed, 1)
  }
})
