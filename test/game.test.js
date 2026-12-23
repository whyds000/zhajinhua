import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  start,
  startHand,
  act,
  look,
  viewedHand,
  live,
  legal,
  price,
  score,
  compare,
  bot,
  INITIAL,
  ANTE,
  NATURAL_SINGLE_RATE,
} from '../src/game.js'

function seededRandom(seed = 42) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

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
test('逐张查看独立于回合，兼容整手旧档，弃牌或结算后不可再翻', () => {
  const g = start(3)
  const p = g.players[1]
  p.hand = [4, 0, 18]
  for (const i of [null, -1, 3, 1.5, '0']) assert.equal(look(g, 1, i), false)
  assert.equal(look(g, -1, 0), false)
  assert.ok(look(g, 1, 1))
  assert.deepEqual(viewedHand(p), [null, 0, null])
  assert.equal(look(g, 1, 1), false)
  assert.ok(look(g, 1, 0))
  assert.deepEqual(viewedHand(p), [4, 0, null])
  assert.deepEqual([g.turn, g.round, g.pending, g.pot, g.stake, p.bank], [0, 1, 3, 30, 10, 9990])
  assert.deepEqual(g.log.slice(1), [{ kind: 'look', seat: 1, round: 1 }])
  assert.ok(act(g, 'fold'))
  assert.ok(legal(g).look)
  assert.ok(act(g, 'fold'))
  assert.equal(look(g, 1), false)
  assert.equal(look(g, 2, 1), false)
  const next = start(3, 4, g)
  assert.ok(next.players.every((p) => !p.seen && viewedHand(p) === null))
  const old = next.players[1]
  delete old.seenMask
  assert.equal(viewedHand(old), null)
  old.seen = true
  assert.deepEqual(viewedHand(old), old.hand)
  assert.equal(look(next, 1, 2), false)
})

test('0～3 张在各档明注下的跟注、加注、比牌和余额边界', () => {
  for (const [stake, blind, blindRaises, seenRaises] of [
    [10, 10, [20], [20, 40]],
    [20, 10, [20], [40]],
    [40, 20, [], []],
  ]) {
    for (let count = 0; count <= 3; count++) {
      const g = start(3)
      g.round = 2
      g.stake = stake
      for (const i of [1, 0, 2].slice(0, count)) assert.ok(look(g, 0, i))
      const cost = count ? stake : blind
      assert.equal(price(g), cost)
      assert.deepEqual(legal(g).raises, count ? seenRaises : blindRaises)
      assert.equal(legal(g).look, count < 3)
      const duel = structuredClone(g)
      assert.ok(act(duel, 'duel', 1))
      assert.equal(duel.pot, 30 + cost)
      g.players[0].bank = cost - 1
      assert.equal(legal(g).call, false)
      assert.equal(legal(g).duel, false)
      g.players[0].bank = cost
      assert.ok(act(g, 'call'))
      assert.equal(g.players[0].bank, 0)
      assert.equal(g.players[0].hasBetBlind, !count)
    }
  }
})

test('明闷注各自翻倍到精确上限，余额只过滤档位，单机仍是 40', () => {
  assert.equal(start(2).stakeLimit, 40)
  for (const [limit, blind, seen] of [
    [20, [], [20]],
    [40, [20], [20, 40]],
    [80, [20, 40], [20, 40, 80]],
    [100, [20, 40, 50], [20, 40, 80, 100]],
    [200, [20, 40, 80, 100], [20, 40, 80, 160, 200]],
    [500, [20, 40, 80, 160, 250], [20, 40, 80, 160, 320, 500]],
  ]) {
    const g = startHand([{ bank: 1000 }, { bank: 1000 }], 1, 1, Math.random, null, limit)
    assert.equal(g.stake, 10)
    assert.deepEqual(legal(g).raises, blind)
    assert.ok(!act(g, 'raise', limit))
    assert.ok(look(g, 0, 1))
    assert.deepEqual(legal(g).raises, seen)
    g.players[0].bank = limit - 1
    assert.deepEqual(legal(g).raises, seen.slice(0, -1))
    assert.ok(!act(g, 'raise', limit - 1))
    assert.ok(!act(g, 'raise', limit))
    g.players[0].bank = limit
    assert.ok(act(g, 'raise', limit))
    assert.equal(g.players[0].bank, 0)
    assert.equal(price(g), limit / 2)
    assert.deepEqual(legal(g).raises, [])
    assert.ok(act(g, 'call'))
    assert.equal(g.pot, 20 + limit + limit / 2)
    assert.equal(g.stake, limit)
  }
})

