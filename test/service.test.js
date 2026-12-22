import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import { createApp } from '../server/index.js'

async function connect(origin, token) {
  if (!token) {
    const response = await fetch(origin + '/api/guest', { method: 'POST', headers: { origin } })
    assert.equal(response.status, 204)
    token = response.headers.get('set-cookie').split(';')[0]
  }
  const ws = new WebSocket(origin.replace('http:', 'ws:') + '/table', { origin, headers: { cookie: token } })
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
    get state() {
      return state
    },
  }
}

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
  await a.submit({ type: 'begin', initial: 500, bots: 0 })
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
  const looked = await b.submit({ type: 'act', kind: 'look' })
  const hidden = await a.wait('state', (s) => s.version === looked.version)
  assert.ok(hidden.game.players[1].seen)
  assert.deepEqual(
    hidden.game.players.map((p) => p.hand),
    [null, null],
  )
  a.send({ type: 'report' })
  assert.deepEqual((await a.wait('report')).report.rounds, [])
  const hand = looked.game.players[1].hand
  assert.equal(hand.length, 3)
  await app.close()
  await start()
  a = await connect(origin, a.token)
  b = await connect(origin, b.token)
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
