import { test, expect, type Page } from '@playwright/test'
import { installBusinessFixture, signIn, otherStore } from './business-fixture'
import { fixtureOrigin, fixtureStore } from './cloud-fixture'

const image = {
  name: 'profile.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a8cAAAAASUVORK5CYII=', 'base64')
}
const profilePath = '/rest/v1/store_profiles'
const storeUrl = 'http://127.0.0.1:3100/pwa/' + fixtureStore
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click()
async function edit(page: Page) {
  await page.goto(storeUrl)
  await signIn(page)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await expect(page.getByPlaceholder('Enter store title')).toBeVisible()
}
const profile = (data: Record<string, Record<string, unknown>[]>) => data.store_profiles.find(r => r.store_id === fixtureStore)!
const writes = (requests: { method: string; path: string }[]) =>
  requests.filter(r => r.path === profilePath && ['POST', 'PATCH'].includes(r.method))
const publicView = (page: Page) => page.getByRole('navigation', { name: 'Showcase navigation' }).getByRole('button', { name: 'Store' }).click()

test('01 保存失败后放弃，恢复网络不再写入', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  f.failAlways('PATCH', profilePath)
  await page.getByPlaceholder('Enter store title').fill('Discarded change')
  await save(page)
  await expect(page.getByText(/Cloud save failed/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  f.clearFailure('PATCH', profilePath)
  await page.waitForTimeout(2000)
  expect(writes(f.requests)).toHaveLength(1)
  expect(profile(f.data).title).toBe('Test Studio')
})

test('02 图片上传失败后重试，只保存远端地址', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.locator('input[type=file]').first().setInputFiles(image)
  f.failNext('PUT', '/storage/v1/object/*')
  await save(page)
  await expect(page.getByText(/Cloud save failed/).first()).toBeVisible()
  expect(writes(f.requests)).toHaveLength(0)
  await save(page)
  await expect.poll(() => String(profile(f.data).logo_url)).toMatch(/^https:\/\//)
  const row = profile(f.data)
  expect(JSON.stringify([row.logo_url, row.logo_image_variants, row.cover_url])).not.toMatch(/blob:|data:image\//)
})

test('03 云端返回零行显示失败且保留草稿', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  f.respondNext('PATCH', profilePath, 200, [])
  await page.getByPlaceholder('Enter store title').fill('Unsaved title')
  await save(page)
  await expect(page.getByText(/Store profile changed or is no longer writable/).first()).toBeVisible()
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Unsaved title')
  expect(profile(f.data).title).toBe('Test Studio')
})

test('04 另一设备清空服务联系方式和图片，本机刷新不恢复缓存', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const oldImage = fixtureOrigin + '/storage/v1/object/public/store-images/' + fixtureStore + '/logo/old.jpg'
  Object.assign(profile(f.data), { services_json: ['Hair'], extra_contacts_json: [{ id: 'c1', name: 'Phone', value: '123' }],
    logo_url: oldImage, cover_url: oldImage })
  const other = await browser.newContext()
  await installBusinessFixture(other, { sharedData: f.data })
  const second = await other.newPage()
  try {
    await page.goto(storeUrl)
    await publicView(page)
    await expect(page.getByText('Hair', { exact: true }).first()).toBeVisible()
    await edit(second)
    await second.locator('.ndjc-store-service-editor-row').getByRole('button', { name: 'Remove' }).click()
    await second.locator('.ndjc-store-extra-contact-editor-row').getByRole('button', { name: 'Remove' }).click()
    await second.locator('.ndjc-store-profile-logo-picker').getByRole('button', { name: 'Remove image' }).click()
    await second.locator('.ndjc-store-profile-cover-picker').getByRole('button', { name: 'Remove image' }).click()
    await save(second)
    await expect.poll(() => profile(f.data).logo_url).toBe('')
    expect(profile(f.data).services_json).toEqual([])
    expect(profile(f.data).extra_contacts_json).toEqual([])
    await page.reload()
    await publicView(page)
    await expect(page.getByText('Hair', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Preview store logo' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Copy Phone' })).toHaveCount(0)
  } finally { await other.close() }
})

