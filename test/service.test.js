import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import { createApp } from '../server/index.js'

async function guestCookie(base, headers) {
  const response = await fetch(base + '/api/guest', { method: 'POST', headers })
  assert.equal(response.status, 204)
  return response.headers.get('set-cookie')
}

async function connect(base, token, origin = base) {
  if (!token) token = (await guestCookie(base, { origin })).split(';')[0]
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/table', { origin, headers: { cookie: token } })
  const messages = []
  let wake, state
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw)
    if (msg.type === 'state') state = msg
    messages.push(msg)
    wake?.()
  })
  async function wait(type, matches = () => true) {
    for (;;) {
      const index = messages.findIndex((m) => m.type === type && matches(m))
      if (index !== -1) return messages.splice(index, 1)[0]
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('未收到 ' + type)), 3000)
        wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  }
  const send = (msg) => ws.send(JSON.stringify(msg))
  const packet = (data) => ({ ...data, version: state.version, handId: state.handId, op: randomUUID() })
  const submit = async (data) => {
    const msg = packet(data)
    send(msg)
    await wait('ok', (a) => a.op === msg.op)
    return wait('state', (a) => a.version > msg.version)
  }
  const hello = await wait('hello')
  send({ type: 'join', name: '同名', animal: hello.taken.length, resume: true })
  await wait('state')
  return {
    token,
    ws,
    wait,
    send,
    packet,
    submit,
    messages,
    get state() {
      return state
    },
  }
}

test('内网穿透改写 Host 或省略 Origin 时可获取游客身份、入桌和发牌', async (t) => {
  const app = await createApp({ path: ':memory:' })
  t.after(() => app.close())
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  const base = 'http://127.0.0.1:' + app.http.address().port
  const origin = 'https://game.example.test:8443'
  const cookie = await guestCookie(base, { origin })
  assert.match(cookie, /; Secure/)
  assert.match(await guestCookie(base, { 'x-forwarded-proto': 'https' }), /; Secure/)
  const host = await connect(base, cookie.split(';')[0], origin)

  const localCookie = await guestCookie(base)
  assert.doesNotMatch(localCookie, /; Secure/)
  const player = await connect(base, localCookie.split(';')[0], null)
  await host.wait('state', (s) => s.seats.length === 2)
  await host.submit({ type: 'begin', initial: 500, bots: 0 })
  await host.submit({ type: 'deal' })
  const state = await player.wait('state', (s) => s.phase === 'playing')
  assert.equal(state.game.players.length, 2)
})

test('桌上互动仅限行动人，全桌收到一次。逐张看牌不打断他人下注，也不广播后续牌位', async (t) => {
  const app = await createApp({ path: ':memory:' })
  t.after(() => app.close())
  app.http.listen(0, '127.0.0.1')
  await once(app.http, 'listening')
  const base = 'http://127.0.0.1:' + app.http.address().port
  const host = await connect(base)
  const player = await connect(base)
  await host.wait('state', (s) => s.seats.length === 2)
  await host.submit({ type: 'begin', initial: 500, bots: 0 })
  await host.submit({ type: 'deal' })
  const spectator = await connect(base)
  const ready = (s) => s.game && s.people.length === 3
  await Promise.all([host.wait('state', ready), player.wait('state', ready)])
  const { handId, deadline, version } = player.state
  const audio = { type: 'interaction', clip: '全体起立', handId, round: 1 }
  for (const [client, change] of [
    [host, {}],
    [spectator, {}],
    [player, { handId: 0 }],
    [player, { round: 2 }],
    [player, { clip: '未知音频' }],
  ]) {
    client.send({ ...audio, ...change })
    await client.wait('error')
  }
  player.send(audio)
  for (const client of [host, player, spectator]) {
    assert.deepEqual(await client.wait('interaction'), {
      type: 'interaction',
      clip: audio.clip,
      handId,
      seat: 1,
    })
    assert.equal(client.state.version, version)
    assert.equal(client.state.deadline, deadline)
    client.messages.length = 0
  }
  const call = player.packet({ type: 'act', kind: 'call' })
  const reveal = (value) => host.packet({ type: 'act', kind: 'look', value })
  const requests = [1, 0, 2].map(reveal)
  for (const request of requests) host.send(request)
  for (const [index, request] of requests.entries()) {
    await host.wait('ok', (msg) => msg.op === request.op)
    const s = await host.wait('state')
    assert.equal(s.deadline, deadline)
    assert.equal(s.version, version + 1)
    assert.deepEqual(s.game.players[0].hand.map(Number.isInteger), [index > 0, true, index === 2])
  }
  player.send(call)
  await player.wait('ok', (a) => a.op === call.op)
  for (const client of [spectator, player]) {
    const state = await client.wait('state', (s) => s.game.turn === 0)
    assert.equal(state.version, version + 2)
    assert.equal(state.game.pot, 30)
    assert.deepEqual(
      client.messages.map((m) => m.type),
      ['state'],
    )
    for (const s of [state, ...client.messages]) {
      assert.equal(s.game.players[0].hand, null)
      assert.ok(!('seenMask' in s.game.players[0]))
      assert.deepEqual(s.game.log[1], { kind: 'look', seat: 0, round: 1 })
    }
  }
  player.send(audio)
  await player.wait('error')
  await host.wait('state', (s) => s.game.turn === 0)
  await host.submit({ type: 'act', kind: 'call' })
  await player.wait('state', (s) => s.game.round === 2)
  const oldPrice = player.packet({ type: 'act', kind: 'call' })
  await player.submit({ type: 'act', kind: 'look', value: 2 })
  player.send(oldPrice)
  await player.wait('error', (m) => m.op === oldPrice.op)
  const paid = await player.submit({ type: 'act', kind: 'call' })
  assert.equal(paid.game.log.at(-1).amount, 20)
  host.send({ ...reveal(1), handId: 0 })
  await host.wait('error')
})

