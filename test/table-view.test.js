import test from 'node:test'
import assert from 'node:assert/strict'
import { start, act, look } from '../src/game.js'
import { seatOrder, staticSeats, tableSeats, visibleHands } from '../src/table-view.js'

test('空桌、等待、旁观和 2～12 人座次只旋转显示位置', () => {
  assert.deepEqual(tableSeats(0, -1), [])
  assert.deepEqual(visibleHands({ waiting: true, players: [{}] }, 0, true), [])
  for (let n = 1; n <= 12; n++) {
    const order = Array.from({ length: n }, (_, i) => i)
    assert.deepEqual(seatOrder(n, -1), order)
    assert.equal(
      tableSeats(n, -1).some((p) => p.self),
      false,
    )
    for (const me of order) {
      const slots = seatOrder(n, me)
      assert.deepEqual(
        slots.toSorted((a, b) => a - b),
        order,
      )
      assert.equal(slots[me], 0)
      assert.equal(slots[(me + 1) % n], 1 % n)
      const seats = tableSeats(n, me)
      assert.ok(seats[me].self && seats[me].near)
      assert.equal(seats.filter((p) => p.self).length, 1)
      assert.deepEqual(staticSeats(n, me)[me], staticSeats(n, 0)[0])
      for (const p of seats) assert.ok(Math.hypot(p.cardX / 670, p.cardZ / 549) < 0.9)
    }
  }
})

test('单机只翻开已看的本人牌、主动比牌的对手牌和结算牌', () => {
  const g = start(3, 3)
  const revealed = new Set()
  const read = () => visibleHands(g, 0, false, revealed)
  const [mine, other, hidden] = g.players.map((p) => p.hand)
  assert.deepEqual(read(), [null, null, null])
  assert.ok(look(g, 0, 1))
  assert.deepEqual(read(), [[null, mine[1], null], null, null])
  act(g, 'look')
  act(g, 'call')
  act(g, 'look')
  act(g, 'call')
  act(g, 'look')
  act(g, 'call')
  assert.deepEqual(read(), [mine, null, null])
  assert.equal(act(g, 'duel', 1), true)
  revealed.add(1)
  assert.deepEqual(read(), [mine, other, null])
  act(g, 'fold')
  assert.deepEqual(read(), [mine, other, hidden])
})

test('联机原样采用服务端过滤的手牌，已看、出局、结算均不可推断暗牌', () => {
  const g = { players: [{ hand: null, seen: true, out: '弃牌' }, { hand: [0, 3, 4] }], winners: [1] }
  assert.deepEqual(visibleHands(g, -1, true), [null, [0, 3, 4]])
})
