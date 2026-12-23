import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const compile = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json'], { stdio: 'inherit' })
if (compile.status !== 0) process.exit(compile.status || 1)

// TypeScript resolves paths for type checking but leaves aliases in emitted CommonJS.
const output = resolve('.cache/ndjc-catalog-tests')
function rewrite(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name)
    if (entry.isDirectory()) rewrite(file)
    else if (entry.name.endsWith('.js')) {
      const source = readFileSync(file, 'utf8')
      const updated = source.replace(/require\(["']@\/([^"']+)["']\)/g, (_, name) => {
        const target = join(output, 'src', name)
        if (!existsSync(target + '.js')) throw new Error('Missing compiled test dependency: ' + name)
        let path = relative(dirname(file), target).replaceAll('\\', '/')
        if (!path.startsWith('.')) path = './' + path
        return 'require(' + JSON.stringify(path) + ')'
      })
      if (updated !== source) writeFileSync(file, updated)
    }
  }
}
rewrite(output)
