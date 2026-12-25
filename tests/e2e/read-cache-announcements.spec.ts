import { test, expect } from '@playwright/test'
import { installBusinessFixture } from './business-fixture'
import { fixtureStore } from './cloud-fixture'

test('updates keep cached content while refreshing and then display the latest announcement', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  await page.goto('/pwa/' + fixtureStore)
  const nav = page.getByRole('navigation', { name: 'Showcase navigation' })
  await nav.getByRole('button', { name: 'Updates' }).click()
  await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  await nav.getByRole('button', { name: 'Store' }).click()
  const release = fixture.holdQueryNext('GET', '/rest/v1/announcements', 'status', 'eq.published')
  const count = () => fixture.requests.filter(r => r.path === '/rest/v1/announcements' && r.query.includes('status=eq.published')).length
  const before = count()
  try {
    fixture.data.announcements.find(row => row.id === 'ann-test')!.body = 'Updated announcement body'
    await nav.getByRole('button', { name: 'Updates' }).click()
    await expect.poll(count).toBeGreaterThan(before)
    await expect(page.getByText('Test announcement body', { exact: true })).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByText('Updated announcement body', { exact: true })).toBeVisible()
})
