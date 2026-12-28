import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const configDir = new URL('../../src/ui-packs/ui-pack-clean-neutral-web/common/', import.meta.url)
const source = await readFile(new URL('showcaseColorConfig.ts', configDir), 'utf8')
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { NDJC_UI_COLORS } = await import('data:text/javascript;base64,' + Buffer.from(javascript).toString('base64'))

test('PWA shared colors match the approved palette', () => {
  assert.deepEqual(NDJC_UI_COLORS, {
    outerBackground: '#DCE3EA',
    pageBackground: '#F1F5F9',
    cardBackground: '#FFFFFF',
    inputBackground: '#FFFFFF',
    modalBackground: '#FFFFFF',
    navigationBackground: '#F8FAFC',
    sheetBackground: '#F8FAFC',
    overlay: 'rgba(15, 23, 42, 0.32)',
    sheetBackdrop: 'rgba(15, 23, 42, 0.32)',
    sheetHandle: '#CBD5E1',
    accent: '#596BDB',
    mutedControlText: '#64748B',
    disabledText: '#94A3B8',
    border: '#DCE3EA',
    titleText: '#0F172A',
    sectionTitleText: '#596BDB',
    adminEntryIcon: '#64748B',
    sortUnselectedText: '#64748B',
    bodyText: '#334155'
  })
})

test('dialogs use the shared surface, overlay and action colors', async () => {
  const tokens = await readFile(new URL('showcaseTokens.ts', configDir), 'utf8')
  const feedback = await readFile(new URL('showcaseFeedback.tsx', configDir), 'utf8')
  assert.match(tokens, /dialogBackdropColor: NDJC_UI_COLORS\.overlay/)
  assert.match(tokens, /dialogContainerColor: NDJC_UI_COLORS\.modalBackground/)
  assert.match(tokens, /dialogBorderColor: NDJC_UI_COLORS\.border/)
  assert.match(tokens, /dialogMessageColor: NDJC_UI_COLORS\.bodyText/)
  assert.match(tokens, /dialogSecondaryActionColor: NDJC_UI_COLORS\.mutedControlText/)
  assert.match(tokens, /dialogDestructiveActionColor: NDJC_GLOBAL_UI_TOKENS\.colors\.danger/)
  assert.match(feedback, /border: `1px solid \$\{APK_CORE_UI\.dialogBorderColor\}`/)
})

test('image upload tiles use the shared surface and pressed palette', async () => {
  const media = await readFile(new URL('showcaseMedia.tsx', configDir), 'utf8')
  assert.match(media, /uploadBg: NDJC_UI_COLORS\.inputBackground/)
  assert.match(media, /uploadPressedBg: NDJC_GLOBAL_UI_TOKENS\.optionChip\.tagBackground/)
  assert.match(media, /uploadBorder: NDJC_UI_COLORS\.border/)
  assert.match(media, /uploadPressedBorder: NDJC_UI_COLORS\.accent/)
  assert.match(media, /uploadIconColor: NDJC_UI_COLORS\.accent/)
})

test('sheets, pickers and bottom navigation use the shared palette', async () => {
  const controls = await readFile(new URL('showcaseControls.tsx', configDir), 'utf8')
  const layout = await readFile(new URL('showcaseLayout.tsx', configDir), 'utf8')
  const date = await readFile(new URL('showcaseDatePicker.tsx', configDir), 'utf8')
  const time = await readFile(new URL('showcaseTimePicker.tsx', configDir), 'utf8')
  assert.match(controls, /sheetBackdropColor: NDJC_UI_COLORS\.sheetBackdrop/)
  assert.match(controls, /sheetDragHandleColor: NDJC_UI_COLORS\.sheetHandle/)
  assert.match(controls.slice(controls.indexOf('export const apkSheetSurfaceStyle'), controls.indexOf('export const apkSheetHeaderRootStyle')), /background: NDJC_UI_COLORS\.sheetBackground/)
  assert.match(layout, /bottomBarDividerColor: NDJC_UI_COLORS\.border/)
  assert.match(layout, /bottomTabActiveColor: NDJC_UI_COLORS\.accent/)
  assert.match(layout, /bottomTabInactiveColor: NDJC_UI_COLORS\.mutedControlText/)
  assert.match(date, /selected \? NDJC_UI_COLORS\.accent/)
  assert.match(time, /selected === value \? NDJC_UI_COLORS\.accent/)
  assert.match(date, /background: NDJC_UI_COLORS\.sheetBackground/)
  assert.match(time, /background: NDJC_UI_COLORS\.sheetBackground/)
})

