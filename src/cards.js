import * as T from 'three'
import { face, suit, SUITS } from './game.js'

const width = 54,
  height = 76,
  halfThickness = 0.8
const dealSpacing = 125,
  travelTime = 340
export const dealDuration = 2 * dealSpacing + travelTime
const outline = new T.Shape()
const x = width / 2,
  y = height / 2,
  r = 3
outline.moveTo(-x + r, -y)
outline.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
outline.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
outline.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r)
outline.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y)
const stock = new T.ExtrudeGeometry(outline, {
  depth: halfThickness * 2,
  bevelEnabled: false,
  curveSegments: 3,
})
stock.translate(0, 0, -halfThickness)
// Only draw the rim. The textured faces replace the extrusion's two lids so
// the depth buffer never has to distinguish paper from ink at the same pixel.
const rim = stock.groups.find((group) => group.materialIndex === 1)
stock.setDrawRange(rim.start, rim.count)
const paper = new T.MeshBasicMaterial({ color: 0xe3be91 })
const surface = new T.ShapeGeometry(outline, 3)
const uv = surface.attributes.uv
for (let i = 0; i < uv.count; ++i) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height + 0.5)

// At most 52 textures for the lifetime of the table. Backs never carry private face data.
const fronts = new Map()
function front(card) {
  if (!fronts.has(card)) {
    const tile = document.createElement('canvas')
    tile.width = 180
    tile.height = 252
    const c = tile.getContext('2d')
    c.fillStyle = '#fff9e9'
    c.fillRect(0, 0, 180, 252)
    c.strokeStyle = '#e9c183'
    c.lineWidth = 3
    c.strokeRect(4, 4, 172, 244)
    c.fillStyle = suit(card) % 2 ? '#c51c25' : '#13213a'
    c.textAlign = 'center'
    c.font = 'bold 74px Georgia, serif'
    c.fillText(face(card), 45, 71, 71)
    c.font = '62px Georgia, serif'
    c.fillText(SUITS[suit(card)], 45, 132)
    c.font = '124px Georgia, serif'
    c.fillText(SUITS[suit(card)], 113, 219)
    const map = new T.CanvasTexture(tile)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    fronts.set(card, new T.MeshBasicMaterial({ map }))
  }
  return fronts.get(card)
}

