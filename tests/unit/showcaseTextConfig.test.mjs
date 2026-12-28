import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseTextConfig.ts', import.meta.url), 'utf8')
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const colorsSource = await readFile(new URL('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseColorConfig.ts', import.meta.url), 'utf8')
const colorsJs = ts.transpileModule(colorsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const colors = {}
new Function('exports', colorsJs)(colors)
const textConfig = {}
new Function('exports', 'require', javascript)(textConfig, () => colors)
const { NDJC_TEXT, NDJC_TEXT_STYLES, NDJC_TEXT_CSS } = textConfig

test('PWA text uses the approved sizes, weights, line heights and spacing', () => {
  assert.deepEqual(Object.values(NDJC_TEXT.sizes), [12, 14, 16, 18, 30])
  assert.deepEqual(Object.values(NDJC_TEXT.weights), [400, 600, 700, 800])
  assert.deepEqual(Object.values(NDJC_TEXT.lineHeights), ['16px', '20px', '24px', '36px'])
  assert.equal(NDJC_TEXT.letterSpacing, 0)
  for (const style of Object.values(NDJC_TEXT_STYLES)) {
    assert.ok(Object.values(NDJC_TEXT.sizes).includes(style.fontSize))
    assert.ok(Object.values(NDJC_TEXT.weights).includes(style.fontWeight))
    assert.ok(Object.values(NDJC_TEXT.lineHeights).includes(style.lineHeight))
    assert.equal(style.letterSpacing, 0)
  }
})

test('PWA text roles match the approved typography', () => {
  const expected = {
    pageTitle: [30, 800, '36px'],
    sectionTitle: [18, 700, '24px'],
    body: [16, 400, '24px'],
    fieldLabel: [14, 600, '20px'],
    input: [16, 400, '24px'],
    button: [14, 600, '20px'],
    helper: [14, 400, '20px'],
    status: [12, 600, '16px']
  }
  for (const [role, values] of Object.entries(expected)) {
    const { fontSize, fontWeight, lineHeight } = NDJC_TEXT_STYLES[role]
    assert.deepEqual([fontSize, fontWeight, lineHeight], values)
  }
  assert.match(NDJC_TEXT_CSS, /h1\s*\{/)
  assert.match(NDJC_TEXT_CSS, /input, textarea, select\s*\{/)
})
