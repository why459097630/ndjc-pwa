import { test, expect, type Page } from '@playwright/test'
import { fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

async function openUpdates(page: Page) {
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
}

test('公告列表读取失败显示重试，恢复后显示公告', async ({ context, page }) => {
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

test('通知定位读取失败后重试仍定位原公告', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  fixture.failQueryNext('GET', '/rest/v1/announcements', 'id', 'eq.ann-test')
  await page.goto('/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test')
  await expect(page.getByText('Unable to load announcements')).toBeVisible()
  await expect(page.getByText('Announcement unavailable')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await expect(page.getByText('Unable to load announcements')).toHaveCount(0)
})
