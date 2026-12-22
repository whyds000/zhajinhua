import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, act, live, legal, price, score, compare, bot, INITIAL, ANTE } from '../src/game.js'

test('牌型顺序、A23、同点平局、对子踢脚', () => {
  const asc = [
    [12, 18, 33],
    [11, 24, 34],
    [12, 13, 27],
    [1, 4, 12],
    [10, 11, 12],
    [2, 15, 28],
  ]
  asc.forEach((hand, i) => {
    assert.equal(score(hand)[0], i)
    if (i) assert.ok(compare(hand, asc[i - 1]) > 0)
  })
  assert.ok(compare([12, 13, 27], [0, 14, 28]) < 0)
  assert.equal(compare([12, 11, 23], [38, 24, 10]), 0)
  assert.ok(compare([3, 16, 38], [3, 16, 37]) > 0)
  assert.ok(compare([10, 24, 38], [9, 23, 37]) > 0)
})
test('闷 10、看牌跟 20 后仍可闷 10，闷牌加至 20 后全桌封顶', () => {
  const g = start(4)
  assert.ok(!act(g, 'duel', 1))
  assert.deepEqual(legal(g).raises, [20])
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'look'))
  assert.equal(g.turn, 1)
  assert.equal(g.pending, 3)
  assert.equal(g.players[1].bank, INITIAL - ANTE)
  assert.equal(g.pot, 50)
  assert.ok(!act(g, 'look'))
  assert.equal(price(g), 20)
  assert.ok(act(g, 'call'))
  assert.equal(price(g), 10)
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'raise', 20))
  assert.equal(g.pot, 100)
  assert.equal(g.round, 2)
  assert.equal(price(g), 20)
  assert.deepEqual(legal(g).raises, [])
  assert.ok(!act(g, 'raise', 10))
  assert.ok(act(g, 'call'))
  assert.equal(price(g), 40)
  assert.deepEqual(legal(g).raises, [])
  assert.ok(act(g, 'call'))
  assert.equal(g.pot, 160)
})
test('闷 10 后明牌加至 40，下一家只能闷 20，全部看牌后仍跟 40', () => {
  const g = start(2)
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'look'))
  assert.deepEqual(legal(g).raises, [20])
  for (const stake of [10, 11, 30, 40, 50, 100]) assert.ok(!act(g, 'raise', stake))
  assert.ok(act(g, 'raise', 20))
  assert.equal(g.log.at(-1).amount, 40)
  assert.equal(g.pot, 70)
  assert.equal(price(g), 20)
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'look'))
  assert.equal(g.pot, 130)
  assert.equal(price(g), 40)
  assert.ok(act(g, 'call'))
  assert.equal(price(g), 40)
  assert.ok(act(g, 'fold'))
  assert.deepEqual(g.winners, [0])
  assert.equal(start(2, 4, g).stake, 10)
})
test('两档下闷牌和明牌交叉比牌，只有发起人支付跟注额，余额刚好时可比', () => {
  for (const stake of [10, 20])
    for (const seen of [false, true])
      for (const otherSeen of [false, true]) {
        const g = start(3)
        g.players[0].hand = [0, 13, 26]
        g.players[1].hand = [1, 3, 6]
        if (seen) assert.ok(act(g, 'look'))
        assert.ok(act(g, 'call'))
        if (otherSeen) assert.ok(act(g, 'look'))
        assert.ok(act(g, 'call'))
        assert.ok(stake === 20 ? act(g, 'raise', 20) : act(g, 'call'))
        const cost = seen ? 2 * stake : stake,
          pot = g.pot,
          otherBank = g.players[1].bank
        g.players[0].bank = cost - 1
        assert.ok(!legal(g).duel)
        assert.ok(!act(g, 'duel', 1))
        g.players[0].bank = cost
        assert.ok(legal(g).duel)
        assert.ok(!act(g, 'duel', 0))
        assert.ok(act(g, 'duel', 1))
        assert.equal(g.players[0].bank, 0)
        assert.equal(g.players[0].seen, seen)
        assert.equal(g.players[1].bank, otherBank)
        assert.equal(g.pot, pot + cost)
        assert.equal(g.log.at(-1).amount, cost)
        assert.equal(g.stake, stake)
        assert.equal(g.turn, 2)
      }
})
test('淘汰未行动座位后正常换轮，连续跟注 50 轮不开牌，同点比牌发起者输', () => {
  const g = start(3)
  g.players[0].hand = [0, 1, 2]
  g.players[1].hand = [13, 14, 15]
  g.players[2].hand = [12, 18, 27]
  for (let i = 0; i < 3; i++) assert.ok(act(g, 'call'))
  assert.ok(act(g, 'duel', 2))
  assert.ok(act(g, 'call'))
  assert.equal(g.round, 3)
  for (let i = 0; i < 100; i++) assert.ok(act(g, 'call'))
  assert.equal(g.round, 53)
  assert.equal(g.turn, 0)
  assert.deepEqual(g.winners, [])
  const bank = g.players[1].bank
  assert.ok(act(g, 'duel', 1))
  assert.deepEqual(g.winners, [1])
  assert.equal(g.players[1].bank, bank + g.pot)
  assert.equal(g.turn, -1)
  assert.ok(!act(g, 'fold'))
  assert.equal(
    g.players.reduce((s, p) => s + p.bank, 0),
    3 * INITIAL,
  )
  const next = start(3, 4, g)
  assert.equal(next.turn, 1)
  assert.equal(next.number, 2)
})
test('长局中电脑仍可用强牌主动比牌', () => {
  const g = start(2)
  g.round = 100
  g.players[0].hand = [12, 25, 38]
  assert.ok(act(g, 'look'))
  assert.deepEqual(bot(g, () => 0.8), ['duel', 1])
})
test('全人数随机模拟，牌面、角色唯一，积分守恒，每局均能结束', () => {
  let seed = 42
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let n = 2; n <= 12; n++)
    for (let k = 0; k < 120; k++) {
      const g = start(n, k % 12, null, rng)
      assert.equal(g.players[0].id, k % 12)
      assert.equal(new Set(g.players.map((p) => p.id)).size, n)
      assert.equal(new Set(g.players.flatMap((p) => p.hand)).size, n * 3)
      let steps = 0
      while (!g.winners.length) {
        assert.ok(g.pending <= live(g).length && g.pending > 0)
        assert.ok(!g.players[g.turn].out)
        // Each seat can look and fold once. Every other action spends at least one ante.
        assert.ok(++steps <= n * (INITIAL / ANTE + 2))
        assert.ok(act(g, ...bot(g, rng)))
        assert.equal(
          g.players.reduce((s, p) => s + p.bank, 0) + (g.winners.length ? 0 : g.pot),
          n * INITIAL,
        )
        assert.ok(g.players.every((p) => p.bank >= 0))
        assert.ok(g.stake === 10 || g.stake === 20)
        assert.equal(
          g.pot,
          g.players.reduce((s, p) => s + p.bet, 0),
        )
      }
      assert.deepEqual(g.winners, live(g))
      assert.equal(g.winners.length, 1)
    }
})
test('余额不足时只能看牌或弃牌，盲注无法跟注时禁止比牌', () => {
  const g = start(2)
  g.players[0].bank = 3
  assert.deepEqual(legal(g), { look: true, fold: true, call: false, duel: false, raises: [] })
  act(g, 'fold')
  assert.deepEqual(g.winners, [1])
})
test('穷举 22,100 种手牌并核对每一种牌型的组合数', () => {
  const totals = Array(6).fill(0)
  for (let a = 0; a < 50; a++)
    for (let b = a + 1; b < 51; b++)
      for (let c = b + 1; c < 52; c++) {
        totals[score([a, b, c])[0]]++
      }
  assert.deepEqual(totals, [16440, 3744, 720, 1096, 48, 52])
})
