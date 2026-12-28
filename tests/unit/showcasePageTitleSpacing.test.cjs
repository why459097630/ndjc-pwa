const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const common = path.resolve('src/ui-packs/ui-pack-clean-neutral-web/common')
const modules = new Map()

function loadConfig(name) {
  if (modules.has(name)) return modules.get(name)
  const source = fs.readFileSync(path.join(common, name + '.ts'), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText
  const exports = {}
  const requireConfig = request => {
    if (!request.startsWith('./')) throw new Error('Unexpected config dependency: ' + request)
    return loadConfig(request.slice(2))
  }
  new Function('exports', 'require', compiled)(exports, requireConfig)
  modules.set(name, exports)
  return exports
}

const { NDJC_GLOBAL_UI_TOKENS: tokens, APK_EDIT_ITEM_UI: edit } = loadConfig('showcaseTokens')

test('page titles share the requested spacing scale', () => {
  assert.deepEqual(tokens.pageTitle, { top: 60, subtitleGap: 6, contentGap: 24 })
  assert.equal(tokens.layout.contentPaddingTop, tokens.pageTitle.top)
  assert.equal(edit.topContentPadding, tokens.pageTitle.top)
  assert.equal(edit.titleToHint, tokens.pageTitle.subtitleGap)
  assert.equal(edit.sectionBottom, tokens.pageTitle.contentGap)
  assert.equal(tokens.rhythm.titleToFirstSection, tokens.pageTitle.contentGap)
})

test('section spacing remains separate from page title spacing', () => {
  assert.equal(tokens.rhythm.sectionToSection, 28)
  assert.equal(tokens.rhythm.sectionTitleToContent, 16)
})
