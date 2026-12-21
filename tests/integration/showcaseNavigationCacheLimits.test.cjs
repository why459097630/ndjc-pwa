const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

test('navigation caches only canonical PWA shells and trims oldest entries', async () => {
  const sw = fs.readFileSync('public/sw.js', 'utf8')
  const part = sw.slice(sw.indexOf('function ndjcNavigationCacheKey('), sw.indexOf('function ndjcNetworkFirstNavigation('))
  const context = { URL }
  vm.runInNewContext('const NDJC_NAVIGATION_CACHE_LIMIT = 30;\n' + part +
    '; this.key = ndjcNavigationCacheKey; this.trim = ndjcTrimNavigationCache', context)
  assert.equal(context.key({ url: 'https://example.com/pwa/store?token=secret' }), 'https://example.com/pwa/store')
  assert.equal(context.key({ url: 'https://example.com/api/private' }), null)
  const keys = Array.from({ length: 33 }, (_, i) => String(i)), deleted = []
  await context.trim({ keys: async () => keys, delete: async key => deleted.push(key) })
  assert.deepEqual(deleted, ['0', '1', '2'])
})