test('05 双端同时编辑时拒绝旧版本并保留草稿', async ({ browser, context, page }) => {
  const f = await installBusinessFixture(context)
  const other = await browser.newContext()
  await installBusinessFixture(other, { sharedData: f.data })
  const second = await other.newPage()
  try {
    await Promise.all([edit(page), edit(second)])
    await page.getByPlaceholder('Enter store title').fill('First title')
    await second.getByPlaceholder('Enter short subtitle').fill('Second subtitle')
    await save(page)
    await expect.poll(() => profile(f.data).title).toBe('First title')
    await save(second)
    await expect(second.getByText(/Store profile changed or is no longer writable/).first()).toBeVisible()
    await expect(second.getByPlaceholder('Enter short subtitle')).toHaveValue('Second subtitle')
    expect(profile(f.data).title).toBe('First title')
    expect(profile(f.data).subtitle).toBe('Test services')
  } finally { await other.close() }
})

test('06 仅修改图片后离开会确认放弃', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.locator('input[type=file]').first().setInputFiles(image)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stay', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  expect(writes(f.requests)).toHaveLength(0)
})

test('07 保存期间锁定输入，完成后可继续编辑', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.getByPlaceholder('Enter store title').fill('Saved title')
  const release = f.holdNext('PATCH', profilePath)
  try {
    await save(page)
    await expect.poll(() => writes(f.requests).length).toBe(1)
    await expect.poll(() => page.locator('input[placeholder="Enter store title"]').evaluate(el => Boolean(el.closest('[inert]')))).toBe(true)
    expect(profile(f.data).title).toBe('Test Studio')
  } finally { release() }
  await expect.poll(() => profile(f.data).title).toBe('Saved title')
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Saved title')
  await page.getByPlaceholder('Enter store title').fill('Next draft')
  await save(page)
  await expect.poll(() => profile(f.data).title).toBe('Next draft')
})

test('08 未添加服务或联系方式时提示处理', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.getByPlaceholder('Enter service name').fill('Consultation')
  await save(page)
  await expect(page.getByText('Add or clear the new service before saving.')).toBeVisible()
  expect(writes(f.requests)).toHaveLength(0)
  await page.locator('.ndjc-store-service-new-row').getByRole('button', { name: 'Add' }).click()
  await page.getByPlaceholder('Contact name').fill('Phone')
  await page.getByPlaceholder('Phone, email, or link').fill('123')
  await save(page)
  await expect(page.getByText('Add or clear the new contact before saving.')).toBeVisible()
  expect(writes(f.requests)).toHaveLength(0)
  await page.locator('.ndjc-store-extra-contact-new-row').getByRole('button', { name: 'Add' }).click()
  await save(page)
  await expect.poll(() => profile(f.data).services_json).toEqual(['Consultation'])
  expect(profile(f.data).extra_contacts_json).toEqual([expect.objectContaining({ name: 'Phone', value: '123' })])
})

test('09 只有地址时打开地图搜索', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await page.addInitScript(() => { window.open = url => { (window as unknown as { opened: string }).opened = String(url); return null } })
  await edit(page)
  await page.getByPlaceholder('Enter store address').fill('25 Main Street')
  await page.getByPlaceholder('Paste map URL').fill('')
  await save(page)
  await expect.poll(() => profile(f.data).address).toBe('25 Main Street')
  await page.goto(storeUrl)
  await publicView(page)
  await page.getByRole('button', { name: /Address.*25 Main Street/ }).click()
  expect(await page.evaluate(() => (window as unknown as { opened: string }).opened))
    .toBe('https://www.google.com/maps/search/?api=1&query=25%20Main%20Street')
})

test('10 无效地图链接拒绝保存', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  for (const url of ['https://', 'javascript:alert(1)', '/relative']) {
    await page.getByPlaceholder('Paste map URL').fill(url)
    await save(page)
    await expect(page.getByText('Enter a valid http or https map URL.').first()).toBeVisible()
  }
  expect(writes(f.requests)).toHaveLength(0)
})

test('11 修改默认文字保留其他语言', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(profile(f.data), { title_i18n: { default: 'Test Studio', zh: '测试工作室' },
    description_i18n: { default: 'About', zh: '介绍' } })
  await edit(page)
  await page.getByPlaceholder('Enter store title').fill('New Studio')
  await save(page)
  await expect.poll(() => profile(f.data).title).toBe('New Studio')
  expect(profile(f.data).title_i18n).toEqual({ default: 'New Studio', zh: '测试工作室' })
  expect((profile(f.data).description_i18n as Record<string, unknown>).zh).toBe('介绍')
})

