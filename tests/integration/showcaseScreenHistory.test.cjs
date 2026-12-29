const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')

const filename = 'src/features/feature-showcase-web/showcaseScreenHistory.ts'
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText
const loaded = new Module(filename, module)
loaded._compile(compiled, filename)
const { ShowcaseScreenHistory, SHOWCASE_HISTORY_KEY, readShowcaseHistoryEntry } = loaded.exports

function fixture(initial = 'Home') {
  const entries = []
  let position = 0
  const moves = []
  const wrap = entry => ({ __NA: true, [SHOWCASE_HISTORY_KEY]: entry })
  const adapter = {
    read: () => entries[position],
    replace: entry => { entries[position] = wrap(entry) },
    push: entry => { entries.splice(position + 1); entries.push(wrap(entry)); position++ },
    go: delta => moves.push(delta)
  }
  const history = new ShowcaseScreenHistory(adapter, 'session', initial)
  const pop = (delta, onBack = () => {}) => {
    position += delta
    assert.ok(position >= 0 && position < entries.length)
    history.popState(entries[position], onBack)
  }
  const flush = (onBack = () => { throw Error('unexpected business back') }) => {
    assert.ok(moves.length)
    pop(moves.shift(), onBack)
  }
  return { history, entries, moves, pop, flush, get position() { return position } }
}

test('invalid browser state is never treated as owned', () => {
  assert.equal(readShowcaseHistoryEntry(null), null)
  assert.equal(readShowcaseHistoryEntry({ [SHOWCASE_HISTORY_KEY]: { session: 's', index: -1, screen: 'Home' } }), null)
})

test('in-app back moves to the actual previous entry without a second business back', () => {
  const f = fixture()
  f.history.screenChanged('Detail')
  f.history.screenChanged('Appointments')
  f.history.screenChanged('Detail')
  assert.deepEqual(f.moves, [-1])
  f.flush()
  assert.equal(f.position, 1)
  assert.equal(f.entries[1][SHOWCASE_HISTORY_KEY].screen, 'Detail')
  f.history.screenChanged('Home')
  f.flush()
  assert.equal(f.position, 0)
})

test('system back uses the business target and does not insert Home', () => {
  const f = fixture()
  f.history.screenChanged('Detail')
  f.history.screenChanged('Appointments')
  let count = 0
  f.pop(-1, () => { count++; f.history.screenChanged('Detail') })
  assert.equal(count, 1)
  assert.equal(f.position, 1)
  assert.deepEqual(f.moves, [])
  f.history.screenChanged('Chat')
  assert.equal(f.entries[2][SHOWCASE_HISTORY_KEY].screen, 'Chat')
})

test('a blocked edit restores the original entry without invoking back twice', () => {
  const f = fixture()
  f.history.screenChanged('Admin')
  f.history.screenChanged('Edit')
  let count = 0
  f.pop(-1, () => { count++ })
  assert.deepEqual(f.moves, [1])
  f.flush()
  assert.equal(f.position, 2)
  assert.equal(count, 1)
})

test('direct entry has a safe return boundary and browser forward does not bypass business state', () => {
  const f = fixture('Chat')
  assert.equal(f.position, 1)
  f.pop(-1, () => f.history.screenChanged('Home'))
  f.pop(1)
  assert.deepEqual(f.moves, [-1])
  f.flush()
  assert.equal(f.position, 0)
})

test('pending browser movement reconciles a newer screen change', () => {
  const f = fixture()
  f.history.screenChanged('Detail')
  f.history.screenChanged('Appointments')
  f.history.screenChanged('Detail')
  f.history.screenChanged('Chat')
  f.flush()
  assert.equal(f.entries[f.position][SHOWCASE_HISTORY_KEY].screen, 'Chat')
})

test('opening another detail from chat creates a new forward entry', () => {
  const f = fixture()
  f.history.screenChanged('Detail', true)
  f.history.screenChanged('Chat', true)
  f.history.screenChanged('Detail', true)
  assert.deepEqual(f.moves, [])
  assert.equal(f.position, 3)
  assert.deepEqual(f.entries.map(entry => entry[SHOWCASE_HISTORY_KEY].screen), ['Home', 'Detail', 'Chat', 'Detail'])
  f.pop(-1, () => f.history.screenChanged('Chat'))
  assert.equal(f.position, 2)
  assert.deepEqual(f.moves, [])
})
