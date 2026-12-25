import { test, expect } from '@playwright/test'
import { defaultGuestId, fixtureStore } from './cloud-fixture'
import { installBusinessFixture } from './business-fixture'

test('顾客预约先显示本身份缓存，云端返回后更新其他身份不可见', async ({ context, page }) => {
  const fixture = await installBusinessFixture(context)
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  await context.addInitScript(({ store, client, date }) => {
    const booking = {
      id: 'cached-booking', storeId: store, clientId: client, customerName: 'Guest',
      customerContact: '', serviceTitle: 'Cached haircut', preferredDate: date,
      preferredTime: '10:00', note: '', status: 'pending', createdAt: Date.now()
    }
    const key = (scope: string) => 'ndjc_scoped_appointments_v1_' + encodeURIComponent(store) + '_' + encodeURIComponent(scope)
    if (!localStorage.getItem(key('client:' + client))) {
      localStorage.setItem(key('client:' + client), JSON.stringify([booking]))
      localStorage.setItem(key('merchant:other'), JSON.stringify([{ ...booking, serviceTitle: 'Private booking' }]))
    }
  }, { store: fixtureStore, client: defaultGuestId, date })
  await page.goto('/pwa/' + fixtureStore)
  await expect(page.getByText('Test Haircut', { exact: true })).toBeVisible()
  const release = fixture.holdNext('POST', '/rest/v1/rpc/ndjc_appointment_list_page')
  const before = fixture.requests.length
  try {
    await page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Bookings' }).click()
    await expect.poll(() => fixture.requests.slice(before).some(request =>
      request.path === '/rest/v1/rpc/ndjc_appointment_list_page')).toBeTruthy()
    await expect(page.getByText('Cached haircut', { exact: true })).toBeVisible()
    await expect(page.getByText('Private booking', { exact: true })).toHaveCount(0)
  } finally { release() }
  await expect(page.getByText('Cached haircut', { exact: true })).toHaveCount(0)
})
