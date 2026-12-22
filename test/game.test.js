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
test('底注和看牌不涨价，全桌明牌可一直跟 10，第二轮只花 10 比牌', () => {
  const g = start(3)
  for (const p of g.players) {
    assert.ok(act(g, 'look'))
    assert.equal(price(g), 10)
    assert.deepEqual(legal(g).raises, [20, 40])
    assert.equal(p.bank, INITIAL - ANTE)
    assert.ok(act(g, 'call'))
    assert.equal(p.bank, INITIAL - 20)
  }
  assert.equal(g.pot, 60)
  assert.equal(g.stake, 10)
  assert.ok(act(g, 'duel', 1))
  assert.equal(g.log.at(-1).amount, 10)
  assert.equal(g.pot, 70)
  assert.equal(price(g), 10)
})
test('前两家明牌下 20，后手能闷 10 保持原价，也能闷 20 抬至 40', () => {
  for (const blind of [10, 20]) {
    const g = start(4)
    assert.ok(act(g, 'look'))
    assert.ok(act(g, 'raise', 20))
    assert.equal(g.log.at(-1).amount, 20)
    assert.ok(act(g, 'look'))
    assert.equal(price(g), 20)
    assert.deepEqual(legal(g).raises, [40])
    assert.ok(act(g, 'call'))
    assert.equal(price(g), 10)
    assert.deepEqual(legal(g).raises, [20])
    assert.ok(!act(g, 'raise', 40))
    assert.ok(blind === 10 ? act(g, 'call') : act(g, 'raise', 20))
    assert.equal(g.pot, 80 + blind)
    assert.equal(price(g), blind)
    assert.ok(act(g, 'look'))
    assert.equal(price(g), 2 * blind)
  }
})
test('首家闷 10 后再看牌或弃牌，明注 20 保留到本局结束', () => {
  const g = start(3)
  assert.ok(act(g, 'call'))
  for (let i = 0; i < 2; i++) {
    assert.ok(act(g, 'look'))
    assert.ok(act(g, 'call'))
  }
  assert.equal(g.round, 2)
  assert.ok(act(g, 'look'))
  assert.equal(price(g), 20)
  assert.ok(act(g, 'fold'))
  assert.equal(price(g), 20)
  assert.ok(act(g, 'duel', 2))
  assert.equal(g.pot, 100)
  const next = start(3, 4, g)
  assert.ok(act(next, 'look'))
  assert.equal(price(next), 10)
})
test('未闷牌也能明牌逐档或直接加至 40，按实际金额校验余额', () => {
  for (const step of [false, true]) {
    const g = start(3)
    assert.ok(act(g, 'look'))
    if (step) {
      assert.ok(act(g, 'raise', 20))
      assert.ok(act(g, 'look'))
    }
    const p = g.players[g.turn]
    p.bank = 39
    assert.deepEqual(legal(g).raises, step ? [] : [20])
    assert.ok(!act(g, 'raise', 40))
    assert.equal(g.stake, step ? 20 : 10)
    p.bank = 40
    assert.ok(act(g, 'raise', 40))
    assert.equal(p.bank, 0)
    assert.equal(g.stake, 40)
    assert.equal(price(g), 20)
    assert.deepEqual(legal(g).raises, [])
  }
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
  assert.deepEqual(legal(g).raises, [40])
  for (const stake of [10, 11, 20, 30, 50, 100]) assert.ok(!act(g, 'raise', stake))
  assert.ok(act(g, 'raise', 40))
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
test('有闷注后双方交叉比牌，只有发起人支付跟注额，余额刚好时可比', () => {
  for (const blind of [10, 20])
    for (const seen of [false, true])
      for (const otherSeen of [false, true]) {
        const g = start(3)
        g.players[0].hand = [0, 13, 26]
        g.players[1].hand = [1, 3, 6]
        if (seen) assert.ok(act(g, 'look'))
        assert.ok(act(g, 'call'))
        if (otherSeen) assert.ok(act(g, 'look'))
        assert.ok(act(g, 'call'))
        assert.ok(blind === 20 ? act(g, 'raise', 20) : act(g, 'call'))
        const cost = seen ? 2 * blind : blind,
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
        assert.equal(g.stake, 2 * blind)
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
  assert.equal(g.players[1].bank, bank + g.pot + 40)
  assert.deepEqual(g.log.at(-1).bonus.payments, [20, 0, 20])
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
test('5 人局闷跟后看牌，顺金赢下最后一次比牌，含弃牌者在内每家另付 40', () => {
  const g = start(5)
  g.players[0].hand = [12, 0, 1] // 同花 A23
  g.players[1].hand = [4, 7, 10]
  assert.ok(act(g, 'call'))
  assert.ok(act(g, 'call'))
  for (let i = 0; i < 3; i++) assert.ok(act(g, 'fold'))
  assert.ok(act(g, 'look'))
  assert.ok(act(g, 'duel', 1))
  const end = g.log.at(-1)
  assert.deepEqual(end.bonus, { type: '顺金', perLoser: 40, payments: [0, 40, 40, 40, 40], total: 160 })
  assert.equal(g.pot, 90)
  assert.equal(end.amount, 250)
  assert.deepEqual(g.players.map((p) => p.bank), [10210, 9940, 9950, 9950, 9950])
  assert.ok(!act(g, 'fold'))
  const next = start(5, 4, g)
  assert.equal(next.players[0].bank, 10200)
  next.players[0].hand = [0, 13, 26]
  for (let i = 0; i < 4; i++) assert.ok(act(next, 'fold'))
  assert.equal(next.log.at(-1).bonus, undefined)
  assert.equal(next.players[0].bank, 10250)
})
test('6 人局电脑闷加后拿飞机，其他人全部弃牌，每家另付 50', () => {
  const g = start(6, 9)
  g.players[1].hand = [0, 13, 26]
  assert.ok(act(g, 'fold'))
  assert.ok(act(g, 'raise', 20))
  for (let i = 0; i < 4; i++) assert.ok(act(g, 'fold'))
  assert.deepEqual(g.winners, [1])
  assert.equal(g.pot, 80)
  assert.equal(g.log.at(-1).bonus.total, 250)
  assert.equal(g.log.at(-1).amount, 330)
  assert.deepEqual(g.players.map((p) => p.bank), [9940, 10300, 9940, 9940, 9940, 9940])
})
test('只有最终赢家可收额外积分，直接看牌或闷到普通金花都不触发', () => {
  for (const [hand, seen] of [[[3, 16, 29], true], [[10, 11, 12], true], [[1, 5, 9], false]]) {
    const g = start(3)
    g.players[0].hand = [0, 13, 26]
    g.players[1].hand = hand
    g.players[2].hand = [4, 8, 15]
    assert.ok(act(g, 'call'))
    if (seen) assert.ok(act(g, 'look'))
    assert.ok(act(g, 'call'))
    assert.ok(act(g, 'call'))
    assert.ok(act(g, 'duel', 2))
    assert.deepEqual(g.winners, [])
    assert.equal(g.players[2].bank, INITIAL - 20)
    assert.ok(act(g, 'call'))
    assert.ok(act(g, 'fold'))
    assert.deepEqual(g.winners, [1])
    assert.equal(g.log.at(-1).bonus, undefined)
    assert.equal(g.players[1].bank, INITIAL - g.players[1].bet + g.pot)
  }
})
test('额外支付以各自余额为限，赢家只收实付积分，不改变底池或下注额', () => {
  const g = start(4)
  g.players[0].hand = [10, 11, 12]
  g.players[1].bank = 0
  g.players[2].bank = 10
  assert.ok(act(g, 'call'))
  for (let i = 0; i < 3; i++) assert.ok(act(g, 'fold'))
  assert.deepEqual(g.log.at(-1).bonus.payments, [0, 0, 10, 30])
  assert.equal(g.log.at(-1).bonus.total, 40)
  assert.equal(g.pot, 50)
  assert.deepEqual(g.players.map((p) => p.bet), [20, 10, 10, 10])
  assert.deepEqual(g.players.map((p) => p.bank), [10070, 0, 0, 9960])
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
        const previousStake = g.stake
        assert.ok(act(g, ...bot(g, rng)))
        assert.equal(
          g.players.reduce((s, p) => s + p.bank, 0) + (g.winners.length ? 0 : g.pot),
          n * INITIAL,
        )
        assert.ok(g.players.every((p) => p.bank >= 0))
        assert.ok([10, 20, 40].includes(g.stake) && g.stake >= previousStake)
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
