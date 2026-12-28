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
    border: '#DCE3EA',
    titleText: '#0F172A',
    bodyText: '#334155'
  })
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
