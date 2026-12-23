import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newTable,
  command,
  view,
  tick,
  join,
  disconnect,
  lineup,
  statistics,
  recover,
  nextDeadline,
} from '../server/table.js'
import { score } from '../src/game.js'
import { database } from '../server/database.js'

const id = (i) => 'p' + i
const add = (s, i, now = 0) => join(s, id(i), { name: '同名', animal: i % 12 }, now)
function send(s, who, type, data = {}, now = 0) {
  const result = command(s, id(who), { type, ...data }, now)
  s.version++
  return result
}
function setup(count = 2, bots = 0, initial = 1000) {
  const s = newTable()
  for (let i = 0; i < count; i++) add(s, i)
  send(s, 0, 'begin', { initial, bots })
  return s
}
const play = (s, i, kind, value, now) => send(s, i, 'act', { kind, value }, now)
const rows = (s) => statistics(s).sort((a, b) => a.playerId.localeCompare(b.playerId))

test('仅房主可在开场或局间设上限，换庄和超时代发沿用设置，已发的牌局不变', () => {
  const s = newTable()
  add(s, 0)
  add(s, 1)
  assert.throws(() => send(s, 1, 'begin', { initial: 1000, bots: 0, stakeLimit: 200 }), /房主/)
  assert.throws(() => send(s, 0, 'begin', { initial: 1000, bots: 0, stakeLimit: 30 }), /明注上限/)
  send(s, 0, 'begin', { initial: 1000, bots: 0, stakeLimit: 100 })
  for (const stakeLimit of [undefined, null, '100', 0, -40, 10, 30, 40.5, 1e9 + 20])
    assert.throws(() => send(s, 0, 'stakeLimit', { stakeLimit }), /明注上限/)
  assert.equal(view(s, 'p1').stakeLimit, 100)
  send(s, 0, 'deal')
  assert.throws(() => send(s, 0, 'stakeLimit', { stakeLimit: 200 }), /局间/)
  assert.throws(() => play(s, 1, 'raise', 80))
  assert.throws(() => play(s, 1, 'raise', 30))
  play(s, 1, 'raise', 50)
  assert.equal(s.game.stake, 100)
  assert.equal(s.game.pot, 70)
  play(s, 0, 'fold')
  assert.equal(s.dealer, 'p1')
  assert.throws(() => send(s, 1, 'stakeLimit', { stakeLimit: 200 }), /房主/)
  send(s, 0, 'stakeLimit', { stakeLimit: 200 }, 5000)
  const guest = view(s, 'p1')
  assert.equal(guest.stakeLimit, 200)
  assert.match(guest.notices.at(-1).text, /房主.*100 分调至 200 分，闷注上限 100 分，下一局生效/)
  assert.equal(guest.game.stakeLimit, 100)
  assert.equal(guest.deadline, 30000)
  tick(s, guest.deadline)
  assert.equal(s.game.stakeLimit, 200)
  assert.equal(s.game.stake, 10)
  play(s, 0, 'raise', 100)
  assert.equal(s.game.stake, 200)
  play(s, 1, 'fold')
  send(s, 0, 'reset', { confirm: true })
  assert.equal(s.stakeLimit, 200)
  send(s, 0, 'leave')
  assert.equal(s.host, 'p1')
  assert.equal(s.stakeLimit, 200)
  send(s, 1, 'stakeLimit', { stakeLimit: 20 })
  send(s, 1, 'finish', { confirm: true })
  send(s, 1, 'begin', { initial: 1000, bots: 0 })
  assert.equal(s.stakeLimit, 40)
})

test('旧桌及进行中的旧牌局重启后恢复默认上限', () => {
  const s = setup()
  send(s, 0, 'deal')
  delete s.stakeLimit
  delete s.game.stakeLimit
  recover(s, 200)
  add(s, 1, 300)
  assert.equal(s.stakeLimit, 40)
  assert.equal(view(s, 'p1').game.stakeLimit, 40)
  assert.throws(() => play(s, 1, 'raise', 40))
  play(s, 1, 'raise', 20)
  assert.equal(s.game.stake, 40)
})

