import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { createApp } from '../server/index.js'

// Run against a temporary table. Only fake devices can be used by these browser contexts.
const app = await createApp({ path: ':memory:' })
const errors = []
let browser
const click = (page, key) => page.locator(`[data-net="${key}"]`).first().click()
const act = (page, key) => page.locator(`.action[data-cmd="${key}"]:enabled`).click()
async function visit(animal, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    hasTouch: mobile,
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('dialog', (dialog) => dialog.accept())
  await page.addInitScript(() => {
    localStorage.setItem('zodiac.settings.1', JSON.stringify({ motion: false, sound: false }))
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
    window.peers = []
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(...args) {
        super(...args)
        window.peers.push(this)
      }
    }
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args)
        if (this.url.endsWith('/table')) window.tableSocket = this
      }
    }
  })
  await page.goto('http://127.0.0.1:' + app.http.address().port + '/')
  await page.fill('#nickname', '小林')
  await page.click(`[data-net="animal"][data-id="${animal}"]`)
  await click(page, 'join')
  await page.waitForSelector('#net-bar')
  return page
}
async function voice(a, b) {
  const connected = (page) => page.waitForFunction(() => window.peers.at(-1)?.connectionState === 'connected')
  await Promise.all([connected(a), connected(b)])
  await a.click('#microphone')
  await b.waitForSelector('.name.speaking')
  await click(b, 'voice')
  await click(b, 'mute')
  const muted = () => b.locator('audio').evaluate((el) => el.muted)
  assert.equal(await muted(), true)
  await click(b, 'mute')
  assert.equal(await muted(), false)
  await click(b, 'mute-all')
  assert.equal(await muted(), true)
  await click(b, 'hold')
  await click(b, 'close')
  await a.click('#microphone')
  await b.waitForSelector('.name.speaking', { state: 'hidden' })
  await click(b, 'desk')
  await click(b, 'profile')
  await b.focus('#nickname')
  await b.keyboard.down('t')
  assert.equal(await b.innerText('#voice-link'), '按住说话 · 已静音')
  await b.keyboard.up('t')
  await click(b, 'close')
  const on = () => b.waitForSelector('#microphone.open')
  const off = () => b.waitForSelector('#microphone.open', { state: 'hidden' })
  for (const event of ['keyup', 'blur', 'hidden', 'mode']) {
    await b.keyboard.down('t')
    await on()
    if (event === 'keyup') await b.keyboard.up('t')
    if (event === 'blur') await b.evaluate(() => window.dispatchEvent(new Event('blur')))
    if (event === 'hidden')
      await b.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
        delete document.hidden
      })
    if (event === 'mode') {
      await click(b, 'voice')
      await click(b, 'free')
      await click(b, 'hold')
      await click(b, 'close')
    }
    await off()
    await b.keyboard.up('t')
  }
  const cdp = await b.context().newCDPSession(b)
  const rect = await b.locator('#microphone').boundingBox()
  for (const type of ['touchEnd', 'touchCancel']) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: rect.x + 10, y: rect.y + 10 }],
    })
    await on()
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [] })
    await off()
  }
  await b.keyboard.down('t')
  await on()
  await b.evaluate(() => window.tableSocket.close())
  await off()
  await b.keyboard.up('t')
  await Promise.all([connected(a), connected(b)])
}
async function fullTable(host, guest) {
  const pages = [host, guest]
  for (let i = 0; i < 12; i++) if (i !== 2 && i !== 4) pages.push(await visit(i))
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(
        () => window.peers.filter((peer) => peer.connectionState === 'connected').length === 11,
      ),
    ),
  )
  await click(host, 'deal')
  await guest.waitForSelector('.action.fold:enabled')
  await host.click('#microphone')
  await Promise.all(
    pages.slice(1).map((p) =>
      p.waitForFunction(
        async () => {
          for (const peer of window.peers) {
            if (peer.connectionState !== 'connected') continue
            const stats = await peer.getStats()
            if (
              [...stats.values()].some(
                (r) => r.type === 'inbound-rtp' && r.kind === 'audio' && r.totalAudioEnergy > 0,
              )
            )
              return true
          }
          return false
        },
        null,
        { polling: 250 },
      ),
    ),
  )
  console.log('12 人语音连接成功，11 名听众均收到模拟音频')
}
try {
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  const a = await visit(4)
  await a.fill('#initial', '1000')
  await click(a, 'begin')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  const b = await visit(2, true)
  await a.waitForSelector('#actions [data-net="deal"]')
  await click(a, 'desk')
  await a.fill('#rate', '100')
  await click(a, 'rate')
  await a.waitForSelector('#net-dialog', { state: 'hidden' })
  await click(a, 'deal')
  await act(b, 'look')
  await b.waitForSelector('.mine.revealed')
  assert.match(await a.innerText('.self .name'), /辰龙/)
  assert.match(await b.innerText('.self .name'), /寅虎/)
  assert.equal(await a.locator('.revealed').count(), 0)
  await b.reload()
  await b.waitForSelector('.mine.revealed')
  await click(b, 'funds')
  await b.fill('#amount', '250')
  await click(b, 'borrow')
  await a.waitForSelector('#funds-link span:not(:empty)')
  await click(a, 'funds')
  await click(a, 'yes')
  await b.fill('#repay-amount', '50')
  await click(b, 'repay')
  await click(a, 'close')
  await a.waitForFunction(() => document.querySelector('.self .bank').innerText.includes('790'))
  await act(b, 'raise')
  await b.click('[data-value="20"]')
  await act(a, 'call')
  await act(b, 'duel')
  await b.click('[data-value="0"]')
  await a.waitForSelector('.summary')
  assert.deepEqual(await a.locator('.revealed .type').allTextContents(), ['单张', '单张'])
  await voice(a, b)
  const dealer = (await a.locator('#actions [data-net="deal"]').count()) ? a : b
  await click(dealer, 'deal')
  await act(dealer === b ? a : b, 'fold')
  await a.waitForSelector('.summary')
  assert.equal(await b.evaluate(() => window.peers.at(-1).connectionState), 'connected')
  await click(a, 'desk')
  await click(a, 'finish')
  await b.waitForSelector('#archive')
  assert.match(await b.innerText('#net-dialog'), /2 局/)
  assert.match(await b.innerText('#net-dialog'), /200 分/)
  await a.waitForSelector('#archive')
  await click(a, 'close')
  await click(a, 'desk')
  const full = process.argv.includes('--full')
  await a.fill('#bots', full ? '0' : '10')
  await click(a, 'begin')
  await a.waitForSelector('#actions [data-net="deal"]')
  if (full) await fullTable(a, b)
  else {
    await click(a, 'deal')
    await b.waitForSelector('.action.fold:enabled')
    const c = await visit(5, true)
    await c.waitForSelector('.summary')
    assert.equal(await c.locator('.mine').count(), 0)
    assert.equal(await c.locator('#microphone').isDisabled(), true)
    assert.equal(await c.locator('.seat').count(), 12)
  }
  await app.close()
  const offline = await browser.newPage()
  offline.on('pageerror', (error) => errors.push(error.message))
  await offline.context().setOffline(true)
  await offline.goto(pathToFileURL('dist/生肖炸金花.html').href)
  await act(offline, 'fold')
  await act(offline, 'skip')
  await act(offline, 'next')
  await offline.waitForSelector('.action.fold')
  assert.deepEqual(errors, [])
  console.log('联机、语音、战绩和离线单机回归通过')
} finally {
  await browser?.close()
  if (app.http.listening) await app.close()
}
