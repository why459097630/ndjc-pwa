const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const source = fs.readFileSync(filename, 'utf8')
    const result = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    })
    module._compile(result.outputText, filename)
  }
}

const {
  getNextWorkspaceCollapsed,
  NDJC_WORKSPACE_MOTION,
  NdjcCollapsibleWorkspaceHeader,
  useNdjcCollapsibleAdminHeader
} = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseCollapsibleWorkspace.tsx')

test('expanded workspace reserves a separate gap before the list', () => {
  function Measure() {
    const { headerBottomPadding, headerTotalHeight, listTopPadding } = useNdjcCollapsibleAdminHeader({ topPadding: 16 })
    return React.createElement('div', {
      'data-bottom': headerBottomPadding,
      'data-list-gap': listTopPadding - headerTotalHeight
    })
  }
  const markup = renderToStaticMarkup(React.createElement(Measure))
  assert.match(markup, /data-bottom="8"/)
  assert.match(markup, /data-list-gap="8"/)
})

test('collapse and expand use separate thresholds to avoid toggling near the boundary', () => {
  assert.equal(getNextWorkspaceCollapsed(false, 23), false)
  assert.equal(getNextWorkspaceCollapsed(false, 24), true)
  assert.equal(getNextWorkspaceCollapsed(true, 23), true)
  assert.equal(getNextWorkspaceCollapsed(true, 9), true)
  assert.equal(getNextWorkspaceCollapsed(true, 8), false)
  assert.equal(getNextWorkspaceCollapsed(true, -5), false)
})

test('workspace header uses shared motion and supports non-animated calendar layouts', () => {
  const props = { className: 'test-header', height: 120, bottomPadding: 8, collapsed: true, contentRef: { current: null } }
  const render = extra => renderToStaticMarkup(React.createElement(
    NdjcCollapsibleWorkspaceHeader, { ...props, ...extra }, 'Workspace'
  ))
  assert.match(render(), /ndjc-workspace-header/)
  assert.ok(render().includes('height ' + NDJC_WORKSPACE_MOTION.duration + 'ms'))
  assert.match(render({ animate: false }), /transition:none/)
  assert.match(render({ collapsed: false }), /box-shadow:none/)
  assert.match(render({ collapsed: true }), /box-shadow:0 8px 20px/)
})
