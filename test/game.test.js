import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, act, live, legal, price, score, compare, bot, INITIAL, MAX_ROUNDS } from '../src/game.js'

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
test('看牌不跳过回合，明注翻倍，首轮禁比，发起比牌同点输', () => {
  const g = start(2)
  assert.ok(!act(g, 'duel', 1))
  assert.ok(!act(g, 'raise', 11))
  assert.ok(act(g, 'look'))
  assert.equal(g.turn, 0)
  assert.ok(!act(g, 'look'))
  assert.equal(price(g), 20)
  assert.ok(act(g, 'raise', 30))
  assert.equal(price(g), 30)
  assert.ok(act(g, 'call'))
  assert.equal(g.round, 2)
  assert.equal(g.pot, 110)
  assert.ok(!act(g, 'duel', 0))
  g.players[0].hand = [0, 1, 2]
  g.players[1].hand = [13, 14, 15]
  act(g, 'duel', 1)
  assert.deepEqual(g.winners, [1])
  assert.equal(g.pot, 230)
  assert.equal(g.players[1].bank, INITIAL + 190)
  assert.ok(!act(g, 'fold'))
})
test('比掉本轮未行动座位不会多走一手，第十轮平分底池', () => {
  const g = start(3)
  g.players[0].hand = [0, 1, 2]
  g.players[1].hand = [13, 14, 15]
  g.players[2].hand = [12, 18, 27]
  for (let i = 0; i < 3; i++) act(g, 'call')
  act(g, 'duel', 2)
  act(g, 'call')
  assert.equal(g.round, 3)
  while (!g.winners.length) act(g, 'call')
  assert.equal(g.round, MAX_ROUNDS)
  assert.deepEqual(g.winners, [0, 1])
  assert.equal(
    g.players.reduce((s, p) => s + p.bank, 0),
    3 * INITIAL,
  )
  const next = start(3, 4, g)
  assert.equal(next.turn, 1)
  assert.equal(next.number, 2)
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
        assert.ok(++steps <= n * (MAX_ROUNDS + 1))
        assert.ok(act(g, ...bot(g, rng)))
        assert.equal(
          g.players.reduce((s, p) => s + p.bank, 0) + (g.winners.length ? 0 : g.pot),
          n * INITIAL,
        )
        assert.ok(g.players.every((p) => p.bank >= 0))
        assert.equal(
          g.pot,
          g.players.reduce((s, p) => s + p.bet, 0),
        )
      }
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
