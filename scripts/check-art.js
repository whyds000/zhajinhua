// Verify the built client, real GLB, offline fallback and crowded nameplates.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { createApp } from '../server/index.js'

const output = 'assets/3d-stage3/'
const photos = process.argv.includes('--screenshots')
const app = await createApp({ path: ':memory:' })
const desktop = { width: 1366, height: 768 }
const errors = []
let browser
let url
const settle = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
async function shot(page, file) {
  if (photos) await page.screenshot({ path: output + file + '.jpg', quality: 94 })
}
function disableWebGL() {
  const get = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    return type === 'webgl2' ? null : get.call(this, type, ...args)
  }
}
async function open(flat = false) {
  const page = await browser.newPage({ viewport: desktop, hasTouch: true })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 100)))
  await page.addInitScript(() => {
    localStorage.setItem(
      'zodiac.settings.1',
      JSON.stringify({ motion: false, sound: false, count: 12, hero: 4 }),
    )
  })
  if (flat) await page.addInitScript(disableWebGL)
  return page
}
async function checkLayout(page) {
  await settle(page)
  const conflicts = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.plate,.hand,#pot,#net-bar,#table-state,.action')]
    const label = (el) => el.dataset.seat ?? (el.id || el.className)
    const problems = []
    const area = document.querySelector('.table-area').getBoundingClientRect()
    for (const [i, el] of nodes.entries()) {
      const r = el.getBoundingClientRect()
      if (!r.width) continue
      if (
        el.matches('.plate') &&
        (r.left < area.left - 1 || r.right > area.right + 1 || r.bottom > area.bottom + 1)
      )
        problems.push(['出界', label(el)])
      for (const other of nodes.slice(i + 1)) {
        const b = other.getBoundingClientRect()
        if (b.width && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom)
          problems.push([label(el), label(other)])
      }
    }
    return problems
  })
  assert.deepEqual(conflicts, [], JSON.stringify([page.viewportSize(), conflicts]))
}
async function checkSeats() {
  const page = await open()
  const requests = []
  page.on('response', (r) => {
    if (r.url().endsWith('.glb')) requests.push(r)
  })
  await page.goto(url + '?solo', { waitUntil: 'networkidle' })
  await page.waitForSelector('#game.depth')
  assert.deepEqual(await requests[0].body(), await readFile('assets/chenlong/Chenlong.glb'))
  const crops = []
  // In solo play choosing a different hero swaps the dragon into that hero's seat.
  const order = await page.locator('.seat .name').allTextContents()
  await page.click('#pick')
  const names = await page.locator('[data-animal]').allTextContents()
  await shot(page, 'picker')
  for (const [i, name] of order.entries()) {
    if (i) await page.click('#pick')
    await page.click('[data-animal="' + names.indexOf(name.slice(0, 2)) + '"]')
    await page.click('[data-cmd="save"]')
    await checkLayout(page)
    const plate = page.locator('[data-seat="' + i + '"]')
    assert.match(await plate.innerText(), /辰龙/)
    if (!i) {
      await page.click('.mine [data-card="1"]')
      await settle(page)
      await shot(page, 'table')
    }
    if (photos) {
      const { x, y, width } = await plate.boundingBox()
      const clip = {
        x: Math.max(0, Math.min(desktop.width - 270, Math.round(x + width / 2 - 135))),
        y: Math.max(0, Math.round(y - 185)),
        width: 270,
        height: 242,
      }
      crops.push((await page.screenshot({ clip })).toString('base64'))
    }
  }
  assert.equal(requests.length, 1)
  if (photos) {
    const sheet = await page.evaluate(async (crops) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1080
      canvas.height = 726
      const c = canvas.getContext('2d')
      for (const [i, src] of crops.entries()) {
        const image = new Image()
        image.src = 'data:image/png;base64,' + src
        await image.decode()
        c.drawImage(image, (i % 4) * 270, Math.floor(i / 4) * 242)
      }
      return canvas.toDataURL('image/jpeg', 0.94)
    }, crops)
    await writeFile(output + 'seats.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
  }
  await page.close()
}
async function checkFallback() {
  const page = await open(true)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('dist/生肖炸金花.html').href)
  await page.waitForSelector('#game.fallback .self .sprite.chenlong')
  for (const selector of ['.scenery', '.table-shadow', '.sprite.chenlong', '.sprite:not(.chenlong)']) {
    const width = await page
      .locator(selector)
      .first()
      .evaluate(async (el) => {
        const image = new Image()
        image.src = getComputedStyle(el).backgroundImage.slice(5, -2)
        await image.decode()
        return image.width
      })
    assert.ok(width >= 256)
  }
  await page.click('.look')
  await shot(page, 'fallback')
  await page.click('#pick')
  await page.waitForSelector('#model .portrait.chenlong')
  await page.click('[data-animal="3"]')
  await page.waitForSelector('#model .portrait:not(.chenlong)')
  await page.close()
}
async function crowded() {
  const host = await open(),
    guest = await open()
  for (const [p, name] of [
    [host, '月下听风茶楼老掌柜甲'],
    [guest, 'WWWWWWWWWW'],
  ]) {
    await p.goto(url)
    await p.fill('#nickname', name)
    await p.click('[data-net="join"]')
    if (p === host) {
      await p.fill('#initial', '1000000000')
      await p.fill('#stake-limit', '1000000000')
      await p.fill('#bots', '11')
      await p.click('[data-net="begin"]')
    }
  }
  await guest.waitForSelector('#net-bar')
  await host.click('#actions [data-net="deal"]')
  await guest.waitForSelector('.action.fold:enabled')
  assert.equal(await guest.locator('.plate').count(), 12)
  await guest.click('.look')
  await guest.waitForSelector('.mine.revealed')
  for (const flat of [false, true]) {
    if (flat) {
      await guest.addInitScript(disableWebGL)
      await guest.reload()
      await guest.waitForSelector('.fallback .mine.revealed')
    }
    for (const [width, height, safe = 0, bottom = 0] of [
      [568, 320],
      [667, 375],
      [667, 375, 44, 18],
      [844, 390, 47, 21],
      [932, 430],
      [1024, 768],
      [1366, 768],
    ]) {
      await guest.setViewportSize({ width, height })
      await guest.evaluate(
        ([left, bottom]) => {
          for (const [edge, px] of Object.entries({ left, right: left, bottom }))
            document.documentElement.style.setProperty('--safe-' + edge, px + 'px')
        },
        [safe, bottom],
      )
      await checkLayout(guest)
      if (width === 844) await shot(guest, flat ? 'online-static' : 'online')
    }
  }
}
try {
  if (photos) await mkdir(output, { recursive: true })
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  url = 'http://127.0.0.1:' + app.http.address().port + '/'
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  })
  await checkSeats()
  await checkFallback()
  await crowded()
  assert.deepEqual(errors, [])
  console.log('Chrome', browser.version(), '辰龙逐席、模型复用、断网静态贴图、横屏名牌与手牌检查通过')
} finally {
  await browser?.close()
  if (app.http.listening) await app.close()
}
