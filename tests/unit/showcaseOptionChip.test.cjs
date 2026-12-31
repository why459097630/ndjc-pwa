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

const { NdjcOptionChip, NdjcCategoryChip, NdjcOptionTag } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseOptionChip.tsx')
const { NDJC_GLOBAL_UI_TOKENS } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseTokens.ts')
const render = (component, props, text) => renderToStaticMarkup(React.createElement(component, props, text))

test('option chips expose selected and disabled states', () => {
  const selected = render(NdjcOptionChip, { selected: true }, 'All')
  const unselected = render(NdjcOptionChip, { disabled: true }, 'Other')
  assert.match(selected, /aria-pressed="true"/)
  assert.ok(selected.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground))
  assert.match(unselected, /aria-pressed="false"/)
  assert.match(unselected, /disabled=""/)
  assert.ok(unselected.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.unselectedText))
})

test('status selection uses its color as a background without a dot', () => {
  const html = render(NdjcOptionChip, {
    selected: true, textColor: '#B45309', selectedBackground: '#B45309'
  }, 'Pending')
  assert.ok(html.includes('var(--ndjc-option-pressed-background, #B45309)'))
  assert.ok(html.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText))
  assert.doesNotMatch(html, /aria-hidden="true"|border-radius:50%/)
})

test('other selected options retain the default background', () => {
  const html = render(NdjcOptionChip, { selected: true }, 'No show')
  assert.ok(html.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground))
})

test('category chips use weight 600 in both states', () => {
  for (const selected of [true, false]) {
    const html = render(NdjcCategoryChip, { selected }, 'Category')
    assert.match(html, /font-weight:600/)
    assert.ok(html.includes('aria-pressed="' + selected + '"'))
  }
})

test('option chips use weight 600 when selected, unselected or disabled', () => {
  for (const selected of [true, false]) {
    for (const disabled of [true, false]) {
      assert.match(render(NdjcOptionChip, { selected, disabled }, 'Mon'), /font-weight:600/)
    }
  }
})

test('colored status options can use the category weight in both states', () => {
  for (const selected of [true, false]) {
    const html = render(NdjcOptionChip, {
      selected, textColor: '#B45309', selectedBackground: '#B45309'
    }, 'Pending')
    assert.match(html, /font-weight:600/)
    assert.match(html, new RegExp('aria-pressed="' + selected + '"'))
  }
})

test('read-only tags have no button semantics', () => {
  const html = render(NdjcOptionTag, {}, 'Service')
  assert.match(html, /^<span/)
  assert.doesNotMatch(html, /<button|aria-pressed/)
})

test('read-only category uses the selected category appearance', () => {
  const html = render(NdjcCategoryChip, { selected: true, readOnly: true }, 'Hair')
  assert.match(html, /^<span/)
  assert.ok(html.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.selectedBackground))
  assert.ok(html.includes(NDJC_GLOBAL_UI_TOKENS.optionChip.selectedText))
  assert.doesNotMatch(html, /<button|aria-pressed/)
})
