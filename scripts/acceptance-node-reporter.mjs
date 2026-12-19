import { relative, resolve } from 'node:path'

export default async function* reporter(events) {
  for await (const event of events) {
    if (!['test:pass', 'test:fail'].includes(event.type)) continue
    const { name, file, skip, todo } = event.data
    if (!file || !/@[A-Z]+-\d{2,}/.test(name)) continue
    let path = relative(process.cwd(), file).replaceAll('\\', '/')
    const prefix = '.cache/ndjc-catalog-tests/'
    if (path.startsWith(prefix)) path = path.slice(prefix.length).replace(/\.js$/, '.ts')
    yield JSON.stringify({ file: path, name, status: skip || todo ? 'skipped' : event.type === 'test:pass' ? 'passed' : 'failed' }) + '\n'
  }
}