test('同名、满桌与人机替补，开局名单固定，只有本人能看自己的牌', () => {
  for (const n of [2, 6, 12]) {
    const s = setup(2, n - 2)
    assert.throws(() => join(s, 'x', { name: '新客', animal: 1 }, 0))
    assert.throws(() => send(s, 1, 'deal'))
    send(s, 0, 'deal')
    assert.equal(s.game.players.length, n)
    assert.equal(s.game.turn, 1)
    assert.throws(() => play(s, 0, 'call'))
    add(s, 2)
    assert.equal(s.game.players.length, n)
    assert.deepEqual(view(s, 'p2').seats, ['p0', 'p1'])
    assert.throws(() => send(s, 2, 'borrow', { to: 'p1', amount: 10 }))
    assert.throws(() => play(s, 2, 'look', 1))
    assert.ok(view(s, 'p1').game.players.every((p) => !p.hand))
    play(s, 1, 'look')
    assert.ok(view(s, 'p1').game.players[1].hand)
    assert.ok(view(s, 'p0').game.players.every((p) => !p.hand))
    assert.ok(view(s, 'p2').game.players.every((p) => !p.hand))
    disconnect(s, 'p1', 1000)
    add(s, 1, 3000)
    assert.equal(view(s, 'p1').game.players[1].hand.length, 3)
    assert.equal(s.deadline, 30000)
    play(s, 1, 'fold')
    while (s.phase === 'playing') tick(s, s.deadline)
    assert.ok(view(s, 'p2').game.players.every((p) => p.hand))
    assert.equal(lineup(s).length, Math.max(n, 3))
    assert.ok(lineup(s).some((p) => p.playerId === 'p2'))
    send(s, 0, 'bots', { bots: 0 })
    assert.equal(lineup(s).length, 3)
  }
  const full = setup(12)
  add(full, 12)
  assert.equal(view(full, 'p12').seats.length, 12)
  assert.ok(!view(full, 'p12').seats.includes('p12'))
  send(full, 1, 'leave')
  assert.ok(view(full, 'p12').seats.includes('p12'))
  assert.equal(new Set(lineup(full).map((p) => p.id)).size, 12)
})

test('他人行动期间看牌和重连仅恢复本人已翻的牌，出局后不能再翻', () => {
  const s = setup(3)
  send(s, 0, 'deal')
  const p = s.game.players[0]
  const [a, b] = p.hand
  send(s, 0, 'act', { seat: 1, kind: 'look', value: 1 }, 3500)
  assert.deepEqual(view(s, 'p0').game.players[0].hand, [null, b, null])
  const publicGame = view(s, 'p1').game
  assert.ok(publicGame.players[0].seen)
  assert.equal(publicGame.players[0].hand, null)
  assert.ok(publicGame.players.every((row) => !('seenMask' in row)))
  play(s, 0, 'look', 0, 4000)
  assert.deepEqual(view(s, 'p1').game, publicGame)
  disconnect(s, 'p0', 5000)
  add(s, 0, 6800)
  assert.deepEqual(view(s, 'p0').game.players[0].hand, [a, b, null])
  assert.equal(s.deadline, 30000)
  assert.equal(s.game.turn, 1)
  assert.equal(s.game.pending, 3)
  for (const i of [1, 2]) play(s, i, 'call')
  play(s, 0, 'fold')
  assert.throws(() => play(s, 0, 'look', 2))
  play(s, 1, 'fold')
  assert.deepEqual(view(s, 'p2').game.players[0].hand, p.hand)
  assert.throws(() => play(s, 2, 'look'))
})

test('比牌仅发起人可见，重连恢复。换庄、连庄、概率和超时发牌', () => {
  const s = setup(4)
  send(s, 0, 'rate', { rate: 0 })
  send(s, 0, 'deal')
  assert.ok(s.game.players.every((p) => score(p.hand)[0] > 0))
  assert.throws(() => send(s, 0, 'rate', { rate: 100 }))
  for (const i of [1, 2, 3, 0]) play(s, i, 'call')
  s.game.players[1].hand = [0, 13, 26]
  s.game.players[2].hand = [1, 2, 3]
  play(s, 1, 'duel', 2)
  disconnect(s, 'p1', 1)
  add(s, 1, 2)
  assert.ok(view(s, 'p1').game.players[2].hand)
  assert.ok(view(s, 'p0').game.players.every((p) => !p.hand))
  while (s.phase === 'playing') play(s, s.game.turn, 'fold')
  const i = s.game.winners[0]
  assert.notEqual(i, 0)
  assert.equal(s.host, 'p0')
  assert.equal(s.dealer, id(i))
  send(s, i, 'rate', { rate: 100 }, 10000)
  assert.match(s.notices.at(-1).text, /0%调为100%/)
  assert.equal(s.deadline, 30000)
  tick(s, 30000)
  assert.throws(() => send(s, i, 'deal'))
  assert.equal(s.handId, 2)
  assert.ok(s.game.players.every((p) => !score(p.hand)[0]))
  assert.equal(s.game.turn, (i + 1) % 4)
  while (s.phase === 'playing') tick(s, s.deadline)
  assert.equal(s.dealer, id(i))
  send(s, i, 'rate', { rate: null })
  assert.equal(s.rate, null)
  disconnect(s, id(i), 125000)
  assert.equal(s.deadline, 130000)
  add(s, i, 127000)
  assert.equal(s.deadline, 150000)
  disconnect(s, id(i), 149000)
  assert.equal(s.deadline, 150000)
  tick(s, 150000)
  assert.equal(s.game.players.length, 3)
  assert.equal(s.game.players[s.game.turn].playerId, id((i + 1) % 4))
})

