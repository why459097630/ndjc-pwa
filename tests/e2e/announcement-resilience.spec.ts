import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

async function openUpdates(page: Page) {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
}

test('@NEWS-01 公告列表读取失败显示重试，恢复后显示公告', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  fixture.failQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published')
  await openUpdates(page)
  await expect(page.getByText('Unable to load announcements')).toBeVisible()
  await expect(page.getByText('No updates yet')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await expect(page.getByText('Unable to load announcements')).toHaveCount(0)
})

test('@NEWS-04 @NEWS-05 通知定位读取失败后重试仍定位原公告', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.failQueryNext('GET', '/rest/v1/announcements', 'id', 'eq.ann-test')
  await page.goto('/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test')
  await expect(page.getByText('Unable to load announcements')).toBeVisible()
  await expect(page.getByText('Announcement unavailable')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await expect(page.getByText('Unable to load announcements')).toHaveCount(0)
})

test('@NEWS-01 成功返回空列表后清除旧公告缓存', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await openUpdates(page)
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  fixture.data.announcements.splice(0, fixture.data.announcements.length)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  await openUpdates(page)
  await expect(page.getByText('No updates yet')).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_published_announcements') || '')).not.toContain('Test announcement body')
  await page.reload()
  await openUpdates(page)
  await expect(page.getByText('No updates yet')).toBeVisible()
})

test('@NEWS-03 较早的列表请求晚返回时不能覆盖新结果', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const original = { ...fixture.data.announcements.find(row => row.id === 'ann-test')! }
  const release = fixture.holdQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published')
  const count = () => fixture.requests.filter(r => r.path === '/rest/v1/announcements' && r.query.includes('status=eq.published')).length
  const before = count()
  await openUpdates(page)
  await expect.poll(count).toBeGreaterThan(before)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()
  const current = fixture.data.announcements.find(row => row.id === 'ann-test')!
  current.body = 'Newer announcement body'
  await openUpdates(page)
  await expect(page.getByText('Newer announcement body', { exact: true })).toBeVisible()
  const response = page.waitForResponse(r => r.url().includes('/rest/v1/announcements'))
  fixture.respondNext('GET', '/rest/v1/announcements', 200, [original])
  release()
  await response
  await expect(page.getByText('Newer announcement body', { exact: true })).toBeVisible()
  await expect(page.getByText('Test announcement body', { exact: true })).toHaveCount(0)
})
