import { test, expect, type Page } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

const pushUrl = '/pwa/' + fixtureStore + '?push_type=announcement&store_id=' + fixtureStore + '&announcement_id=ann-test'

async function primeAnnouncements(page: Page, fixture: Awaited<ReturnType<typeof installBusinessFixture>>) {
  fixture.data.announcements.find(row => row.id === 'ann-test')!.updated_at = new Date().toISOString()
  await page.goto('/pwa/' + fixtureStore)
  await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Updates' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_published_announcements') || ''))
    .toContain('Test announcement body')
}

test('push opens the cached announcement before the target request finishes', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await primeAnnouncements(page, fixture)
  const release = fixture.holdQueryNext('GET', '/rest/v1/announcements', 'id', 'eq.ann-test')
  const targetRequests = () => fixture.requests.filter(r => r.path === '/rest/v1/announcements' && r.query.includes('id=eq.ann-test')).length
  try {
    await page.goto(pushUrl, { waitUntil: 'domcontentloaded' })
    await expect.poll(targetRequests).toBeGreaterThan(0)
    await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
    fixture.data.announcements.find(row => row.id === 'ann-test')!.body = 'Refreshed pushed announcement'
  } finally {
    release()
  }
  await expect(page.getByText('Refreshed pushed announcement', { exact: true })).toBeVisible()
})

test('a deleted pushed announcement is removed from the cache after validation', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await primeAnnouncements(page, fixture)
  const release = fixture.holdQueryNext('GET', '/rest/v1/announcements', 'id', 'eq.ann-test')
  try {
    await page.goto(pushUrl, { waitUntil: 'domcontentloaded' })
    await expect.poll(() => fixture.requests.filter(r => r.path === '/rest/v1/announcements' && r.query.includes('id=eq.ann-test')).length).toBeGreaterThan(0)
    await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
    fixture.data.announcements.splice(0, fixture.data.announcements.length)
  } finally {
    release()
  }
  await expect(page.getByText('Announcement unavailable', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ndjc_showcase_models_published_announcements') || ''))
    .not.toContain('Test announcement body')
})

test('a failed target refresh keeps the cached announcement and can be retried', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await primeAnnouncements(page, fixture)
  fixture.failQueryNext('GET', '/rest/v1/announcements', 'id', 'eq.ann-test')
  await page.goto(pushUrl, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Unable to load announcements')).toBeVisible()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  fixture.data.announcements.find(row => row.id === 'ann-test')!.body = 'Retried pushed announcement'
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Retried pushed announcement', { exact: true })).toBeVisible()
})
