const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')

for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const source = fs.readFileSync(filename, 'utf8')
    const result = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    })
    module._compile(result.outputText, filename)
  }
}

const { bookingStatusStyle } = require('../../src/ui-packs/ui-pack-clean-neutral-web/common/showcaseBookingStatusStyles.ts')

test('calendar booking statuses share the existing solid status colors', () => {
  assert.equal(bookingStatusStyle('Pending').text, '#B45309')
  assert.equal(bookingStatusStyle(' Confirmed ').text, '#BE185D')
  assert.equal(bookingStatusStyle('completed').text, '#15803D')
  assert.equal(bookingStatusStyle('unknown').text, '#667085')
})
