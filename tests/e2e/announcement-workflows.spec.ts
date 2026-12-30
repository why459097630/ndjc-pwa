import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openPublisher(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
}

test('没有封面时不能发布活动 @EDITNEWS-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPublisher(page)
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  expect(f.requests.filter((r) => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked')).toHaveLength(0)
})

test('发布活动后顾客可查看内容 @EDITNEWS-01 @EDITNEWS-04', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPublisher(page)
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByPlaceholder('Write details').fill('New test announcement')
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Select draft for publishing' }).click()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => f.data.announcements.filter((r) => r.body === 'New test announcement' && r.status === 'published').length).toBe(1)
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked')
    .every(r => (r.body as { p_store?: string }).p_store === fixtureStore)).toBe(true)
  const publishRequests = f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked')
  expect(publishRequests).toHaveLength(1)
  expect(publishRequests[0].body).toMatchObject({
    p_store: fixtureStore, p_origin: new URL(page.url()).origin, p_environment: 'development'
  })
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
  await expect(page.getByText('New test announcement', { exact: true }).first()).toBeVisible()
})

test('编辑活动草稿后保留更新内容 @EDITNEWS-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPublisher(page)
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByPlaceholder('Write details').fill('Draft before edit')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => f.data.announcements.some((r) => r.body === 'Draft before edit' && r.status === 'draft')).toBeTruthy()
  await page.getByRole('button', { name: 'Edit draft', exact: true }).click()
  await expect(page.getByPlaceholder('Write details')).toHaveValue('Draft before edit')
  await page.getByPlaceholder('Write details').fill('Draft after edit')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => f.data.announcements.some((r) => r.body === 'Draft after edit' && r.status === 'draft')).toBeTruthy()
})

test('活动跨页加载无重复并保留顺序 @NEWS-03', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  f.data.announcements.splice(0, f.data.announcements.length)
  for (let i = 0; i < 15; i++) {
    const time = new Date(Date.UTC(2026, 0, i + 1)).toISOString()
    f.data.announcements.push({ id: 'news-' + i, store_id: fixtureStore, title: 'Update ' + i,
      body: 'Update body ' + i, status: 'published', created_at: time, updated_at: time })
  }
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
  const cards = page.locator('.ndjc-apk-announcement-feed-block')
  await expect(cards).toHaveCount(10)
  const more = page.getByRole('button', { name: 'Load more' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(cards).toHaveCount(15)
  const titles = await cards.allTextContents()
  expect(new Set(titles).size).toBe(15)
  const ids = titles.map(t => Number(t.match(/Update body (\d+)/)?.[1]))
  expect(ids).toEqual(Array.from({ length: 15 }, (_, i) => 14 - i))
})

test('公告打开后记录已读且刷新保持 @NEWS-02', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const updates = page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' })
  await updates.click()
  await page.getByRole('button', { name: 'Expand announcement' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  const readIds = () => page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem('ndjc_showcase_models_viewed_announcement_ids') || '[]') as { storeId: string; value: string[] }[]
    return records.find(r => r.storeId === 'store_test_000001')?.value || []
  })
  await expect.poll(readIds).toContain('ann-test')
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await updates.click()
  await expect(page.getByRole('button', { name: 'Expand announcement' })).toBeVisible()
  expect(await readIds()).toContain('ann-test')
})

test('通知链接定位对应公告，删除后显示不可用 @NEWS-04 @NEWS-05 @EDITNEWS-06', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const url = '/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test'
  await page.goto(url)
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  f.data.announcements.push({ id: 'other-ann', store_id: 'store_other_000001', status: 'published', body: 'Private other store update' })
  await page.goto(url.replace('ann-test', 'other-ann'), { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Announcement unavailable', { exact: true })).toBeVisible()
  await expect(page.getByText('Private other store update', { exact: true })).toHaveCount(0)
  f.data.announcements.splice(0, f.data.announcements.length)
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Announcement unavailable', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByPlaceholder('Search by item name')).toBeVisible()
})