test('人机胜后系统代发。人数不足暂停，首局不倒计时，人机不足不补分', () => {
  const s = setup(1, 1, 10)
  assert.equal(s.deadline, null)
  send(s, 0, 'deal')
  tick(s, s.deadline, () => 0.99)
  assert.equal(s.people.bot1.bank, 0)
  assert.equal(s.deadline, null)
  assert.equal(lineup(s).length, 1)
  const t = setup(1, 1)
  send(t, 0, 'deal')
  tick(t, t.deadline, () => 0.99)
  play(t, 0, 'fold')
  assert.equal(t.winner, 'bot1')
  tick(t, t.deadline)
  assert.equal(t.game.turn, 0)
  disconnect(t, 'p0', 10000)
  tick(t, t.deadline)
  assert.equal(t.deadline, null)
  assert.equal(t.phase, 'between')
})

test('借款只延时一次，看牌与刷新保留倒计时，撤回、换人、拒绝及超时转系统', () => {
  const s = setup(3)
  send(s, 0, 'deal')
  const borrow = (to, now) => send(s, 1, 'borrow', { to, amount: 50 }, now)
  const accept = (i, r) => send(s, i, 'answer', { requestId: r.id, accept: true })
  assert.throws(() => send(s, 1, 'system', { amount: 100 }))
  borrow('p0', 1000)
  const a = s.requests[0]
  borrow('p2', 2000)
  assert.throws(() => accept(0, a))
  const b = s.requests[0]
  send(s, 1, 'cancel')
  assert.throws(() => accept(2, b))
  borrow('p0', 4000)
  const c = s.requests[0]
  disconnect(s, 'p1', 5000)
  add(s, 1, 6000)
  play(s, 1, 'look')
  assert.equal(s.deadline, 90000)
  assert.equal(nextDeadline(s), 34000)
  tick(s, 33999)
  assert.equal(view(s, 'p1').canSystem, false)
  tick(s, 34000)
  send(s, 1, 'system', { amount: 70 }, 35000)
  assert.throws(() => accept(0, c))
  assert.equal(s.deadline, 90000)
  for (const i of [1, 2, 0]) play(s, i, 'call', undefined, 36000)
  send(s, 1, 'system', { amount: 1 }, 37000)
  assert.equal(s.deadline, 126000)
  send(s, 2, 'borrow', { to: 'p0', amount: 60 })
  send(s, 0, 'answer', { requestId: s.requests[0].id, accept: false })
  assert.ok(view(s, 'p2').canSystem)
  assert.equal(s.deadline, 126000)
})

