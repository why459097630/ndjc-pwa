const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    })
    module._compile(result.outputText, filename)
  }
}

const { NdjcSpinner, NdjcPullRefreshHintSpinner } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseLayout.tsx')
const { NdjcPaginationFooter } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseFeedback.tsx')
const { AdminInlineSyncSpinner } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseAdmin.tsx')
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))

test('spinner uses brand blue by default and supports light and danger tones', () => {
  assert.match(render(NdjcSpinner), /border-top-color:#596BDB/i)
  assert.match(render(NdjcSpinner, { tone: 'light' }), /border-top-color:#ffffff/i)
  assert.match(render(NdjcSpinner, { tone: 'danger' }), /border-top-color:#e53935/i)
})

test('refresh and sync use the shared spinner', () => {
  assert.match(render(NdjcPullRefreshHintSpinner), /ndjc-spinner/)
  assert.match(render(AdminInlineSyncSpinner), /ndjc-spinner/)
})

test('pagination shows a spinner only while loading more', () => {
  const loading = render(NdjcPaginationFooter, { pagination: { isLoadingMore: true, hasMore: true } })
  assert.match(loading, /ndjc-spinner/)
  assert.match(loading, /Loading more/)
  assert.doesNotMatch(render(NdjcPaginationFooter, { pagination: { isLoadingMore: false, hasMore: true } }), /ndjc-spinner/)
  assert.doesNotMatch(render(NdjcPaginationFooter, { pagination: { isLoadingMore: false, hasMore: false } }), /ndjc-spinner/)
})
