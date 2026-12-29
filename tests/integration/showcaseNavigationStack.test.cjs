const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const filename = 'src/features/feature-showcase-web/showcaseNavigationStack.ts'
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText
const loaded = new Module(filename, module)
loaded._compile(compiled, filename)
const { ShowcaseNavigationStack } = loaded.exports
const entry = (screen, id = '') => ({ screen, key: screen + ':' + id, context: { id } })
const home = entry('Home')

test('tab revisits return to the actual previous visit', () => {
  const stack = new ShowcaseNavigationStack(home)
  for (const item of [entry('Detail', 'a'), entry('Announcements'), entry('CustomerBookings'), entry('Announcements')]) stack.visit(item)
  assert.equal(stack.back().screen, 'CustomerBookings')
  assert.equal(stack.back().screen, 'Announcements')
  assert.equal(stack.back().context.id, 'a')
  assert.equal(stack.back().screen, 'Home')
  assert.equal(stack.back(), null)
})

test('nested details retain their own item context', () => {
  const stack = new ShowcaseNavigationStack(home)
  stack.visit(entry('Detail', 'a'))
  stack.visit(entry('Chat'))
  stack.visit(entry('Detail', 'b'))
  assert.equal(stack.back().screen, 'Chat')
  assert.equal(stack.back().context.id, 'a')
  assert.equal(stack.index, 1)
})

test('different items on the same screen are separate visits', () => {
  const stack = new ShowcaseNavigationStack(home)
  stack.visit(entry('Detail', 'a'))
  stack.visit(entry('Detail', 'b'))
  assert.equal(stack.back().context.id, 'a')
})

test('refreshing the current page does not add a visit', () => {
  const stack = new ShowcaseNavigationStack(home)
  stack.visit(entry('Detail', 'a'))
  stack.visit({ ...entry('Detail', 'a'), context: { id: 'a', scroll: 20 } })
  assert.equal(stack.index, 1)
  assert.equal(stack.current.context.scroll, 20)
})

test('direct entry has a home boundary and explicit home resets the path', () => {
  const stack = new ShowcaseNavigationStack(home, entry('Chat'))
  assert.equal(stack.previous.screen, 'Home')
  stack.visit(entry('Detail', 'a'))
  stack.reset(home)
  assert.equal(stack.index, 0)
  assert.equal(stack.previous, null)
  assert.equal(stack.back(), null)
})
