const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const path = require('node:path')
const root = path.resolve('src/features/feature-showcase-web')
const cache = new Map()
function load(name) {
  if (cache.has(name)) return cache.get(name).exports
  const filename = path.join(root, name + '.ts')
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText
  const loaded = new Module(filename, module)
  cache.set(name, loaded)
  loaded.require = spec => spec.startsWith('./') ? load(spec.slice(2)) : require(spec)
  loaded._compile(compiled, filename)
  return loaded.exports
}
const { ShowcaseScreenHistory, SHOWCASE_HISTORY_KEY, readShowcaseHistoryEntry } = load('showcaseScreenHistory')
const entry = (screen, id = '') => ({ screen, key: id ? screen + ':' + id : screen, context: { id } })
function fixture(initial = entry('Home')) {
  const entries = [], moves = []
  let position = 0
  const wrap = e => ({ __NA: true, [SHOWCASE_HISTORY_KEY]: e })
  const adapter = {
    read: () => entries[position],
    replace: e => { entries[position] = wrap(e) },
    push: e => { entries.splice(position + 1); entries.push(wrap(e)); position++ },
    go: delta => moves.push(delta)
  }
  const history = new ShowcaseScreenHistory(adapter, 'session', entry('Home'), initial)
  const pop = (delta, back = () => { throw Error('unexpected back') }) => {
    position += delta
    assert.ok(position >= 0 && position < entries.length)
    history.popState(entries[position], back)
  }
  const flush = (back) => { assert.ok(moves.length); pop(moves.shift(), back) }
  const visit = (screen, id) => history.sync(entry(screen, id))
  const back = () => { const target = history.back(); if (target) history.sync(target) }
  return { history, entries, moves, pop, flush, visit, back, get position() { return position } }
}

test('invalid browser state is never owned', () => {
  assert.equal(readShowcaseHistoryEntry(null), null)
  assert.equal(readShowcaseHistoryEntry({ [SHOWCASE_HISTORY_KEY]: { session: 's', index: -1, screen: 'Home' } }), null)
})

test('tab revisits preserve the full path and browser back', () => {
  const f = fixture()
  for (const screen of ['Detail', 'Announcements', 'CustomerBookings', 'Announcements']) f.visit(screen)
  assert.equal(f.position, 4)
  f.pop(-1, f.back)
  assert.equal(f.history.previous.screen, 'Announcements')
  f.pop(-1, f.back)
  f.pop(-1, f.back)
  assert.equal(f.entries[f.position][SHOWCASE_HISTORY_KEY].screen, 'Detail')
  assert.deepEqual(f.moves, [])
})

test('in-app back restores nested item context and synchronizes browser once', () => {
  const f = fixture()
  f.visit('Detail', 'a'); f.visit('Chat'); f.visit('Detail', 'b')
  f.back(); assert.deepEqual(f.moves, [-1]); f.flush()
  assert.equal(f.history.previous.context.id, 'a')
  f.back(); f.flush()
  assert.equal(f.entries[f.position][SHOWCASE_HISTORY_KEY].screen, 'Detail')
})

test('blocked edit restores browser position without a second back', () => {
  const f = fixture()
  f.visit('Admin'); f.visit('Edit')
  let calls = 0
  f.pop(-1, () => { calls++ })
  assert.deepEqual(f.moves, [1])
  f.flush()
  assert.equal(f.position, 2)
  assert.equal(calls, 1)
})

test('direct entry, home reset, and browser forward boundaries', () => {
  const f = fixture(entry('Chat'))
  f.visit('Detail', 'a'); f.visit('Home')
  assert.deepEqual(f.moves, [-2]); f.flush()
  f.pop(1); assert.deepEqual(f.moves, [-1]); f.flush()
  assert.equal(f.position, 0)
})

test('authentication removes protected history and replaces login on success', () => {
  const f = fixture()
  f.visit('Admin'); f.visit('AdminItems'); f.visit('Login')
  assert.deepEqual(f.moves, [-2]); f.flush()
  assert.equal(f.entries[f.position][SHOWCASE_HISTORY_KEY].screen, 'Login')
  f.visit('Admin')
  assert.equal(f.history.previous.screen, 'Home')
  assert.equal(f.entries[f.position][SHOWCASE_HISTORY_KEY].screen, 'Admin')
})

test('same screen different item and updated context', () => {
  const f = fixture()
  f.visit('Detail', 'a'); f.visit('Detail', 'b')
  assert.equal(f.position, 2)
  f.back(); f.flush()
  assert.equal(f.history.previous.screen, 'Home')
})

test('rapid consecutive in-app backs settle at the latest accepted page', () => {
  const f = fixture()
  f.visit('Detail', 'a'); f.visit('Chat'); f.visit('Detail', 'b')
  f.back(); f.back(); f.back()
  assert.deepEqual(f.moves, [-1])
  f.flush()
  assert.deepEqual(f.moves, [-2])
  f.flush()
  assert.equal(f.position, 0)
  assert.equal(f.history.previous, null)
})
