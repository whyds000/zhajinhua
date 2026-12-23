// Exercise the built, self-contained WebGL table with no network or neighbouring assets.
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const dir = await mkdtemp(join(tmpdir(), 'zodiac-3d-'))
const file = join(dir, '生肖炸金花.html')
const errors = []
const mobile = { width: 844, height: 390 }
let browser
async function rotate(page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('#rotate[open]')
  assert.match(await page.innerText('#rotate'), /已暂停/)
  await page.keyboard.press('Escape')
  await page.touchscreen.tap(180, 200)
  assert.ok(await page.evaluate(() => document.elementFromPoint(180, 200).closest('#rotate') !== null))
}
async function restore(page) {
  await page.setViewportSize(mobile)
  await page.waitForSelector('#rotate', { state: 'hidden' })
}
async function inspectLayout(page) {
  await page.waitForFunction(() => document.querySelector('.mine')?.style.width)
  const problems = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
    const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const labels = [...document.querySelectorAll('.plate')].map((el) => el.getBoundingClientRect())
    const cards = rect('.mine')
    const problems = []
    labels.forEach((r, i) => {
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom >= rect('#actions').top)
        problems.push('名牌出界 ' + i)
      if (labels.some((s, j) => i < j && intersects(r, s))) problems.push('名牌重叠 ' + i)
      if (intersects(cards, r)) problems.push('名牌挡牌 ' + i)
    })
    if (cards.top < innerHeight / 2 || intersects(cards, rect('#actions')) || intersects(cards, rect('#pot')))
      problems.push('手牌位置')
    if (cards.width < 44 || cards.height < 44 || rect('.call').height < 44) problems.push('点击范围')
    return problems
  })
  assert.deepEqual(problems, [], JSON.stringify(page.viewportSize()) + JSON.stringify(problems))
}
// Check the actual red backs and white faces, not just the transparent hit targets.
async function checkHandPixels(page, revealed = true) {
  const png = await page.locator('.mine').screenshot()
  const { white, red } = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data
    let white = 0,
      red = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2]
      if (r > 225 && g > 220 && b > 195) white++
      if (r > 145 && r > 1.65 * Math.max(g, b)) red++
    }
    const count = pixels.length / 4
    return { white: white / count, red: red / count }
  }, png.toString('base64'))
  if (revealed) assert.ok(white > 0.4, '手牌区应显示白色牌面')
  else assert.ok(white < 0.1 && red > 0.15, '手牌区应显示红色牌背')
}
try {
  await copyFile('dist/生肖炸金花.html', file)
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
    headless: true,
  })
  const page = await browser.newPage({
    viewport: mobile,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })
  await page.context().setOffline(true)
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 100)))
  await page.addInitScript(() => {
    localStorage.setItem('zodiac.settings.1', JSON.stringify({ motion: false, sound: false }))
    // A missing GLB leaves a playable procedural dragon. Require a skinned draw in both views.
    const gl = WebGL2RenderingContext.prototype
    const draw = gl.drawElements
    const skinned = new WeakSet()
    gl.drawElements = function (...args) {
      if (
        !skinned.has(this.canvas) &&
        this.getUniformLocation(this.getParameter(this.CURRENT_PROGRAM), 'boneTexture')
      )
        skinned.add(this.canvas)
      return draw.apply(this, args)
    }
    window.skinned = skinned
  })
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('#game.depth')
  await page.waitForFunction(() => window.skinned.has(document.querySelector('#scene')))
  assert.equal(await page.locator('.seat').count(), 12)
  assert.equal(await page.locator('.hand .slot, .hand.revealed').count(), 0)
  await inspectLayout(page)
  assert.ok(await page.locator('#scene').evaluate((canvas) => canvas.width <= innerWidth * 1.5))
  await checkHandPixels(page, false)
  await page.locator('.mine [data-card="1"]').tap()
  assert.equal(await page.locator('.mine .shown').count(), 1)
  assert.equal(await page.textContent('.mine .type'), '')
  await page.locator('.action.look').tap()
  await page.waitForSelector('.mine.revealed')
  assert.equal(await page.locator('.revealed').count(), 1)
  await checkHandPixels(page)
  const shown = await page.getAttribute('.mine', 'aria-label')
  assert.equal(await page.textContent('#pot b'), '120')
  for (const [width, height] of [
    [667, 375],
    [932, 430],
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    await inspectLayout(page)
    await checkHandPixels(page)
  }
  await page.click('#pick')
  await page.waitForFunction(() => window.skinned.has(document.querySelector('#model canvas')))
  assert.equal(await page.locator('[data-animal="4"] .chenlong').count(), 1)
  await page.locator('#model canvas').press('ArrowLeft')
  await rotate(page)
  await restore(page)
  await page.click('#dialog [data-cmd="close"]')
  await checkHandPixels(page)
  assert.equal(await page.getAttribute('.mine', 'aria-label'), shown)
  await page.locator('.mine [data-card="1"]').tap()
  assert.ok((await page.textContent('#toast')).includes(shown))
  await page.locator('.call').tap()
  await rotate(page)
  await page.waitForTimeout(1000)
  assert.equal(await page.textContent('#pot b'), '130')
  assert.equal(await page.textContent('.self .bank'), '9,980')
  assert.equal(await page.textContent('#announce'), '你 跟注 10')
  await restore(page)
  await page.waitForFunction(() => document.querySelector('#announce').textContent !== '你 跟注 10')
  await page.click('#history')
  assert.equal(await page.locator('.log span', { hasText: '你 跟注 10' }).count(), 1)
  await page.click('#dialog [data-cmd="close"]')
  // Count main canvas clears, independent of the picker and the browser's own frames.
  await page.evaluate(() => {
    const gl = document.querySelector('#scene').getContext('webgl2')
    const clear = gl.clear.bind(gl)
    window.tableDraws = 0
    gl.clear = (mask) => {
      window.tableDraws++
      clear(mask)
    }
  })
  for (const count of [6, 2]) {
    await page.click('[data-cmd="settings"]')
    await page.click('[data-animal="3"]')
    await page.locator('#count').fill(String(count))
    await page.check('#motion')
    await page.click('[data-cmd="save"]')
    await page.waitForTimeout(850)
    assert.equal(await page.locator('.seat').count(), count)
    assert.equal(await page.locator('.revealed').count(), 0)
    await inspectLayout(page)
    if (count === 6) {
      await page.click('#auto')
      await rotate(page)
      await page.waitForTimeout(900)
      assert.equal(await page.textContent('#pot b'), '60')
      await restore(page)
      await page.click('#auto')
    }
    const before = await page.evaluate(() => window.tableDraws)
    await page.click('.look')
    await page.waitForTimeout(800)
    await checkHandPixels(page)
    const after = await page.evaluate(() => window.tableDraws)
    assert.ok(after > before, '看牌时必须唤醒画布')
    await page.waitForTimeout(250)
    assert.equal(await page.evaluate(() => window.tableDraws), after, '触屏待机不应持续重绘')
    await page.click('.fold')
    if (count > 2) await page.click('.skip')
    await page.waitForSelector('.next')
    assert.equal(await page.locator('.hand.revealed').count(), count)
  }
  await page.click('.next')
  await page.waitForSelector('.fold')
  assert.match(await page.innerText('#round'), /02/)
  assert.deepEqual(errors, [])
  console.log('断网单文件 WebGL 2、投影与牌面、切换生肖和人数、转屏暂停与恢复、结算换局通过')
} finally {
  await browser?.close()
  await unlink(file).catch(() => {})
  await rmdir(dir)
}
