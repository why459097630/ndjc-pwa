import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'

const compile = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json'], { stdio: 'inherit' })
if (compile.status !== 0) process.exit(compile.status || 1)
const files = (dir, suffix) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith(suffix))
  .map(entry => entry.parentPath + '/' + entry.name)
const unit = files('.cache/ndjc-catalog-tests/tests/unit', '.test.js')
const integration = files('tests/integration', '.test.cjs')
const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1',
  '--test-reporter=./scripts/acceptance-node-reporter.mjs', ...unit, ...integration],
  { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 })
mkdirSync('.cache/acceptance', { recursive: true })
writeFileSync('.cache/acceptance/node-results.jsonl', run.stdout || '')
if (run.stderr) process.stderr.write(run.stderr)
console.log('Node 验收结果已写入 .cache/acceptance/node-results.jsonl')
if (run.error) console.error(run.error)
process.exitCode = run.status ?? 1