test('闷牌加到非翻倍上限后，跟注和比牌仍按翻开第一张牌前后的价格扣款', () => {
  const g = startHand([{ bank: 1000 }, { bank: 1000 }], 1, 1, Math.random, null, 100)
  assert.ok(act(g, 'raise', 40))
  assert.equal(g.stake, 80)
  assert.deepEqual(legal(g).raises, [50])
  assert.ok(act(g, 'raise', 50))
  assert.equal(g.stake, 100)
  assert.equal(price(g), 50)
  assert.deepEqual(legal(g).raises, [])
  const blind = structuredClone(g)
  assert.ok(act(blind, 'duel', 1))
  assert.equal(blind.log.at(-2).amount, 50)
  assert.ok(look(g, 0, 2))
  assert.equal(price(g), 100)
  assert.deepEqual(legal(g).raises, [])
  assert.ok(act(g, 'call'))
  assert.equal(g.players[0].bank, 850)
  assert.ok(look(g, 1, 0))
  assert.ok(act(g, 'duel', 0))
  assert.equal(g.log.at(-2).amount, 100)
})

test('先闷跟再看一张保留加付，先看一张再跟不算闷注', () => {
  for (const blind of [true, false]) {
    const g = start(2)
    g.players[0].hand = [0, 13, 26]
    if (!blind) look(g, 0, 1)
    act(g, 'call')
    if (blind) look(g, 0, 1)
    act(g, 'fold')
    assert.equal(!!g.log.at(-1).bonus, blind)
  }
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
test('未设置概率或恢复自然发牌时沿用原洗牌顺序，拒绝无效概率', () => {
  const original = start(4, 4, null, seededRandom())
  assert.deepEqual(original.players.map((p) => p.hand), [
    [28, 4, 13],
    [1, 18, 10],
    [38, 5, 20],
    [45, 35, 42],
  ])
  assert.deepEqual(start(4, 4, null, seededRandom(), null), original)
  for (const rate of [-1, 101, 1.2, '20', NaN])
    assert.throws(() => start(4, 4, null, seededRandom(), rate), RangeError)
})
test('单牌概率 0% 和 100% 对全桌有效，2～12 人共用一副牌，固定随机值也能发完', () => {
  for (const rng of [seededRandom(), () => 0.999999])
    for (let count = 2; count <= 12; count++)
      for (const rate of [0, 100]) {
        const { players } = start(count, 4, null, rng, rate)
        const cards = players.flatMap((p) => p.hand)
        assert.equal(new Set(cards).size, count * 3)
        assert.ok(cards.every((card) => Number.isInteger(card) && card >= 0 && card < 52))
        for (const { hand } of players) {
          assert.equal(hand.length, 3)
          assert.equal(score(hand)[0] === 0, rate === 100)
        }
      }
})
test('满桌各座位的单牌比例接近设定值，同局可同时出现单牌与其他牌型', () => {
  const rng = seededRandom()
  const games = 2000
  for (const rate of [20, 50, 85]) {
    const singles = Array(12).fill(0)
    let mixed = 0
    for (let i = 0; i < games; i++) {
      const { players } = start(12, 4, null, rng, rate)
      assert.equal(new Set(players.flatMap((p) => p.hand)).size, 36)
      const flags = players.map((p) => score(p.hand)[0] === 0)
      if (flags.includes(true) && flags.includes(false)) mixed++
      flags.forEach((single, seat) => {
        if (single) singles[seat]++
      })
    }
    assert.ok(mixed > games / 2)
    for (const count of singles) assert.ok(Math.abs((count / games) * 100 - rate) < 5)
    const total = singles.reduce((sum, count) => sum + count, 0)
    assert.ok(Math.abs((total / (games * 12)) * 100 - rate) < 1)
  }
})
test('全人数随机模拟，牌面、角色唯一，积分守恒，每局均能结束', () => {
  const rng = seededRandom()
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
  assert.equal(NATURAL_SINGLE_RATE, (totals[0] / 22100) * 100)
})
