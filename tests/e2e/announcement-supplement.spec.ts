import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const cover = {
  name: 'cover.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
}
async function editor(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
}
async function updates(page: Page) {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
}

test('公告工作区随列表滚动折叠并保留输入，编辑草稿时自动展开', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  for (let i = 0; i < 12; i++) {
    fixture.data.announcements.push({
      id: `draft-${i}`, store_id: fixtureStore, title: 'Draft', body: `Draft ${i}`,
      status: 'draft', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z'
    })
  }
  await editor(page)
  const body = page.getByPlaceholder('Write details')
  const list = page.locator('.ndjc-admin-announcement-grid-layer')
  await body.fill('Unsaved announcement')
  const listBox = await list.boundingBox()
  if (!listBox) throw new Error('Announcement list is not visible')
  await page.mouse.move(listBox.x + listBox.width / 2, listBox.y + listBox.height - 100)
  await page.mouse.wheel(0, 300)
  await expect(body).toBeHidden()
  await list.evaluate(element => { element.scrollTop = 0 })
  await expect(body).toHaveValue('Unsaved announcement')
  await page.mouse.wheel(0, 300)
  await expect(body).toBeHidden()
  await page.getByRole('button', { name: 'Edit draft' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click()
  await expect(body).toHaveValue(/Draft \d+/)
  await expect(body).toBeVisible()
})

test('少量草稿时工作区折叠后可滚回顶部展开', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  for (let i = 0; i < 2; i++) {
    fixture.data.announcements.push({
      id: `short-draft-${i}`, store_id: fixtureStore, title: 'Draft', body: `Short draft ${i}`,
      status: 'draft', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z'
    })
  }
  await editor(page)
  const list = page.locator('.ndjc-admin-announcement-grid-layer')
  const box = await list.boundingBox()
  if (!box) throw new Error('Announcement list is not visible')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 50)
  await page.mouse.wheel(0, 150)
  await expect(page.getByPlaceholder('Write details')).toBeHidden()
  await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeGreaterThan(8)
  const cards = page.locator('.ndjc-announcement-feed-card')
  const first = await cards.nth(0).boundingBox()
  const second = await cards.nth(1).boundingBox()
  expect(first && second && second.y - first.y - first.height).toBeCloseTo(12, 0)
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible()
  await list.evaluate(element => { element.scrollTop = 0 })
  await expect(page.getByPlaceholder('Write details')).toBeVisible()
})

test('公告仅能单选发布，发布后保留其他编辑内容', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await editor(page)
  const body = page.getByPlaceholder('Write details')
  for (const value of ['Publish first', 'Publish second']) {
    await page.locator('input[type=file]').setInputFiles(cover)
    await body.fill(value)
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(body).toHaveValue('')
  }
  const publish = page.getByRole('button', { name: 'Publish', exact: true })
  const checks = page.getByRole('button', { name: 'Select draft for publishing' })
  await expect(publish).toBeDisabled()
  await checks.nth(0).click()
  await expect(publish).toBeEnabled()
  await checks.nth(1).click()
  await expect(checks.nth(0)).toHaveAttribute('aria-pressed', 'false')
  await expect(checks.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.ndjc-admin-announcement-grid-layer').evaluate(element => { element.scrollTop = 0 })
  await body.fill('Keep this unsaved input')
  await publish.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => fixture.data.announcements.filter(row => row.status === 'published' && row.body === 'Publish first').length).toBe(1)
  await expect(body).toHaveValue('Keep this unsaved input')
  await expect(publish).toBeDisabled()
})

