import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

const cover = {
  name: 'cover.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
}
async function openEditor(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
}
async function newDraft(page: Page, body: string) {
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill(body)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toBeVisible()
}
async function publish(page: Page) {
  const selected = page.getByRole('button', { name: 'Select draft for publishing', pressed: true })
  if (!await selected.count()) await page.getByRole('button', { name: 'Select draft for publishing' }).first().click()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
}
async function updates(page: Page) {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
}

test('@EDITNEWS-01 @NEWS-01 商家与游客独立会话验证草稿隔离、发布和图片展示', async ({ browser, context, page }) => {
  const merchant = await installBusinessFixture(context)
  const guestContext = await browser.newContext({ baseURL: 'http://127.0.0.1:3100' })
  try {
    const guest = await installBusinessFixture(guestContext, { sharedData: merchant.data })
    const guestPage = await guestContext.newPage()
    await guestPage.goto('/pwa/' + fixtureStore)
    await expect(guestPage.getByText('Test Haircut', { exact: true })).toBeVisible()
    await openEditor(page)
    await newDraft(page, 'Cross session announcement')
    await updates(guestPage)
    await expect(guestPage.getByText('Cross session announcement', { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Edit draft', exact: true }).click()
    await publish(page)
    await expect.poll(() => merchant.data.announcements.some(r => r.body === 'Cross session announcement' && r.status === 'published')).toBe(true)
    await guestPage.goto('/pwa/' + fixtureStore)
    await updates(guestPage)
    await expect(guestPage.getByText('Cross session announcement', { exact: true })).toBeVisible()
    await expect.poll(() => guest.requests.some(r => r.path === '/storage/v1/object/sign/announcement-images')).toBe(true)
  } finally { await guestContext.close() }
})

test('@EDITNEWS-05 已选草稿发布响应丢失后重试不重复', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await openEditor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Original publication')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Select draft for publishing' }).click()
  fixture.failAfterWriteNext('POST', '/rest/v1/rpc/ndjc_publish_announcement_checked')
  await publish(page)
  await expect(page.getByText(/Cloud publish failed|Couldn.t publish announcement/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Select draft for publishing', pressed: true })).toBeVisible()
  await publish(page)
  await expect.poll(() => fixture.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked').length).toBeGreaterThanOrEqual(2)
  await expect.poll(() => fixture.data.announcements.filter(r => r.body === 'Original publication' && r.status === 'published').length).toBe(1)
  const ids = fixture.requests.filter(r => r.path === '/rest/v1/rpc/ndjc_publish_announcement_checked').map(r => (r.body as { p_id: string }).p_id)
  expect(new Set(ids).size).toBe(1)
})

test('@EDITNEWS-03 两台设备编辑同一草稿时拒绝覆盖并保留第二台输入', async ({ browser, context, page }) => {
  const first = await installBusinessFixture(context)
  await openEditor(page)
  await newDraft(page, 'Shared draft')
  const secondContext = await browser.newContext({ baseURL: new URL(page.url()).origin })
  try {
    await installBusinessFixture(secondContext, { sharedData: first.data })
    const secondPage = await secondContext.newPage()
    await openEditor(secondPage)
    await secondPage.getByRole('button', { name: 'Edit draft', exact: true }).click()
    await page.getByRole('button', { name: 'Edit draft', exact: true }).click()
    await page.getByPlaceholder('Write details').fill('First device update')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect.poll(() => first.data.announcements.some(r => r.body === 'First device update')).toBe(true)
    await secondPage.getByPlaceholder('Write details').fill('Second device update')
    await secondPage.getByRole('button', { name: 'Save draft' }).click()
    await expect(secondPage.getByText(/changed on another device/i).first()).toBeVisible()
    await expect(secondPage.getByPlaceholder('Write details')).toHaveValue('Second device update')
    expect(first.data.announcements.some(r => r.body === 'Second device update')).toBe(false)
  } finally { await secondContext.close() }
})

test('@EDITNEWS-06 图片上传中断清理已上传变体，重新上传后替换和删除草稿安全清理', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await openEditor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByPlaceholder('Write details').fill('Upload recovery')
  fixture.failAnnouncementUploadsAfter(2, 1)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => fixture.requests.some(r => r.path === '/storage/v1/object/announcement-images' && r.method === 'DELETE')).toBe(true)
  await expect.poll(() => fixture.data.fixture_announcement_objects.length).toBe(0)
  await expect(page.getByPlaceholder('Write details')).toHaveValue('Upload recovery')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('button', { name: 'Edit draft', exact: true })).toBeVisible()
  const oldNames = fixture.data.fixture_announcement_objects.map(r => String(r.name))
  expect(oldNames.length).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Edit draft', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => fixture.data.fixture_announcement_objects.some(r => oldNames.includes(String(r.name)))).toBe(false)
  await page.getByRole('button', { name: 'Delete draft', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => fixture.data.fixture_announcement_objects.length).toBe(0)
})

test('@EDITNEWS-02 @NEWS-01 纯图片公告发布后展示并保留本地缓存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await openEditor(page)
  await page.locator('input[type=file]').setInputFiles(cover)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await publish(page)
  await expect.poll(() => fixture.data.announcements.some(row => row.status === 'published' && row.cover_url && !row.body)).toBe(true)
  await page.goto('/pwa/' + fixtureStore)
  await updates(page)
  await expect(page.getByRole('img', { name: 'Announcement cover' }).first()).toBeVisible()
  const card = page.locator('.ndjc-announcement-feed-card').first()
  await expect(card.getByRole('button', { name: 'Expand announcement' })).toHaveCount(0)
  const cardBox = await card.boundingBox()
  const coverBox = await card.getByRole('button', { name: 'Announcement cover' }).boundingBox()
  expect(cardBox && coverBox && cardBox.y + cardBox.height - coverBox.y - coverBox.height).toBeCloseTo(47, 0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_published_announcements') || '')).toContain('image_')
})
