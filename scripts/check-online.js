import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { createApp } from '../server/index.js'
import { clips, clipPath } from '../src/interactions.js'

// Run against a temporary table without touching saved games.
const app = await createApp({ path: ':memory:' })
const errors = []
const webgl = process.argv.includes('--webgl')
const landscape = { width: 844, height: 390 }
async function rotate(page, dialog, timed = false) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('#rotate[open]')
  await page.keyboard.press('Escape')
  await page.mouse.click(200, 300)
  assert.ok(await page.evaluate(() => document.elementFromPoint(200, 300).closest('#rotate') !== null))
  assert.match(await page.innerText('#rotate'), /计时继续/)
  if (timed) {
    const previous = await page.textContent('#table-state')
    await page.waitForFunction(
      (before) => document.querySelector('#table-state').textContent !== before,
      previous,
    )
    assert.match(await page.textContent('#table-state'), /轮到你.*秒/)
  }
  await page.setViewportSize(landscape)
  await page.waitForSelector('#rotate', { state: 'hidden' })
  await page.waitForSelector(dialog + '[open]')
}
let browser
const click = (page, key) => page.locator(`[data-net="${key}"]`).first().click()
const act = (page, key) => page.locator(`.action[data-cmd="${key}"]:enabled`).click()
const raiseOptions = (page) =>
  page.locator('#popover [data-value]').evaluateAll((els) => els.map((el) => Number(el.dataset.value)))