test('无正文草稿的卡片底部保持 47px', async ({ context, page }) => {
  await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByRole('button', { name: 'Save draft' }).click()
  const card = page.locator('.ndjc-announcement-feed-card')
  await expect(card.getByRole('button', { name: 'Edit draft' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Expand announcement' })).toHaveCount(0)
  const cardBox = await card.boundingBox()
  const coverBox = await card.getByRole('button', { name: 'Announcement cover' }).boundingBox()
  expect(cardBox && coverBox && cardBox.y + cardBox.height - coverBox.y - coverBox.height).toBeCloseTo(47, 0)
})

test('草稿卡片的编辑和删除保留其他未保存内容', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  const body = page.getByPlaceholder('Write details')
  for (const value of ['First draft', 'Second draft']) {
    await page.locator('input[type=file]').setInputFiles(cover)
    await body.fill(value)
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(body).toHaveValue('')
  }
  const card = (text: string) => page.locator('.ndjc-announcement-feed-card').filter({ hasText: text })
  const row = card('First draft').locator('.ndjc-announcement-meta-row')
  const rowHeight = await row.evaluate(element => element.getBoundingClientRect().height)
  const expandHeight = await card('First draft').getByRole('button', { name: 'Expand announcement' })
    .evaluate(element => element.getBoundingClientRect().height)
  expect(rowHeight).toBe(expandHeight + 6)
  const cardBox = await card('First draft').boundingBox()
  const coverBox = await card('First draft').getByRole('button', { name: 'Announcement cover' }).boundingBox()
  expect(cardBox && coverBox && cardBox.y + cardBox.height - coverBox.y - coverBox.height).toBeCloseTo(47, 0)
  await expect(card('First draft').locator('.ndjc-announcement-body-text')).toHaveAttribute('aria-hidden', 'true')
  await card('First draft').getByRole('button', { name: 'Expand announcement' }).click()
  await expect(card('First draft').getByText('First draft', { exact: true })).toBeVisible()
  await card('First draft').getByRole('button', { name: 'Collapse announcement' }).click()
  await card('First draft').getByRole('button', { name: 'Edit draft' }).click()
  await expect(body).toHaveValue('First draft')
  await body.fill('Unsaved first draft')
  await card('Second draft').getByRole('button', { name: 'Edit draft' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Stay' }).click()
  await expect(body).toHaveValue('Unsaved first draft')
  await card('Second draft').getByRole('button', { name: 'Delete draft' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(card('Second draft')).toHaveCount(0)
  await expect(body).toHaveValue('Unsaved first draft')
  expect(f.data.announcements.some(r => r.body === 'First draft' && r.status === 'draft')).toBeTruthy()
})

test('G-X21 G-X22 草稿不公开且预览关闭不写入', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Private draft')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => f.data.announcements.filter(r => r.body === 'Private draft' && r.status === 'draft').length).toBe(1)
  const writes = () => f.requests.filter(r => r.path.startsWith('/rest/v1/rpc/ndjc_') && r.method !== 'GET').length
  const before = writes()
  const draftCard = page.locator('.ndjc-announcement-feed-card').filter({ hasText: 'Private draft' })
  await expect(draftCard).toBeVisible()
  await draftCard.getByRole('button', { name: 'Announcement cover' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(draftCard).toBeVisible()
  expect(writes()).toBe(before)
  await page.goto('/pwa/' + fixtureStore)
  await updates(page)
  await expect(page.getByText('Private draft', { exact: true })).toHaveCount(0)
})

test('G-X23 草稿编辑后发布并公开新内容', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Before publication')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Edit draft', exact: true }).click()
  await page.getByPlaceholder('Write details').fill('After publication')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Select draft for publishing' }).click()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => f.data.announcements.filter(r => r.body === 'After publication' && r.status === 'published').length).toBe(1)
  await page.goto('/pwa/' + fixtureStore)
  await updates(page)
  const published = page.locator('.ndjc-apk-announcement-feed-block').filter({ hasText: 'After publication' })
  await expect(published).toBeVisible()
  const expand = published.getByRole('button', { name: 'Expand announcement' })
  if (await expand.isVisible()) await expand.click()
  await expect(published.getByText('After publication', { exact: true })).toBeVisible()
})

test('G-X24 活动编辑退出确认保留或放弃', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.getByPlaceholder('Write details').fill('Unsaved announcement')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Stay', exact: true }).click()
  await expect(page.getByPlaceholder('Write details')).toHaveValue('Unsaved announcement')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(f.data.announcements.some(r => r.body === 'Unsaved announcement')).toBeFalsy()
})

test('G-X25 G-EDITNEWS-02 清除封面后无法保存或发布', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Remove image' }).click()
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled()
  expect(f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked')).toHaveLength(0)
})

test('G-X26 G-X28 G-NEWS-04 活动通知定位展开查看后标记已读', async ({ context, page }) => {
  await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  await page.goto('/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test')
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_viewed_announcement_ids') || '')).toContain('ann-test')
  await page.reload()
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const updatesTab = page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' })
  await expect(updatesTab.locator('.ndjc-bottom-tab-dot')).toHaveCount(0)
  await updates(page)
  await expect(page.getByRole('button', { name: /activity notifications/i })).toHaveCount(0)
})

test('G-X27 活动通知关闭失败保留待同步状态并可重试', async ({ context, page }) => {
  await installBusinessFixture(context)
  let fail = true
  const unregisters: unknown[] = []
  await context.route('https://ndjc-test.invalid/rest/v1/rpc/ndjc_disable_guest_announcement_push', async route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers, body: '{}' })
    unregisters.push(route.request().postDataJSON())
    return route.fulfill({ status: fail ? 503 : 200, headers, contentType: 'application/json', body: fail ? '{"error":"offline"}' : '{"ok":true}' })
  })
  await page.addInitScript(store => {
    localStorage.setItem('ndjc_notification_device:' + encodeURIComponent(store), JSON.stringify({ enabled: true }))
    localStorage.setItem('ndjc_announcement_notifications:' + store, '1')
  }, fixtureStore)
  await page.goto('/pwa/' + fixtureStore)
  await updates(page)
  await page.getByRole('button', { name: 'Open app setup' }).click()
  await page.getByRole('button', { name: 'Update notifications' }).click()
  await expect.poll(() => unregisters.length).toBe(1)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible()
  expect(await page.evaluate(store => localStorage.getItem('ndjc_announcement_notifications:' + store), fixtureStore)).toBe('0')
  fail = false
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect.poll(() => unregisters.length).toBe(2)
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toHaveCount(0)
})

test('G-EDITNEWS-05 发布失败重试保持同一草稿身份', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Retry publication')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Select draft for publishing' }).click()
  f.failNext('POST', '/rest/v1/rpc/ndjc_publish_announcement_checked')
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked').length).toBe(1)
  await expect(page.getByText(/Couldn't publish announcement/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Publish', exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => f.data.announcements.filter(r => r.body === 'Retry publication' && r.status === 'published').length).toBe(1)
  const ids = f.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked').map(r => (r.body as { p_id: string }).p_id)
  expect(new Set(ids).size).toBe(1)
})

test('G-EDITNEWS-06 从管理页删除草稿不影响已发布活动', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await editor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Delete this draft')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('button', { name: 'Delete draft', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Delete draft', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => f.data.announcements.some(r => r.body === 'Delete this draft')).toBeFalsy()
  expect(f.data.announcements.some(r => r.id === 'ann-test' && r.status === 'published')).toBeTruthy()
})
