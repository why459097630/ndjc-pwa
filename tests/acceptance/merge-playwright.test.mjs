import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const script = resolve('scripts/acceptance-merge-playwright.mjs')
function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'ndjc-report-'))
  try {
    const write = (index, unexpected = 0) => {
      const file = join(root, '.cache/acceptance/shards/pwa-browser-' + index, 'playwright.json')
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify({ suites: [{ title: 'shard ' + index }],
        errors: [], stats: { expected: 2, unexpected, flaky: 0, skipped: 0, duration: 10,
          startTime: '2026-01-01T00:00:00Z' } }))
    }
    const merge = () => spawnSync(process.execPath, [script, '2'], { cwd: root, encoding: 'utf8' })
    run({ root, write, merge })
  } finally { rmSync(root, { recursive: true, force: true }) }
}

test('merges every browser shard and preserves failures', () => fixture(({ root, write, merge }) => {
  write(1); write(2)
  assert.equal(merge().status, 0)
  const result = JSON.parse(readFileSync(join(root, '.cache/acceptance/playwright.json'), 'utf8'))
  assert.equal(result.suites.length, 2)
  assert.equal(result.stats.expected, 4)
  write(2, 1)
  assert.notEqual(merge().status, 0)
}))

test('a missing browser shard fails the merge', () => fixture(({ write, merge }) => {
  write(1)
  assert.notEqual(merge().status, 0)
}))