test('shared UI tokens and page shells use the palette', async () => {
  const tokens = await readFile(new URL('showcaseTokens.ts', configDir), 'utf8')
  const layout = await readFile(new URL('showcaseLayout.tsx', configDir), 'utf8')
  const chat = await readFile(new URL('showcaseChat.tsx', configDir), 'utf8')
  assert.match(tokens, /fieldBackground: NDJC_UI_COLORS\.inputBackground/)
  assert.match(tokens, /dialogContainerColor: NDJC_UI_COLORS\.modalBackground/)
  assert.match(layout, /pageBg: NDJC_UI_COLORS\.pageBackground/)
  assert.match(layout, /outerBg: NDJC_UI_COLORS\.outerBackground/)
  assert.match(layout, /background: APK_SHELL_UI\.outerBg/)
  assert.match(layout, /background: APK_SHELL_UI\.pageBg/)
  assert.match(chat, /pageBg: NDJC_UI_COLORS\.pageBackground/)
})

test('section headings use the section color without changing page titles', async () => {
  const edit = await readFile(new URL('showcaseEditItem.tsx', configDir), 'utf8')
  const admin = await readFile(new URL('showcaseAdmin.tsx', configDir), 'utf8')
  const typography = await readFile(new URL('showcaseTypography.tsx', configDir), 'utf8')
  assert.match(edit.slice(edit.indexOf('export function EditItemSectionTitle('), edit.indexOf('export function EditItemBodySmallText(')), /color: NDJC_UI_COLORS\.sectionTitleText/)
  assert.match(admin.slice(admin.indexOf('export function AdminSectionLabel('), admin.indexOf('export function AdminBodySmallText(')), /color: NDJC_UI_COLORS\.sectionTitleText/)
  assert.match(typography, /color: NDJC_UI_COLORS\.titleText/)
})

test('admin entry icons use slate and retain the disabled color', async () => {
  const admin = await readFile(new URL('showcaseAdmin.tsx', configDir), 'utf8')
  const entry = admin.slice(admin.indexOf('export function NdjcAdminEntryButton('), admin.indexOf('export const APK_ADMIN_UI'))
  assert.match(entry, /iconDisabled\s*:\s*NDJC_UI_COLORS\.adminEntryIcon/)
})

test('segmented sorting uses the shared palette', async () => {
  const navigation = await readFile(new URL('showcaseHomeNavigation.tsx', configDir), 'utf8')
  assert.match(navigation, /--ndjc-sort-selected-bg/)
  assert.match(navigation, /NDJC_UI_COLORS\.sortUnselectedText/)
  assert.match(navigation, /NDJC_UI_COLORS\.border/)
})

test('select fields and their menus use the shared palette', async () => {
  const controls = await readFile(new URL('showcaseControls.tsx', configDir), 'utf8')
  const select = controls.slice(controls.indexOf('export function NdjcSelectField('), controls.indexOf('export function NdjcPasswordVisibilityToggle('))
  assert.match(select, /borderColor: NDJC_UI_COLORS\.border/)
  assert.match(select, /background: NDJC_UI_COLORS\.sheetBackground/)
  assert.match(select, /NDJC_GLOBAL_UI_TOKENS\.optionChip\.tagBackground/)
  assert.match(select, /NDJC_GLOBAL_UI_TOKENS\.optionChip\.tagText/)
  assert.match(select, /NDJC_UI_COLORS\.pageBackground/)
  assert.match(select, /NDJC_UI_COLORS\.disabledText/)
  assert.match(select, /NDJC_UI_COLORS\.mutedControlText/)
  assert.match(select, /NDJC_UI_COLORS\.accent/)
})
