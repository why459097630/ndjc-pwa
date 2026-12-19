import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture, signIn } from './business-fixture'

async function openPublisher(page: Page) {
  await page.goto('/pwa/' + fixtureStore)
  await signIn(page)
  await page.getByRole('button', { name: /^Announcements/ }).click()
  await page.getByRole('button', { name: 'New', exact: true }).click()
}

test('没有封面时不能发布活动 @EDITNEWS-02', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPublisher(page)
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled()
  expect(f.requests.filter((r) => r.path === '/rest/v1/rpc/ndjc_publish_announcement')).toHaveLength(0)
})

test('发布活动后顾客可查看内容 @EDITNEWS-01', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await openPublisher(page)
  await page.locator('input[type=file]').setInputFiles({
    name: 'cover.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
  })
  await page.getByPlaceholder('Write details').fill('New test announcement')
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => f.data.announcements.filter((r) => r.body === 'New test announcement' && r.status === 'published').length).toBe(1)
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
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByPlaceholder('Write details')).toHaveValue('Draft before edit')
  await page.getByPlaceholder('Write details').fill('Draft after edit')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect.poll(() => f.data.announcements.some((r) => r.body === 'Draft after edit' && r.status === 'draft')).toBeTruthy()
})
