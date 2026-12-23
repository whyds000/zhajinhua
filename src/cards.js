import * as T from 'three'
import { face, suit, SUITS } from './game.js'

const width = 54,
  height = 76,
  halfThickness = 0.8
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
  let seat, folded, visible, liftAt, dealing
  function set(p, hand, out, deal, animateAt) {
    seat = p
    fan.visible = shade.visible = !!p && hand !== undefined
    if (!fan.visible) return
    if (!visible || animateAt == null) liftAt = animateAt
    visible = !!hand
    folded = out && !visible
    dealing = deal
    const scale = p.self ? 1.62 : 1
    fan.scale.setScalar(scale)
    shade.scale.setScalar(scale)
    shade.position.set(p.cardX, 0.5, p.cardZ + 4)
    for (const slot of slots) {
      const value = hand?.[slot.j + 1] ?? null
      if (value !== slot.value || animateAt == null) slot.flipAt = value == null ? null : animateAt
      slot.value = value
      slot.face.material = value == null ? paper : front(value)
    }
  }
  function pose(now) {
    if (!fan.visible) return false
    const { cardX, cardZ, tilt, self } = seat
    const angle = visible ? (self ? 0.74 : 0.44) : 0
    const pitch = angle * (liftAt == null ? 1 : T.MathUtils.smootherstep(now - liftAt, 0, 360))
    // The near edge is the hinge. Fan layers stay clear of the felt throughout the flip.
    const lift = Math.sin(pitch) * (y + 8) * fan.scale.x
    fan.position.set(cardX, 2 + lift, cardZ + (1 - Math.cos(pitch)) * y * fan.scale.x)
    fan.rotation.set(pitch - Math.PI / 2, tilt, 0, 'YXZ')
    shade.visible = !dealing || now - dealing > 280
    let moving = false
    for (const { pivot, card, face, reverse, j, value, flipAt } of slots) {
      const shown = value != null
      const flip = flipAt == null ? 1 : T.MathUtils.smootherstep(now - flipAt, 0, 360)
      const progress = dealing ? T.MathUtils.smootherstep(now - dealing - (j + 1) * 125, 0, 340) : 1
      if (progress < 1 || flip < 1) moving = true
      const travel = 1 - progress
      const spread = folded ? 10 : visible ? 39 : 33
      pivot.visible = progress > 0
      pivot.position.set(
        j * spread * progress - (travel * cardX) / fan.scale.x,
        (travel * cardZ) / fan.scale.x - j * j * 3,
        (j + 1) * 2.2 + 25 * travel + Math.sin(flip * Math.PI) * 31,
      )
      pivot.rotation.z = -j * (folded ? 0.065 : self ? 0.14 : 0.17) + travel * 1.4
      card.rotation.y = Math.PI * (shown ? 1 - flip : 1)
      // Both table cameras are above the felt. Only a turning card needs both sides.
      face.visible = shown
      reverse.visible = !shown || flip < 1
    }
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
  return { fan, shade, set, pose, bounds, moving: false }
}