test('12 替换删除图片清理旧对象并保留新引用', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const names = [fixtureStore + '/logo/old.jpg', fixtureStore + '/cover/old.jpg']
  const urls = names.map(n => fixtureOrigin + '/storage/v1/object/public/store-images/' + n)
  f.data.fixture_store_objects.push(...names.map(name => ({ name })))
  Object.assign(profile(f.data), { logo_url: urls[0], cover_url: urls[1] })
  await edit(page)
  await page.locator('input[type=file]').first().setInputFiles(image)
  await page.locator('.ndjc-store-profile-cover-picker').getByRole('button', { name: 'Remove image' }).click()
  await save(page)
  await expect.poll(() => profile(f.data).cover_url).toBe('')
  await expect.poll(() => f.data.fixture_store_objects.filter(r => names.includes(String(r.name))).length).toBe(0)
  const newLogo = String(profile(f.data).logo_url)
  expect(newLogo).not.toBe(urls[0])
  expect(f.data.fixture_store_objects.some(r => newLogo.endsWith(String(r.name)))).toBeTruthy()
})

test('13 刷新失败保留未保存的文字服务和图片', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.getByPlaceholder('Enter store title').fill('Draft title')
  await page.getByPlaceholder('Enter service name').fill('Draft service')
  await page.locator('.ndjc-store-service-new-row').getByRole('button', { name: 'Add' }).click()
  await page.locator('input[type=file]').first().setInputFiles(image)
  f.failAlways('GET', profilePath)
  await page.getByRole('button', { name: 'Refresh profile' }).click()
  await expect(page.getByText('Profile refresh failed. Your draft is unchanged.')).toBeVisible()
  await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Draft title')
  await expect(page.locator('.ndjc-store-service-editor-row').getByRole('textbox')).toHaveValue('Draft service')
  await expect(page.locator('.ndjc-store-profile-logo-picker').getByRole('button', { name: 'Remove image' })).toBeVisible()
  expect(writes(f.requests)).toHaveLength(0)
})

async function captureMerchantToken(page: Page, context: import('@playwright/test').BrowserContext) {
  let token = ''
  await context.route('**/rest/v1/store_memberships?**', async route => {
    const auth = route.request().headers()['authorization'] || ''
    if (auth.startsWith('Bearer ')) token = auth
    await route.fallback()
  })
  await page.goto(storeUrl)
  await signIn(page)
  await expect.poll(() => token).toMatch(/^Bearer /)
  return token
}

test('14 商户隔离保护私有管理数据和写入', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const token = await captureMerchantToken(page, context)
  const result = await page.evaluate(async ({ origin, token, own, other, path }) => {
    const headers = { authorization: token, apikey: 'ndjc-test-anon', 'x-ndjc-store-id': own }
    const read = await fetch(origin + '/rest/v1/store_memberships?store_id=eq.' + other, { headers })
    const write = await fetch(origin + path, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ store_id: other, title: 'Forbidden' }) })
    return { rows: await read.json(), status: write.status }
  }, { origin: fixtureOrigin, token, own: fixtureStore, other: otherStore, path: profilePath })
  expect(result.rows).toEqual([])
  expect(result.status).toBe(403)
  expect(f.data.store_profiles.find(r => r.store_id === otherStore)?.title).toBe('Other Studio')
})

test('15 到期只读限制编辑入口和云端写入', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  Object.assign(f.data.stores.find(r => r.store_id === fixtureStore)!, { service_status: 'read_only',
    is_write_allowed: false, service_end_at: '2025-01-01T00:00:00Z' })
  const token = await captureMerchantToken(page, context)
  await page.getByRole('button', { name: /^Store settings/ }).click()
  await expect(page.getByPlaceholder('Enter store title')).toHaveCount(0)
  const status = await page.evaluate(async ({ origin, token, own, path }) => {
    const response = await fetch(origin + path + '?store_id=eq.' + own, {
      method: 'PATCH', headers: { authorization: token, apikey: 'ndjc-test-anon',
        'x-ndjc-store-id': own, 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Forbidden' })
    })
    return response.status
  }, { origin: fixtureOrigin, token, own: fixtureStore, path: profilePath })
  expect(status).toBe(403)
  expect(profile(f.data).title).toBe('Test Studio')
})

