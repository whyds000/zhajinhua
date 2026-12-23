import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { makeHand } from '../src/cards.js'
import { tableSeats } from '../src/table-view.js'

test('暗牌中央只有牌背，没有与贴图争抢深度的纸面', () => {
  const [seat] = tableSeats(12, 0)
  const back = new MeshBasicMaterial()
  const hand = makeHand(back, new MeshBasicMaterial())
  hand.set(seat, null, false)
  hand.pose(1000)
  hand.fan.updateMatrixWorld()
  const ray = new Raycaster(new Vector3(seat.cardX + 2, 200, seat.cardZ + 5), new Vector3(0, -1, 0))
  const hits = ray.intersectObject(hand.fan)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].object.material, back)
})

test('发牌延时和最后一张牌飞行期间持续请求绘制，落稳后停止', () => {
  const hand = makeHand(new MeshBasicMaterial(), new MeshBasicMaterial())
  hand.set(tableSeats(12, 0)[11], null, false, 1000)
  assert.equal(hand.pose(900), true)
  assert.equal(hand.pose(1500), true)
  assert.equal(hand.pose(1600), false)
  hand.set(null)
  assert.equal(hand.pose(1700), false)
})