async function visit(animal, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? landscape : { width: 1366, height: 768 },
    hasTouch: mobile,
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('dialog', (dialog) => dialog.accept())
  await page.addInitScript((useWebGL) => {
    localStorage.setItem('zodiac.settings.1', JSON.stringify({ motion: false, sound: false }))
    window.clipsPlayed = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.clipsPlayed.push(this.buffer.duration)
      return start.apply(this, args)
    }
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return !useWebGL && type === 'webgl2' ? null : get.call(this, type, ...args)
    }
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args)
        if (this.url.endsWith('/table')) window.tableSocket = this
      }
    }
  }, webgl)
  const dragon = webgl && animal === 4 ? page.waitForResponse((r) => r.url().endsWith('.glb')) : null
  await page.goto('http://127.0.0.1:' + app.http.address().port + '/')
  await page.fill('#nickname', '小林')
  assert.equal(await page.locator('#game.fallback').count(), Number(!webgl))
  if (mobile) {
    await rotate(page, '#net-dialog')
    assert.equal(await page.inputValue('#nickname'), '小林')
  }
  await page.click(`[data-net="animal"][data-id="${animal}"]`)
  await click(page, 'join')
  await page.waitForSelector('#net-bar')
  if (dragon) {
    const response = await dragon
    assert.equal(response.status(), 200)
    assert.equal(response.headers()['content-type'], 'model/gltf-binary')
  } else if (!webgl && animal === 4) {
    assert.equal(await page.locator('.self .sprite.chenlong').count(), 1)
  }
  return page
}
async function fullTable(host, guest) {
  const pages = [host, guest]
  for (let i = 0; i < 12; i++) if (i !== 2 && i !== 4) pages.push(await visit(i))
  await host.waitForSelector('#players .seat:nth-child(12) .plate')
  await click(host, 'deal')
  await guest.waitForSelector('.action.fold:enabled')
  await Promise.all(
    pages.map(async (page) => {
      await page.waitForSelector('#hands .hand:nth-child(12)')
      assert.equal(await page.locator('.hand.mine').count(), 1)
      assert.equal(await page.locator('.hand.revealed').count(), 0)
    }),
  )
  console.log('12 人同桌发牌成功，所有玩家的手牌均未提前公开')
}
try {
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })
  const a = await visit(4)
  assert.equal(await a.locator('.hand').count(), 0)
  await a.setViewportSize(landscape)
  await a.fill('#initial', '1000')
  assert.equal(await a.inputValue('#stake-limit'), '40')
  await a.fill('#stake-limit', '30')
  await click(a, 'begin')
  assert.equal(await a.textContent('#blind-limit'), '明注上限无效')
  await a.fill('#stake-limit', '100')
  await rotate(a, '#net-dialog')
  assert.equal(await a.textContent('#blind-limit'), '闷注上限 50 分')
  await click(a, 'begin')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  await a.setViewportSize({ width: 1366, height: 768 })
  const b = await visit(2, true)
  await a.waitForSelector('#actions [data-net="deal"]')
  await click(b, 'desk')
  assert.equal(await b.locator('#stake-limit').count(), 0)
  assert.match(await b.innerText('#net-dialog'), /下局明注上限 100 分.*闷注上限 50 分/)
  await click(b, 'close')
  await click(a, 'desk')
  await a.fill('#rate', '100')
  await click(a, 'rate')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  await click(a, 'deal')
  await b.waitForSelector('.fold:enabled')
  await click(a, 'desk')
  assert.equal(await a.locator('#stake-limit').count(), 0)
  await click(a, 'close')
  const interact = '[data-cmd="interaction"]'
  assert.ok(await a.isDisabled(interact))
  assert.ok(await b.isEnabled(interact))
  for (const page of [a, b]) await page.click('[data-cmd="sound"]')
  for (const [i, name] of clips.entries()) {
    await b.tap(interact)
    const path = clipPath(name)
    const loaded = b.waitForResponse((r) => decodeURIComponent(new URL(r.url()).pathname) === path)
    await b.tap('[data-clip="' + name + '"]')
    const response = await loaded
    assert.equal(response.status(), 200)
    assert.equal(response.headers()['content-type'], path.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav')
    for (const page of [a, b]) {
      await page.waitForFunction((index) => window.clipsPlayed.length > index, i)
      assert.equal(await page.evaluate(() => window.clipsPlayed.length), i + 1)
      assert.ok(await page.evaluate(() => window.clipsPlayed.at(-1) > 1))
    }
  }
  await a.click('[data-cmd="sound"]')
  await b.tap(interact)
  await b.tap('[data-clip="全体起立"]')
  await b.waitForFunction((count) => window.clipsPlayed.length === count, clips.length + 1)
  await a.click('.mine [data-card="1"]')
  await a.waitForSelector('.mine .shown')
  assert.equal(await a.evaluate(() => window.clipsPlayed.length), clips.length)
  assert.equal(await a.textContent('.mine .type'), '')
  assert.equal(await b.locator('#hand0 .shown').count(), 0)
  assert.equal(await b.locator('.mine.revealed').count(), 0)
  await b.locator('.mine [data-card="1"]').tap()
  await b.waitForSelector('.mine [data-card="1"].shown')
  assert.equal(await b.locator('.mine .shown').count(), 1)
  assert.equal(await b.textContent('.mine .type'), '')
  assert.match(await a.innerText('.self .name'), /辰龙/)
  assert.match(await b.innerText('.self .name'), /寅虎/)
  assert.equal(await a.locator('.revealed').count(), 0)
  const cards = await b.getAttribute('.mine', 'aria-label')
  // Enable motion for the reconnect itself. Idle touch tables must draw the
  // restored frame once, without replaying a deal or the previous peek.
  await click(b, 'desk')
  await click(b, 'motion')
  await click(b, 'close')
  await b.waitForSelector('#game:not(.still)')
  if (webgl)
    await b.evaluate(() => {
      const gl = document.querySelector('#scene').getContext('webgl2')
      const clear = gl.clear.bind(gl)
      window.restoredFrames = 0
      gl.clear = (mask) => {
        if (document.querySelector('#table-state').textContent.includes('轮到你')) window.restoredFrames++
        clear(mask)
      }
    })
  await b.evaluate(() => window.tableSocket.close())
  await b.locator('#table-state', { hasText: '断线重连中' }).waitFor()
  if (webgl)
    await b.evaluate(() => {
      window.restoredFrames = 0
    })
  await b.locator('#table-state', { hasText: '轮到你' }).waitFor()
  await b.waitForSelector('.mine [data-card="1"].shown')
  if (webgl) {
    await b.waitForFunction(() => window.restoredFrames > 0)
    await b.waitForTimeout(380)
    assert.equal(await b.evaluate(() => window.restoredFrames), 1)
  } else assert.equal(await b.locator('#hands.dealing').count(), 0)
  assert.equal(await b.getAttribute('.mine', 'aria-label'), cards)
  await b.reload()
  await b.waitForSelector('.mine [data-card="1"].shown')
  assert.match(await b.innerText('#round'), /明注封顶 100/)
  assert.equal(await b.getAttribute('.mine', 'aria-label'), cards)
  assert.equal(await b.evaluate(() => window.clipsPlayed.length), 0)
  await b.setViewportSize({ width: 390, height: 844 })
  await b.waitForSelector('#rotate[open]')
  await b.setViewportSize(landscape)
  await b.waitForSelector('#rotate', { state: 'hidden' })
  assert.equal(await b.getAttribute('.mine', 'aria-label'), cards)
  await b.locator('.mine [data-card="1"]').tap()
  assert.equal(await b.locator('.mine .shown').count(), 1)
  await b.locator('.mine [data-card="0"]').tap()
  await b.waitForSelector('.mine [data-card="0"].shown')
  await b.locator('.mine [data-card="2"]').tap()
  await b.waitForSelector('.mine.revealed')
  assert.ok(await b.isDisabled('.action.look'))
  assert.equal(await b.textContent('.mine .type'), '单张')
  await act(a, 'look')
  await a.waitForSelector('.mine.revealed')
  assert.equal(await a.locator('#hand1 .shown').count(), 0)
  await click(b, 'funds')
  await b.fill('#amount', '250')
  await rotate(b, '#net-dialog', true)
  assert.equal(await b.inputValue('#amount'), '250')
  await click(b, 'borrow')
  await a.waitForSelector('#funds-link span:not(:empty)')
  await click(a, 'funds')
  await click(a, 'yes')
  await b.fill('#repay-amount', '50')
  await click(b, 'repay')
  await click(a, 'close')
  await a.waitForFunction(() => document.querySelector('.self .bank').innerText.includes('790'))
  const mine = await b.locator('.mine').boundingBox()
  assert.ok(mine.y > landscape.height / 2)
  await act(b, 'raise')
  assert.deepEqual(await raiseOptions(b), [20, 40, 80, 100])
  await b.tap('[data-value="100"]')
  await a.waitForSelector(interact + ':enabled')
  await b.waitForSelector(interact + ':disabled')
  assert.equal(await a.textContent('.action.call b'), '100')
  assert.match(await a.textContent('.action.raise'), /已封顶/)
  await act(a, 'call')
  await act(b, 'duel')
  assert.match(await b.textContent('.choice-line'), /消耗 100/)
  await b.click('[data-value="0"]')
  await a.waitForSelector('.summary')
  assert.deepEqual(await a.locator('.revealed .type').allTextContents(), ['单张', '单张'])
  await click(a, 'desk')
  await a.fill('#stake-limit', '200')
  await click(a, 'stakeLimit')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  await b.locator('#round', { hasText: '下局封顶 200' }).waitFor()
  assert.match(await b.textContent('#toast'), /房主.*下一局生效/)
  const dealer = (await a.locator('#actions [data-net="deal"]').count()) ? a : b
  await click(dealer, 'deal')
  const first = dealer === b ? a : b
  await first.waitForSelector('.action.fold:enabled')
  assert.equal(await first.locator('.shown').count(), 0)
  await act(first, 'raise')
  assert.deepEqual(await raiseOptions(first), [20, 40, 80, 100])
  await first.click('#popover [data-cmd="cancel"]')
  await act(first, 'call')
  await dealer.waitForSelector('.action.call:enabled')
  assert.equal(await dealer.textContent('.action.call b'), '10')
  await dealer.evaluate(() => {
    for (const index of [1, 1, 0, 2]) document.querySelector('.mine [data-card="' + index + '"]').click()
    document.querySelector('.action.call').click()
  })
  await dealer.waitForSelector('.mine.revealed')
  await first.waitForSelector('.action.fold:enabled')
  assert.equal(await first.textContent('#pot b'), '50')
  await act(first, 'duel')
  assert.match(await first.textContent('.choice-line'), /消耗 10/)
  await first.locator('.mine [data-card="1"]').evaluate((el) => el.click())
  await first.waitForSelector('.mine .shown')
  assert.ok(await first.isHidden('#popover'))
  assert.equal(await first.textContent('.action.duel b'), '20')
  await first.click('#auto')
  await dealer.waitForSelector('.action.fold:enabled')
  assert.equal(await dealer.textContent('#pot b'), '70')
  await act(dealer, 'fold')
  await a.waitForSelector('.summary')
  await click(a, 'desk')
  await click(a, 'finish')
  await b.waitForSelector('#archive')
  assert.match(await b.innerText('#net-dialog'), /2 局/)
  assert.match(await b.innerText('#net-dialog'), /200 分/)
  await a.waitForSelector('#archive')
  await click(a, 'close')
  await click(a, 'desk')
  const full = process.argv.includes('--full')
  assert.equal(await a.inputValue('#stake-limit'), '40')
  await a.fill('#bots', full ? '0' : '10')
  await click(a, 'begin')
  await a.waitForSelector('#actions [data-net="deal"]')
  if (full) await fullTable(a, b)
  else {
    await click(a, 'deal')
    await b.waitForSelector('.action.fold:enabled')
    const c = await visit(5, true)
    await c.waitForSelector('.summary')
    assert.match(await c.innerText('#round'), /明注封顶 40/)
    assert.ok(await c.isHidden(interact))
    await c.tap('[data-cmd="sound"]')
    await b.tap(interact)
    await b.tap('[data-clip="番茄连招"]')
    await c.waitForFunction(() => window.clipsPlayed.length === 1)
    assert.equal(await c.locator('.mine, .revealed, #pick:visible, .action.call').count(), 0)
    assert.equal(await c.locator('.seat').count(), 12)
  }
  await app.close()
  const offline = await browser.newPage()
  offline.on('pageerror', (error) => errors.push(error.message))
  await offline.context().setOffline(true)
  await offline.addInitScript(() => {
    localStorage.setItem('zodiac.settings.1', JSON.stringify({ motion: false }))
    const timeout = window.setTimeout
    const clear = window.clearTimeout
    window.botTimers = new Set()
    window.setTimeout = (fn, delay, ...args) => {
      const id = timeout(fn, delay, ...args)
      if (delay === 620) window.botTimers.add(id)
      return id
    }
    window.clearTimeout = (id) => {
      window.botTimers.delete(id)
      clear(id)
    }
  })
  await offline.goto(pathToFileURL('dist/生肖炸金花.html').href)
  await offline.waitForSelector('.mine [data-card="1"]:enabled')
  assert.equal(await offline.locator(interact).count(), 0)
  await offline.click('.mine [data-card="1"]')
  assert.equal(await offline.locator('.mine .shown').count(), 1)
  assert.equal(await offline.textContent('.mine .type'), '')
  await act(offline, 'look')
  assert.ok(await offline.isDisabled('.action.look'))
  await act(offline, 'fold')
  await act(offline, 'skip')
  await act(offline, 'next')
  await offline.waitForSelector('.action.fold')
  // A fresh deal starts on seat 0. Peeking after the call must not restart the bot clock.
  await offline.reload()
  await offline.waitForSelector('.action.call:enabled')
  const result = await offline.evaluate(() => {
    document.querySelector('.action.call').click()
    const clock = [...window.botTimers].at(-1)
    for (const index of [1, 1, 0, 2]) document.querySelector('.mine [data-card="' + index + '"]').click()
    return [
      window.botTimers.has(clock),
      document.querySelectorAll('.mine .shown').length,
      document.querySelector('.action.call b').textContent,
      document.querySelector('.action.call').disabled,
    ]
  })
  assert.deepEqual(result, [true, 3, '20', true])
  assert.deepEqual(errors, [])
  console.log('联机、重连、战绩和离线单机回归通过')
} finally {
  await browser?.close()
  if (app.http.listening) await app.close()
}