test.describe('资料编辑语言隔离', () => {
  test.use({ locale: 'zh-CN' })

  test('中文浏览器编辑默认文本时保留各语言翻译', async ({ context, page }) => {
    const f = await installBusinessFixture(context)
    Object.assign(profile(f.data), {
      title: 'Default Studio', title_i18n: { default: 'Default Studio', zh: '中文工作室' },
      address: 'Main Street', address_i18n: { default: 'Main Street', zh: '主街' }
    })
    await edit(page)
    await expect(page.getByPlaceholder('Enter store title')).toHaveValue('Default Studio')
    await expect(page.getByPlaceholder('Enter store address')).toHaveValue('Main Street')
    await page.getByPlaceholder('Enter store title').fill('New Default Studio')
    await save(page)
    await expect.poll(() => profile(f.data).title).toBe('New Default Studio')
    expect(profile(f.data).title_i18n).toEqual({ default: 'New Default Studio', zh: '中文工作室' })
    expect(profile(f.data).address_i18n).toEqual({ default: 'Main Street', zh: '主街' })
    await page.goto(storeUrl)
    await publicView(page)
    await expect(page.getByText('中文工作室', { exact: true }).first()).toBeVisible()
  })
})

test('修改文字保留现有图片变体', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  const logo = fixtureOrigin + '/storage/v1/object/public/store-images/' + fixtureStore + '/logo/original.jpg'
  const thumb = fixtureOrigin + '/storage/v1/object/public/store-images/' + fixtureStore + '/logo/thumb.jpg'
  const cover = fixtureOrigin + '/storage/v1/object/public/store-images/' + fixtureStore + '/cover/original.jpg'
  const coverThumb = fixtureOrigin + '/storage/v1/object/public/store-images/' + fixtureStore + '/cover/thumb.jpg'
  Object.assign(profile(f.data), { logo_url: logo, cover_url: cover,
    logo_image_variants: { originalUrl: logo, thumbUrl: thumb },
    cover_image_variants: { originalUrl: cover, thumbUrl: coverThumb } })
  await edit(page)
  await page.getByPlaceholder('Enter store title').fill('Changed title')
  await save(page)
  await expect.poll(() => profile(f.data).title).toBe('Changed title')
  expect((profile(f.data).logo_image_variants as Record<string, unknown>).thumbUrl).toBe(thumb)
  expect((profile(f.data).cover_image_variants as Record<string, unknown>).thumbUrl).toBe(coverThumb)
  expect(f.requests.filter(r => r.method === 'DELETE' && r.path === '/storage/v1/object/store-images')).toHaveLength(0)
})


test('清空副标题后继续编辑不会恢复默认文案', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  await edit(page)
  await page.getByPlaceholder('Enter short subtitle').fill('')
  await save(page)
  await expect.poll(() => profile(f.data).subtitle).toBe('')
  await expect(page.getByPlaceholder('Enter short subtitle')).toHaveValue('')
  await page.getByPlaceholder('Enter store title').fill('Second title')
  await save(page)
  await expect.poll(() => profile(f.data).title).toBe('Second title')
  expect(profile(f.data).subtitle).toBe('')
})

test('隐私政策入口不受商家地图链接影响', async ({ context, page }) => {
  const f = await installBusinessFixture(context)
  profile(f.data).map_url = 'https://maps.example.test/studio'
  await page.addInitScript(() => {
    window.open = url => { (window as unknown as { opened: string }).opened = String(url); return null }
  })
  await page.goto(storeUrl)
  await publicView(page)
  await page.getByRole('button', { name: 'Open Privacy Policy' }).click()
  expect(await page.evaluate(() => (window as unknown as { opened: string }).opened))
    .toBe('/privacy/' + fixtureStore)
  await page.getByRole('button', { name: /Address.*10 Test Street/ }).click()
  expect(await page.evaluate(() => (window as unknown as { opened: string }).opened))
    .toBe('https://maps.example.test/studio')
})
