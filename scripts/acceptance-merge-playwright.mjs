import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const count = Number(process.argv[2] || 8)
if (!Number.isInteger(count) || count < 1 || count > 32) throw new Error('Invalid shard count')
const root = '.cache/acceptance/shards'
const reports = Array.from({ length: count }, (_, i) => {
  const file = join(root, 'pwa-browser-' + (i + 1), 'playwright.json')
  return JSON.parse(readFileSync(file, 'utf8'))
})
const first = reports[0]
const stats = { ...first.stats }
for (const key of ['expected', 'unexpected', 'flaky', 'skipped', 'duration']) {
  stats[key] = reports.reduce((sum, report) => sum + (report.stats?.[key] || 0), 0)
}
stats.startTime = reports.map(r => r.stats?.startTime).filter(Boolean).sort()[0]
const merged = { ...first, suites: reports.flatMap(r => r.suites || []),
  errors: reports.flatMap(r => r.errors || []), stats }
mkdirSync('.cache/acceptance', { recursive: true })
writeFileSync('.cache/acceptance/playwright.json', JSON.stringify(merged))
if (merged.errors.length || stats.unexpected || stats.flaky) {
  console.error('Browser shards contain errors or unstable tests')
  process.exitCode = 1
}
