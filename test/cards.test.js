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

test('弃牌逐渐收拢，普通刷新不重播，重连和换局直接落在目标位置', () => {
  const hand = makeHand(new MeshBasicMaterial(), new MeshBasicMaterial())
  const seat = tableSeats(4, 1)[2]
  const spread = () => hand.fan.children[2].position.x
  hand.set(seat, null, false)
  hand.pose(0)
  const initial = spread()
  hand.gesture('fold', 100)
  hand.set(seat, null, true, null, 100)
  assert.equal(hand.pose(220), true)
  assert.ok(spread() < initial && spread() > 10)
  hand.set(seat, null, true, null, 230)
  assert.equal(hand.pose(350), false)
  assert.equal(spread(), 10)
  const position = hand.fan.position.clone()
  hand.set(seat, null, true)
  assert.equal(hand.pose(360), false)
  assert.deepEqual(hand.fan.position, position)
  hand.set(seat, null, false)
  assert.equal(hand.pose(380), false)
  assert.equal(spread(), initial)
})

test('双方比牌抬起暗牌，最后一手的收牌和公开复位可同时触发，切局中断动画', () => {
  const hand = makeHand(new MeshBasicMaterial(), new MeshBasicMaterial())
  const seat = tableSeats(2, 0)[0]
  hand.set(seat, null, false)
  hand.pose(0)
  const start = hand.fan.position.clone()
  hand.gesture('duel', 100)
  hand.gesture('fold', 290)
  hand.set(seat, null, false, null, 100)
  assert.equal(hand.pose(330), true)
  assert.ok(hand.fan.position.y > start.y && hand.fan.position.z < start.z)
  assert.equal(hand.pose(535), true)
  assert.equal(hand.fan.children[2].position.x, 10)
  assert.equal(hand.pose(810), false)
  assert.deepEqual(hand.fan.position, start)
  hand.gesture('duel', 900)
  assert.equal(hand.pose(990), true)
  hand.set(seat, null, false)
  assert.equal(hand.pose(995), false)
  assert.deepEqual(hand.fan.position, start)
})
