import type { Locator, Page } from '@playwright/test'

export async function selectTime(page: Page, trigger: Locator, value: string) {
  const [hour, minute] = value.split(':')
  await trigger.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('group', { name: 'Hours' }).getByRole('button', { name: hour, exact: true }).click()
  await dialog.getByRole('group', { name: 'Minutes' }).getByRole('button', { name: minute, exact: true }).click()
  await dialog.getByRole('button', { name: 'Done', exact: true }).click()
}
