import type { Locator, Page } from '@playwright/test'

export async function selectDate(page: Page, trigger: Locator, value: string) {
  const [year, month] = value.split('-').map(Number)
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Select date' })
  await dialog.getByRole('button', { name: 'Choose month' }).click()
  const yearButton = dialog.getByRole('button', { name: 'Choose year' })
  let visibleYear = Number(await yearButton.getAttribute('data-calendar-year'))
  for (let count = 0; visibleYear !== year && count < 100; count++) {
    await dialog.getByRole('button', { name: visibleYear < year ? 'Next year' : 'Previous year' }).click()
    visibleYear = Number(await yearButton.getAttribute('data-calendar-year'))
  }
  if (visibleYear !== year) throw new Error('Date outside test navigation range')
  await dialog.getByRole('button', { name: names[month - 1], exact: true }).click()
  await dialog.getByRole('button', { name: value, exact: true }).click()
}
