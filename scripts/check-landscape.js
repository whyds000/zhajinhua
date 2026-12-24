// Real sockets, simulated touch and keyboard viewport. Only uses an in-memory table.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createApp } from '../server/index.js'

const app = await createApp({ path: ':memory:' })
const mobile = { width: 667, height: 375 }
const errors = []
let browser
const net = (page, key) =>
  page
    .locator('[data-net="' + key + '"]')
    .first()
    .tap()
const action = (page, key) => page.locator('.action.' + key + ':enabled').tap()
const snapshots = process.argv.includes('--screenshots')
async function shot(page, name) {
  if (!snapshots) return
  await mkdir('assets/3d-stage2', { recursive: true })
  await page.screenshot({ path: 'assets/3d-stage2/' + name + '.jpg', quality: 94 })
}
async function createPage(path = '') {
  const page = await browser.newPage({ viewport: mobile, hasTouch: true, isMobile: true })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    localStorage.setItem('zodiac.settings.1', JSON.stringify({ motion: true, sound: false }))
  })
  await page.goto('http://127.0.0.1:' + app.http.address().port + '/' + path)
  await page.waitForSelector('#game.depth')
  return page
}
async function keyboard(page, visible) {
  await page.evaluate((visible) => {
    if (visible) {
      Object.defineProperties(visualViewport, {
        height: { configurable: true, value: 163 },
        offsetTop: { configurable: true, value: 55 },
      })
    } else {
      delete visualViewport.height
      delete visualViewport.offsetTop
    }
    visualViewport.dispatchEvent(new Event('resize'))
  }, visible)
}
async function reachable(page, selectors) {
  const issues = await page.evaluate((selectors) => {
    const issues = []
    const { offsetTop, height } = visualViewport
    for (const selector of selectors) {
      const els = document.querySelectorAll(selector)
      if (!els.length) issues.push('未找到 ' + selector)
      for (const el of els) {
        const r = el.getBoundingClientRect()
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (
          r.left < 0 ||
          r.right > innerWidth ||
          r.top < offsetTop ||
          r.bottom > offsetTop + height ||
          !el.contains(at)
        )
          issues.push([selector, el.textContent, r.toJSON(), at?.className])
      }
    }
    return issues
  }, selectors)
  assert.deepEqual(issues, [])
}
async function enter(name, animal) {
  const page = await createPage()
  await page.fill('#nickname', name)
  await page.tap('[data-net="animal"][data-id="' + animal + '"]')
  if (animal === 4) {
    await page.locator('#net-model canvas').press('ArrowRight')
    await page.fill('#nickname', name)
    await keyboard(page, true)
    await reachable(page, ['#nickname', '[data-net="join"]'])
    await keyboard(page, false)
    await page.waitForTimeout(350)
    await shot(page, 'join')
  }
  await net(page, 'join')
  await page.waitForSelector('#net-bar')
  return page
}
try {
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  })
  const a = await enter('月下听风茶楼老掌柜甲', 4)
  await a.fill('#initial', '1000000000')
  await a.fill('#stake-limit', '1000000000')
  await keyboard(a, true)
  await reachable(a, ['#stake-limit', '[data-net="begin"]'])
  await keyboard(a, false)
  await net(a, 'begin')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  const b = await enter('WWWWWWWWWW', 3)
  const c = await enter('山茶客', 1)
  await net(c, 'desk')
  await net(c, 'profile')
  await c.fill('#nickname', '山茶客乙')
  await c.tap('[data-net="animal"][data-id="2"]')
  assert.equal(await c.textContent('#net-selected'), '寅虎')
  await net(c, 'save-profile')
  await c.waitForSelector('#net-dialog', { state: 'hidden' })
  await a.tap('#actions [data-net="deal"]')
  await b.waitForSelector('.action.fold:enabled')
  await b.waitForTimeout(850)
  for (const [i, page] of [a, b, c].entries()) {
    const mine = await page.locator('#hand' + i + '.mine').boundingBox()
    assert.ok(mine.y > mobile.height / 2)
    await reachable(page, ['.mine [data-card]', '.action', '#net-bar button', '.plate'])
  }
  await b.tap('[data-seat="0"]')
  assert.match(await b.textContent('#toast'), /月下听风茶楼老掌柜甲（辰龙） · 999,999,990/)
  await net(a, 'funds')
  await a.fill('#amount', '1200')
  await a.evaluate(() => {
    window.editing = document.activeElement
  })
  await keyboard(a, true)
  await reachable(a, ['#amount', '[data-net="borrow"]'])
  await b.tap('.mine [data-card="1"]')
  await a.waitForSelector('#players .seat:nth-child(2) .plate')
  await action(b, 'raise')
  await b.tap('[data-value="20"]')
  await a.waitForFunction(() => document.querySelector('#pot b').textContent === '50')
  assert.ok(await a.evaluate(() => document.activeElement === window.editing))
  assert.equal(await a.inputValue('#amount'), '1200')
  await reachable(a, ['#amount', '[data-net="borrow"]'])
  await keyboard(a, false)
  await a.locator('#net-dialog .dialog-content').evaluate((el) => {
    el.scrollTop = 0
  })
  await shot(a, 'funds')
  await net(a, 'close')
  await action(c, 'call')
  await action(a, 'call')
  await action(b, 'duel')
  await b.waitForSelector('#popover[data-kind="duel"]:visible')
  await b.waitForTimeout(500)
  await shot(b, 'duel')
  await b.tap('[data-seat="2"]')
  await b.waitForSelector('#hand2.revealed')
  await Promise.all([a, c].map((page) => page.waitForSelector('.seat.out .plate')))
  assert.equal(await a.locator('.shown').count(), 0)
  assert.equal(await b.locator('.mine .shown').count(), 1)
  assert.equal(await c.locator('.shown').count(), 0)
  assert.equal(await b.textContent('#pot b'), '90')
  await b.waitForTimeout(950)
  await shot(b, 'compared')
  const next = (await a.isEnabled('.action.fold')) ? a : c
  await action(next, 'fold')
  await a.waitForSelector('.summary')
  await a.waitForTimeout(1150)
  assert.equal(await a.locator('.revealed').count(), 3)
  assert.equal(await a.locator('.seat.winner').count(), 1)
  await net(a, 'report')
  await a.waitForSelector('#archive')
  await shot(a, 'report')
  const table = a.locator('#net-dialog .net-scroll').first()
  assert.ok(
    await table.evaluate((el) => {
      const col = el.querySelector('td')
      const before = col.getBoundingClientRect()
      el.scrollLeft = 500
      return (
        before.width > 100 &&
        before.height < 100 &&
        el.scrollLeft > 0 &&
        Math.abs(col.getBoundingClientRect().left - before.left) < 2
      )
    }),
  )
  await a.tap('#net-dialog summary')
  await net(a, 'close')
  const dealer = (await b.locator('#actions [data-net="deal"]').count()) ? b : a
  await dealer.tap('#actions [data-net="deal"]')
  await a.waitForSelector('.action.fold')
  assert.equal(await a.locator('.shown').count(), 0)
  assert.equal(await a.textContent('#pot b'), '30')
  const solo = await createPage('?solo')
  await solo.tap('#pick')
  await solo.tap('[data-animal="3"]')
  await solo.locator('[data-animal="11"]').scrollIntoViewIfNeeded()
  await reachable(solo, ['#model canvas', '[data-cmd="save"]', '[data-cmd="close"]'])
  await shot(solo, 'settings')
  await solo.tap('[data-cmd="save"]')
  await solo.waitForTimeout(850)
  await solo.tap('.mine [data-card="1"]')
  await solo.waitForTimeout(700)
  await solo.evaluate(() => {
    for (const [side, size] of Object.entries({ left: 44, right: 32, top: 6, bottom: 18 }))
      document.documentElement.style.setProperty('--safe-' + side, size + 'px')
  })
  await solo.waitForTimeout(150)
  await reachable(solo, ['.mine [data-card]', '.action', 'nav button', '#auto', '#history'])
  await solo.tap('[data-cmd="settings"]')
  const box = await solo.locator('#dialog').boundingBox()
  assert.ok(
    box.x >= 44 &&
      box.x + box.width <= mobile.width - 32 &&
      box.y >= 6 &&
      box.y + box.height <= mobile.height - 18,
  )
  assert.deepEqual(errors, [])
  console.log('小屏横屏、模拟安全区与键盘、选角、资金草稿、三人比牌与公开范围、结算和换局通过')
} finally {
  await browser?.close()
  if (app.http.listening) await app.close()
}