test('真实连接按身份过滤手牌，服务重启恢复截止时间，重复发牌、划款和结算只执行一次', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zjh-test-'))
  let app, origin
  const start = async () => {
    app = await createApp({ path: join(dir, 'table.sqlite') })
    app.http.listen(0, '127.0.0.1')
    await once(app.http, 'listening')
    origin = 'http://127.0.0.1:' + app.http.address().port
  }
  t.after(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  await start()
  let a = await connect(origin)
  await a.submit({ type: 'begin', initial: 500, bots: 0, stakeLimit: 200 })
  const money = a.packet({ type: 'system', amount: 70 })
  a.send(money)
  a.send(money)
  await a.wait('ok', (m) => m.op === money.op)
  await a.wait('ok', (m) => m.op === money.op)
  let b = await connect(origin)
  await a.wait('state', (s) => s.seats.length === 2)
  assert.equal(a.state.people.find((p) => p.playerId === a.state.me).bank, 570)
  const deal = a.packet({ type: 'deal' })
  a.send(deal)
  a.send({ ...deal, op: randomUUID() })
  await a.wait('error')
  await b.wait('state', (s) => s.phase === 'playing')
  assert.equal(b.state.handId, 1)
  assert.deepEqual(
    b.state.game.players.map((p) => p.hand),
    [null, null],
  )
  // Concurrent looks use the same pre-look version, even if the other one lands first.
  const first = b.packet({ type: 'act', kind: 'look', value: 1 })
  a.send({ ...first, op: randomUUID(), value: 0 })
  b.send(first)
  const bothSeen = (s) => s.game?.players.every((p) => p.seen)
  const hidden = await a.wait('state', bothSeen)
  await b.wait('state', bothSeen)
  assert.equal(hidden.game.players[1].hand, null)
  assert.equal(b.state.game.players[0].hand, null)
  b.send(b.packet({ type: 'act', kind: 'look', value: 2 }))
  const looked = await b.wait('state', (s) => s.game?.players[1].hand?.[2] != null)
  a.send({ type: 'report' })
  assert.deepEqual((await a.wait('report')).report.rounds, [])
  const hand = looked.game.players[1].hand
  assert.deepEqual(hand.map(Number.isInteger), [false, true, true])
  await app.close()
  await start()
  a = await connect(origin, a.token)
  b = await connect(origin, b.token)
  assert.equal(b.state.stakeLimit, 200)
  assert.equal(b.state.game.stakeLimit, 200)
  assert.deepEqual(b.state.game.players[1].hand, hand)
  assert.equal(b.state.deadline, looked.deadline)
  const replaced = once(b.ws, 'close')
  b = await connect(origin, b.token)
  assert.equal((await replaced)[0], 4001)
  const fold = b.packet({ type: 'act', kind: 'fold' })
  b.send(fold)
  const ended = await b.wait('state', (s) => s.phase === 'between')
  assert.equal(ended.people.find((p) => p.playerId === a.state.me).bank, 580)
  assert.ok(ended.game.players.every((p) => p.hand.length === 3))
  await app.close()
  await start()
  a = await connect(origin, a.token)
  b = await connect(origin, b.token)
  b.send(fold)
  await b.wait('ok', (m) => m.op === fold.op)
  a.send(money)
  await a.wait('ok', (m) => m.op === money.op)
  await a.submit({ type: 'finish', confirm: true })
  b.send({ type: 'report' })
  const { report, list } = await b.wait('report')
  assert.equal(list.length, 1)
  assert.equal(report.rounds.length, 1)
  assert.equal(report.ledger.length, 1)
  assert.equal(report.rows[0].profit, 10)
  assert.equal(report.rows[0].system, 70)
  assert.equal(report.rows[0].bank, 580)
})
