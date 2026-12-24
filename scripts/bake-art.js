// Regenerate the checked-in fallback artwork without changing the normal build.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  await page.route('**/art-bake', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'art-bake')
  const images = await page.evaluate(async () => (await import('/scripts/render-art.js')).renderArt())
  for (const [name, image] of Object.entries(images)) {
    if (!image.startsWith('data:image/webp;base64,')) throw Error('无法编码 WebP ' + name)
    const bytes = Buffer.from(image.split(',')[1], 'base64')
    await writeFile('public/' + name + '.webp', bytes)
    console.log(name + '.webp', bytes.length)
  }
} finally {
  await browser?.close()
  await server.close()
}
