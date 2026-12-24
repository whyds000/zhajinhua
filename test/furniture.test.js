import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, MeshBasicMaterial, Vector3 } from 'three'
import { makeChairs } from '../src/furniture.js'
import { floorY, seatHeight, seatScale, tableSeats } from '../src/table-view.js'

test('圈椅按材质复用，换人数和旁观时跟随座位，椅脚与阴影落在地面', () => {
  const shadow = new MeshBasicMaterial()
  const { group, arrange } = makeChairs(shadow)
  const parts = [...group.children]
  const transform = new Matrix4()
  const point = new Vector3()
  assert.equal(parts.length, 4)
  for (const [count, me] of [
    [0, -1],
    [12, 7],
    [6, -1],
    [2, 0],
    [0, -1],
  ]) {
    const layout = tableSeats(count, me)
    arrange(layout)
    for (const part of parts) {
      assert.equal(part.parent, group)
      assert.ok(part.isInstancedMesh)
      assert.equal(part.count, count)
      for (const [i, { x, z, yaw }] of layout.entries()) {
        part.getMatrixAt(i, transform)
        point.setFromMatrixPosition(transform)
        assert.ok(point.distanceTo(new Vector3(x, seatHeight, z)) < 0.001)
        point.set(0, 0, 1).transformDirection(transform)
        assert.ok(point.distanceTo(new Vector3(Math.sin(yaw), 0, Math.cos(yaw))) < 0.001)
      }
    }
  }
  const bottoms = parts.map(({ geometry, material }) => {
    geometry.computeBoundingBox()
    const y = seatHeight + geometry.boundingBox.min.y * seatScale
    if (material === shadow) assert.ok(y > floorY && y < floorY + 1)
    return y
  })
  assert.ok(Math.abs(Math.min(...bottoms) - floorY) < 0.001)
})
