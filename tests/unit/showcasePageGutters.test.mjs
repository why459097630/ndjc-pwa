import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const ui = new URL('../../src/ui-packs/ui-pack-clean-neutral-web/common/', import.meta.url)
const read = name => readFile(new URL(name, ui), 'utf8')

test('PWA pages share the 16px horizontal inset', async () => {
  const [config, tokens, layout] = await Promise.all([
    read('showcaseLayoutConfig.ts'), read('showcaseTokens.ts'), read('showcaseLayout.tsx')
  ])
  assert.match(config, /NDJC_PAGE_HORIZONTAL_PADDING = 16\b/)
  assert.match(tokens, /contentPaddingX: NDJC_PAGE_HORIZONTAL_PADDING/)
  assert.match(tokens, /screenPaddingX: NDJC_PAGE_HORIZONTAL_PADDING/)
  assert.match(layout, /chipRowHorizontalPadding: NDJC_GLOBAL_UI_TOKENS\.layout\.contentPaddingX/)
  assert.match(layout, /topBarHorizontalPadding: NDJC_GLOBAL_UI_TOKENS\.layout\.contentPaddingX/)
})

test('list screens use the shared page inset', async () => {
  const pages = [
    '../admin/showcaseAdminItemsScreen.tsx',
    '../booking/showcaseAdminBookingsScreen.tsx',
    '../booking/showcaseCustomerBookingsScreen.tsx',
    '../announcement/showcaseAnnouncementEditScreen.tsx',
    '../chat/showcaseChatListScreen.tsx',
    '../chat/showcaseChatMediaScreen.tsx',
    '../chat/showcaseChatSearchScreen.tsx',
    '../customer/showcaseCustomerScreens.tsx',
    '../employees/showcaseEmployeeManager.tsx'
  ]
  for (const page of pages) {
    const source = await read(page)
    assert.doesNotMatch(source, /const \w+ListPaddingX = '25px'/)
    assert.match(source, /NDJC_GLOBAL_UI_TOKENS\.layout\.contentPaddingX/)
  }
})