export function makeHand(back, shadow) {
  const fan = new T.Group()
  const shade = new T.Mesh(new T.PlaneGeometry(208, 124), shadow)
  shade.rotation.x = -Math.PI / 2
  const slots = [-1, 0, 1].map((j) => {
    const card = new T.Mesh(stock, paper)
    const reverse = new T.Mesh(surface, back)
    reverse.rotation.y = Math.PI
    reverse.position.z = -halfThickness
    const face = new T.Mesh(surface, paper)
    face.position.z = halfThickness
    card.add(face, reverse)
    const pivot = new T.Group()
    pivot.add(card)
    fan.add(pivot)
    return { pivot, card, face, reverse, j, value: null, flipAt: null }
  })
  let seat, folded, visible, liftAt, dealing, foldAt, duelAt
  // A fold or duel can arrive together with the showdown. Keep the gesture
  // independent of which faces the recipient is allowed to see.
  function gesture(kind, now) {
    if (kind === 'fold') foldAt = now
    if (kind === 'duel') duelAt = now
  }
  function set(p, hand, out, deal, animateAt) {
    seat = p
    if (animateAt == null) foldAt = duelAt = null
    fan.visible = shade.visible = !!p && hand !== undefined
    if (!fan.visible) return
    if (folded && !out && animateAt != null) foldAt = Math.max(foldAt ?? -Infinity, animateAt - 245)
    const revealAt = foldAt == null ? animateAt : Math.max(animateAt, foldAt + 220)
    if (!visible || animateAt == null) liftAt = revealAt
    visible = !!hand
    folded = !!out
    dealing = deal
    const scale = p.self ? 1.62 : 1
    fan.scale.setScalar(scale)
    shade.scale.setScalar(scale)
    for (const slot of slots) {
      const value = hand?.[slot.j + 1] ?? null
      if (value !== slot.value || animateAt == null) slot.flipAt = value == null ? null : revealAt
      slot.value = value
      slot.face.material = value == null ? paper : front(value)
    }
  }
  const edge = new T.Vector3()
  function pose(now, paw, hold = 0) {
    if (!fan.visible) return false
    const { cardX, cardZ, tilt, self } = seat
    const step = (start, duration) => (start == null ? 1 : T.MathUtils.smootherstep(now - start, 0, duration))
    const duelProgress = step(duelAt, 460)
    const duel = duelProgress === 1 ? 0 : Math.sin(Math.PI * duelProgress)
    const gather = step(foldAt, 245)
    const release = foldAt == null ? 1 : step(foldAt + 245, 260)
    const fold = folded ? gather : gather * (1 - release)
    const open = visible ? step(liftAt, 360) : 0
    const pitch = (self ? 0.74 : 0.44) * open * (1 - fold) + 0.16 * duel
    const reach = 1 - 0.095 * fold - 0.13 * duel
    // The near edge is the hinge. Fan layers stay clear of the felt throughout the flip.
    const lift = Math.sin(pitch) * (y + 8) * fan.scale.x
    fan.position.set(
      cardX * reach,
      2 + lift + 18 * duel,
      cardZ * reach + (1 - Math.cos(pitch)) * y * fan.scale.x,
    )
    fan.rotation.set(pitch - Math.PI / 2, tilt, 0, 'YXZ')
    shade.visible = !dealing || now - dealing > 280
    let moving = duelProgress < 1 || (folded ? gather : release) < 1
    for (const { pivot, card, face, reverse, j, value, flipAt } of slots) {
      const shown = value != null
      const flip = step(flipAt, 360)
      const progress = dealing == null ? 1 : step(dealing + (j + 1) * dealSpacing, travelTime)
      if (progress < 1 || flip < 1) moving = true
      const travel = 1 - progress
      // Known cards remain readable after folding. Never turn up an unknown face.
      const spread = T.MathUtils.lerp(33 + 6 * open, visible && folded ? 31 : 10, fold)
      pivot.visible = progress > 0
      pivot.position.set(
        j * spread * progress - (travel * cardX) / fan.scale.x,
        (travel * cardZ) / fan.scale.x - j * j * 3,
        (j + 1) * 2.2 + 25 * travel + Math.sin(flip * Math.PI) * 31,
      )
      pivot.rotation.z = -j * T.MathUtils.lerp(self ? 0.14 : 0.17, 0.065, fold) + travel * 1.4
      card.rotation.y = Math.PI * (shown ? 1 - flip : 1)
      // Both table cameras are above the felt. Only a turning card needs both sides.
      face.visible = shown
      reverse.visible = !shown || flip < 1
    }
    // Match the edge of the fan to the moving fingertips. The grip is on the
    // fan, not the flipping face, so a second private peek cannot invert it.
    if (hold && paw && !folded && !duel) {
      const dx = seat.x - cardX,
        dz = seat.z - cardZ
      const u = dx * Math.cos(tilt) - dz * Math.sin(tilt)
      const v = dx * Math.sin(tilt) + dz * Math.cos(tilt)
      const border = Math.max(Math.abs(u) / 59, Math.abs(v) / 37)
      if (seat.near) edge.set(-63, -36, 0)
      else edge.set(u / border, -v / border, 0)
      edge.multiplyScalar(fan.scale.x).applyQuaternion(fan.quaternion)
      edge.subVectors(paw, edge)
      // Clear the raised rail while drawing the cards towards the player.
      edge.y = Math.max(edge.y, 23 + lift)
      fan.position.lerp(edge, hold)
    }
    shade.rotation.z = tilt
    shade.position.set(fan.position.x, 0.5, fan.position.z + 4)
    shade.scale.set(fan.scale.x * (1 - 0.5 * fold), fan.scale.x * (1 - 0.33 * open), 1)
    return moving
  }
  // Project the actual animated corners, so the look target follows the raised cards.
  const corner = new T.Vector3()
  const corners = [
    [-x, -y],
    [x, -y],
    [x, y],
    [-x, y],
  ]
  function bounds(project) {
    fan.updateMatrixWorld()
    const cards = slots.map(({ card, pivot }) => {
      const points = corners.map(([u, v]) => project(corner.set(u, v, 0).applyMatrix4(card.matrixWorld)))
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y)
      const left = Math.min(...xs),
        right = Math.max(...xs),
        top = Math.min(...ys),
        bottom = Math.max(...ys)
      return { left, right, top, bottom, points, visible: pivot.visible }
    })
    const left = Math.min(...cards.map((c) => c.left)),
      right = Math.max(...cards.map((c) => c.right))
    const top = Math.min(...cards.map((c) => c.top)),
      bottom = Math.max(...cards.map((c) => c.bottom))
    return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, cards }
  }
  return { fan, shade, set, pose, bounds, gesture, moving: false }
}
