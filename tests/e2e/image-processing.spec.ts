import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

test('browser encodes source once per distinct size and preserves logo transparency', async ({ page }) => {
  const source = readFileSync('src/features/feature-showcase-web/view-model/showcaseImageProcessing.ts', 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
    .outputText.replace(/^export /gm, '')
  await page.setContent('<main>Image processing test</main>')
  await page.addScriptTag({ content: js + '\nObject.assign(window, { prepareShowcaseImageVariants });' })
  const result = await page.evaluate(async () => {
    const prepare = (window as unknown as {
      prepareShowcaseImageVariants: typeof import('../../src/features/feature-showcase-web/view-model/showcaseImageProcessing').prepareShowcaseImageVariants
    }).prepareShowcaseImageVariants
    const canvas = document.createElement('canvas')
    canvas.width = 120
    canvas.height = 80
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 30, 30)
    const source = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!), 'image/png'))
    const specs = [
      { name: 'original' as const, maxLongEdge: 100, jpegQuality: 0.9 },
      { name: 'large' as const, maxLongEdge: 100, jpegQuality: 0.9 },
      { name: 'thumb' as const, maxLongEdge: 40, jpegQuality: 0.8 }
    ]
    const logo = await prepare(source, specs, true)
    const photo = await prepare(source, specs)
    async function sample(blob: Blob) {
      const image = await createImageBitmap(blob)
      const out = document.createElement('canvas')
      out.width = image.width
      out.height = image.height
      const c = out.getContext('2d')!
      c.drawImage(image, 0, 0)
      const pixel = [...c.getImageData(out.width - 1, out.height - 1, 1, 1).data]
      image.close()
      return { width: out.width, height: out.height, pixel, type: blob.type }
    }
    return {
      reused: logo.get('original') === logo.get('large'),
      logo: await sample(logo.get('large')!),
      photo: await sample(photo.get('thumb')!)
    }
  })
  expect(result.reused).toBe(true)
  expect(result.logo).toMatchObject({ width: 100, height: 67, type: 'image/png', pixel: [0, 0, 0, 0] })
  expect(result.photo).toMatchObject({ width: 40, height: 27, type: 'image/jpeg' })
  expect(result.photo.pixel.slice(0, 3).every(v => v > 245)).toBe(true)
})
