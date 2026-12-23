import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { createChenlong, loadChenlong } from '../src/chenlong.js'
import { CHENLONG, names } from '../src/identity.js'

const bytes = readFileSync(new URL('../assets/chenlong/Chenlong.glb', import.meta.url))
const asset = await loadChenlong('data:model/gltf-binary;base64,' + bytes.toString('base64'))
const position = (model, joint) => model.getObjectByName(joint).getWorldPosition(new Vector3())

test('辰龙选角站姿与牌桌坐姿使用独立骨骼，保留顶点色', () => {
  assert.equal(names[CHENLONG], '辰龙')
  const table = createChenlong(asset, true)
  const preview = createChenlong(asset, false)
  const mesh = (root) => root.getObjectByProperty('isSkinnedMesh', true)
  assert.ok(mesh(table.model).material.vertexColors)
  assert.equal(mesh(table.model).geometry, mesh(preview.model).geometry)
  assert.notEqual(mesh(table.model).skeleton.bones[0], mesh(preview.model).skeleton.bones[0])
  const hand = position(preview.model, 'GripR')
  assert.ok(hand.z < 0.4 && position(table.model, 'GripR').z > 1)
  table.pose(1, 0, 0.45, true, 0, -0.1)
  assert.deepEqual(position(preview.model, 'GripR'), hand)
})

test('辰龙逐张看牌抬左爪，下注从右爪推出，切局立即复位且转头不累积', () => {
  const { model, grip, pose } = createChenlong(asset, true)
  const left = position(model, 'GripL')
  const right = position(model, 'GripR')
  assert.equal(grip, model.getObjectByName('GripR'))
  pose(0, 0.5, 0, false, 0, 0)
  assert.ok(position(model, 'GripL').y > left.y + 0.1)
  pose(0, 0.75, 0.42, false, 0, 0)
  assert.ok(position(model, 'GripR').z > right.z + 0.08)
  pose(0, 0, 0, true, 0.1, -0.1)
  const eye = position(model, 'EyeR')
  pose(0, 0, 0, true, 0.1, -0.1)
  assert.deepEqual(position(model, 'EyeR'), eye)
  pose(0, 0, 0, false, 0, 0)
  assert.deepEqual(position(model, 'GripL'), left)
  assert.deepEqual(position(model, 'GripR'), right)
})