test('借贷、部分还款、带债离开和换生肖均不改变盈亏，重置与结束先归档', () => {
  const s = setup()
  const db = database(':memory:')
  send(s, 0, 'borrow', { to: 'p1', amount: 500 })
  const data = { requestId: s.requests[0].id, accept: true }
  send(s, 1, 'answer', data)
  assert.throws(() => send(s, 1, 'answer', data))
  send(s, 0, 'repay', { to: 'p1', amount: 50 })
  send(s, 1, 'leave')
  send(s, 0, 'system', { amount: 100 })
  send(s, 0, 'repay', { to: 'system', amount: 20 })
  assert.throws(() => send(s, 0, 'repay', { to: 'system', amount: 100 }))
  add(s, 1)
  send(s, 1, 'profile', { name: '换生肖', animal: 7 })
  assert.deepEqual(
    rows(s).map((p) => [p.bank, p.lent, p.borrowed, p.system, p.profit]),
    [
      [1530, 0, 450, 80, 0],
      [550, 450, 0, 0, 0],
    ],
  )
  send(s, 0, 'deal')
  assert.throws(() => send(s, 0, 'reset', { confirm: true }))
  db.save(s, 'p0', 'uniquekey')
  const restored = db.load()
  recover(restored, 1)
  add(restored, 0, 2)
  add(restored, 1, 2)
  assert.equal(restored.game.players[1].id, 7)
  play(restored, 1, 'fold')
  db.save(restored)
  assert.deepEqual(
    rows(restored).map((p) => p.profit),
    [10, -10],
  )
  assert.equal(restored.debts.length, 2)
  assert.throws(() => send(restored, 0, 'reset'))
  const archive = send(restored, 0, 'reset', { confirm: true })
  db.save(restored, null, null, archive)
  assert.equal(db.archive(1).rows[0].borrowed, 450)
  assert.equal(db.archive(1).ledger.length, 4)
  assert.equal(db.archive(1).rounds[0].pot, 20)
  assert.ok(db.seen('p0', 'uniquekey'))
  assert.deepEqual(
    rows(restored).map((p) => p.bank),
    [1000, 1000],
  )
  send(restored, 1, 'leave')
  send(restored, 0, 'system', { amount: 50 })
  const final = send(restored, 0, 'finish', { confirm: true })
  assert.equal(final.rows[0].system, 50)
  assert.equal(final.rows.length, 2)
  assert.deepEqual(restored.debts, [])
  assert.equal(nextDeadline(restored), Infinity)
  assert.throws(() => send(restored, 0, 'deal'))
  assert.equal(db.archive(1).rows[0].profit, 10)
  db.close()
})

test('断线、离开和弃牌仍按六人加付。榜单不重复计入底池，房主移交', () => {
  const s = setup(6)
  send(s, 0, 'deal')
  s.game.players[1].hand = [0, 13, 26]
  play(s, 1, 'call')
  send(s, 0, 'leave')
  assert.equal(s.host, 'p1')
  disconnect(s, 'p2', 100)
  while (s.phase === 'playing') tick(s, s.deadline)
  assert.equal(s.game.players.length, 6)
  assert.equal(s.rounds[0].bonus.total, 250)
  assert.equal(s.people.p0.bank, 940)
  assert.equal(s.people.p2.bank, 940)
  assert.equal(
    statistics(s).reduce((sum, p) => sum + p.profit, 0),
    0,
  )
})

test('非行动玩家离桌立即弃牌，未行动席位扣一次，不重置当前行动倒计时', () => {
  const s = setup(4)
  send(s, 0, 'deal')
  play(s, 1, 'call', undefined, 500)
  send(s, 1, 'leave', {}, 800)
  assert.equal(s.game.pending, 3)
  send(s, 3, 'leave', {}, 1000)
  assert.equal(s.game.pending, 2)
  assert.equal(s.deadline, 30500)
  assert.equal(s.game.turn, 2)
  play(s, 2, 'call')
  assert.equal(s.game.turn, 0)
  send(s, 2, 'leave')
  assert.equal(s.winner, 'p0')
  assert.equal(s.game.players.length, 4)
  assert.equal(s.deadline, null)
  assert.equal(s.rounds.length, 1)
})

test('底注后余额为零可在本人行动中借款，已支付的底注与借贷不被下一次操作覆盖', () => {
  const s = setup(2, 0, 10)
  send(s, 0, 'deal')
  assert.throws(() => play(s, 1, 'call'))
  send(s, 1, 'system', { amount: 30 })
  play(s, 1, 'call')
  assert.equal(s.people.p1.bank, 20)
  tick(s, s.deadline)
  assert.equal(s.people.p0.bank, 0)
  assert.equal(s.people.p1.bank, 50)
  assert.equal(s.deadline, null)
  assert.throws(() => send(s, 1, 'deal'))
  send(s, 0, 'borrow', { to: 'p1', amount: 15 })
  send(s, 1, 'answer', { requestId: s.requests[0].id, accept: true })
  send(s, 1, 'deal')
  assert.equal(s.game.players[0].bank, 5)
  assert.equal(s.game.players[1].bank, 25)
  assert.equal(s.game.turn, 0)
})
