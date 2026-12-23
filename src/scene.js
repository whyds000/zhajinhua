import * as T from 'three'
import { createRoom } from './room.js'
import { batchFixtures } from './geometry.js'
import { makeHand } from './cards.js'
import { depth, floorY } from './table-view.js'
import { animal } from './zodiac.js'
import { CHENLONG } from './identity.js'
import { portrait } from './icons.js'
import { createChenlong, loadChenlong } from './chenlong.js'
import chenlongUrl from '../assets/chenlong/Chenlong.glb?url'

const tau = 2 * Math.PI
let chenlongAsset

// Preserve the seat or picker transform, including rotations made while the GLB loads.
async function attachChenlong(actor, seated, redraw) {
  try {
    chenlongAsset ??= loadChenlong(chenlongUrl)
    actor.dragon = createChenlong(await chenlongAsset, seated)
  } catch (error) {
    console.warn('辰龙模型加载失败，沿用原造型', error)
    return
  }
  actor.root.traverse((part) => part.geometry?.dispose())
  actor.root.clear().add(actor.dragon.model)
  actor.head = actor.eyes = actor.arms = null
  redraw()
}

const textureLoader = new T.TextureLoader()
function texture(url, onLoad) {
  const map = textureLoader.load(url, onLoad)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function canvasMap(size, paint) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  paint(tile.getContext('2d'), size)
  const map = new T.CanvasTexture(tile)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function disc(parent, r, z, material) {
  const mesh = new T.Mesh(new T.CircleGeometry(r, 192), material)
  mesh.position.z = z
  parent.add(mesh)
  return mesh
}
function cylinder(parent, rt, rb, h, z, material) {
  const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, rt > 100 ? 192 : 48, 1, true), material)
  mesh.rotation.x = Math.PI / 2
  mesh.position.z = z
  parent.add(mesh)
  return mesh
}
// Rotate a cross-section around the tabletop. The same radial UVs work for
// the flat felt, the recessed wood inlay and the rounded cushion above it.
function rail(onLoad) {
  const vertices = [],
    uv = [],
    indices = []
  const profile = [
    [0, 0],
    [0.91, 0],
    [0.915, 3],
    [0.922, 7],
    [0.933, 8],
    [0.94, 10],
    [0.947, 16],
    [0.957, 20],
    [0.97, 21],
    [0.978, 19],
    [0.986, 14],
    [0.99, 9],
    [0.995, 7],
    [1, 3],
  ]
  for (const [radius, height] of profile) {
    for (let i = 0; i <= 192; i++) {
      const x = radius * Math.cos((tau * i) / 192),
        y = radius * Math.sin((tau * i) / 192)
      const k = vertices.length / 3
      vertices.push(670 * x, 670 * y, height)
      uv.push(0.5 + x * 0.5, 0.5 + y * 0.5)
      if (radius && i) indices.push(k - 194, k - 1, k, k - 194, k, k - 193)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return new T.Mesh(
    geo,
    new T.MeshPhongMaterial({
      map: texture('./table.webp', onLoad),
      color: 0xc4d5f2,
      specular: 0x1c1112,
      shininess: 48,
    }),
  )
}
function table(onLoad) {
  const board = new T.Group()
  const edge = canvasMap(512, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, 0, s)
    for (const [offset, color] of [
      [0, '#411418'],
      [0.1, '#943622'],
      [0.27, '#451313'],
      [0.52, '#682316'],
      [0.97, '#36100f'],
      [1, '#190d13'],
    ])
      grad.addColorStop(offset, color)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = '#c67b3863'
    ctx.lineWidth = 9
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(64 + 128 * i, 262)
      ctx.scale(0.72, 1.6)
      ctx.rotate(Math.PI / 4)
      ctx.strokeRect(-56, -56, 112, 112)
      ctx.strokeRect(-25, -25, 50, 50)
      ctx.restore()
    }
  })
  edge.wrapS = T.RepeatWrapping
  edge.repeat.x = 28
  const brass = new T.MeshPhongMaterial({ color: 0xf5a94e, specular: 0xffdc89, shininess: 12 })
  const wood = new T.MeshPhongMaterial({ map: edge, specular: 0x381811 })
  cylinder(board, 670, 662, 37, -15, wood)
  cylinder(board, 670.2, 670.2, 4, 2, brass)
  cylinder(board, 665, 663, 3, -29, brass)
  cylinder(board, 663, 647, 10, -38, wood)
  cylinder(board, 648, 644, 3, -44, brass)
  cylinder(board, 645, 618, 15, -53, wood)
  board.add(rail(onLoad))
  for (const x of [-390, 390])
    for (const y of [-290, 290]) {
      const leg = new T.Group()
      leg.position.set(x, y, 0)
      cylinder(leg, 41, 30, -floorY - 45, (floorY - 45) / 2, wood)
      cylinder(leg, 43, 43, 7, -72, brass)
      cylinder(leg, 34, 34, 5, floorY + 8, brass)
      board.add(leg)
    }
  batchFixtures(board)
  return board
}
const chipColors = ['#cc3432', '#147772', '#284d8d', '#d99b32']
function chipMaterials(color) {
  const top = canvasMap(256, (ctx) => {
    ctx.translate(128, 128)
    ctx.fillStyle = color
    ctx.fillRect(-128, -128, 256, 256)
    ctx.fillStyle = '#fff2cc'
    for (let i = 0; i < 8; i++) {
      ctx.rotate(tau / 8)
      ctx.fillRect(-14, 90, 28, 38)
    }
    function ring(rad, w, style) {
      ctx.beginPath()
      ctx.arc(0, 0, rad, 0, tau)
      ctx.strokeStyle = style
      ctx.lineWidth = w
      ctx.stroke()
    }
    ring(125, 4, '#ffc875')
    ring(91, 6, '#fff2be')
    ring(74, 3, '#e8b858')
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = '#ffda79'
    ctx.fillRect(-38, -38, 76, 76)
    ctx.fillStyle = color
    ctx.fillRect(-16, -16, 32, 32)
  })
  const edge = canvasMap(256, (ctx, s) => {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#ffeac3'
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 32 - 4, 0, 9, s)
    ctx.fillStyle = '#330c0980'
    ctx.fillRect(0, 176, s, 80)
    ctx.fillStyle = '#ffde9d'
    ctx.fillRect(0, 0, s, 24)
  })
  return [new T.MeshPhongMaterial({ map: top }), new T.MeshLambertMaterial({ map: edge })]
}
function stack(x, z, h, i, material, shadow) {
  const group = new T.Group()
  group.position.set(x, 0.7, z)
  group.rotation.x = -Math.PI / 2
  const blur = new T.Mesh(new T.PlaneGeometry(96, 96), shadow)
  blur.position.set(1, -2, -0.2)
  group.add(blur)
  const pile = new T.Group()
  group.add(pile)
  const side = material[i][1].clone()
  side.map = side.map.clone()
  side.map.wrapT = T.RepeatWrapping
  const rim = cylinder(pile, 25, 25, 1, 0, side),
    cap = disc(pile, 25, 0, material[i][0])
  pile.rotation.z = 0.66 * i
  group.userData.update = (n) => {
    const chips = Math.max(1, h + n)
    rim.scale.y = chips * 5
    rim.position.z = chips * 2.5
    cap.position.z = chips * 5 + 0.01
    side.map.repeat.y = chips
  }
  return group
}
function makeChair() {
  const chair = new T.Group()
  const lacquer = new T.MeshPhongMaterial({ color: 0x48151a, specular: 0x944533, shininess: 27 })
  const bronze = new T.MeshPhongMaterial({ color: 0xcc812e, specular: 0xffd088 })
  const cushion = new T.Mesh(new T.SphereGeometry(1, 24, 16), lacquer)
  cushion.position.set(0, -0.67, -0.24)
  cushion.scale.set(1.18, 0.91, 0.3)
  chair.add(cushion)
  const rim = new T.Mesh(new T.TorusGeometry(1, 0.038, 8, 48), bronze)
  rim.position.set(0, -0.67, -0.124)
  rim.scale.set(1.12, 0.87, 1)
  chair.add(rim)
  for (const s of [-1, 1]) {
    const arm = new T.Mesh(new T.CylinderGeometry(0.096, 0.104, 1.05, 12), lacquer)
    arm.position.set(s * 1.083, -0.856, 0.094)
    chair.add(arm)
    const finial = new T.Mesh(new T.SphereGeometry(0.115, 16, 10), bronze)
    finial.position.set(s * 1.083, -0.329, 0.094)
    chair.add(finial)
  }
  for (const part of chair.children) part.position.z -= 0.72
  const seat = cushion.clone()
  seat.scale.set(1.2, 0.2, 1.04)
  seat.position.set(0, -1.92, 0)
  chair.add(seat)
  const post = new T.CylinderGeometry(0.1, 0.085, 2.03, 10)
  for (const x of [-0.78, 0.78])
    for (const z of [-0.58, 0.58]) {
      const leg = new T.Mesh(post, lacquer)
      leg.position.set(x, -2.925, z)
      chair.add(leg)
    }
  batchFixtures(chair)
  return chair
}
export function lights(scene) {
  scene.add(new T.HemisphereLight(0xfff3e7, 0xe59579, 1.22))
  for (const [c, intensity, x, y, z] of [
    [0xffefda, 2.13, -3, 6, 4.6],
    [0xffad56, 4.55, 2, 3, -3],
    [0x79cfff, 2.25, -5, 1, -5],
    [0x9dcaff, 0.76, 4, 1, 3],
  ]) {
    const light = new T.DirectionalLight(c, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
export function createScene(canvas, area) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) return null
  const touch = matchMedia('(pointer: coarse)').matches
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  // Both cameras are 2800 units from the table. Keep depth precision around
  // the overlapping cards and shadows, even with a 16-bit depth buffer.
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(22, 1, 1000, 7000)
  scene.background = new T.Color(0x100917)
  lights(scene)
  let dirty = true,
    queued = false
  function requestFrame() {
    if (queued) return
    queued = true
    requestAnimationFrame(frame)
  }
  function invalidate() {
    dirty = true
    requestFrame()
  }
  canvas.addEventListener('webglcontextrestored', invalidate)
  document.addEventListener('visibilitychange', invalidate)
  const { room, animate } = createRoom(texture('./night.webp', invalidate))
  const board = table(invalidate)
  board.rotation.x = -Math.PI / 2
  board.scale.y = depth
  scene.add(room, board)
  const shadow = new T.MeshBasicMaterial({
    map: canvasMap(128, (c, s) => {
      const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
      grad.addColorStop(0, '#010107ee')
      grad.addColorStop(0.53, '#0101078a')
      grad.addColorStop(1, '#01010700')
      c.fillStyle = grad
      c.fillRect(0, 0, s, s)
    }),
    transparent: true,
    depthWrite: false,
  })
  function contact(w, h) {
    const blur = new T.Mesh(new T.PlaneGeometry(w, h), shadow)
    blur.rotation.x = -Math.PI / 2
    blur.position.y = floorY + 0.5
    scene.add(blur)
    return blur
  }
  contact(2040, 1630)
  const chair = makeChair()
  const actors = Array.from({ length: 12 }, (_, id) => {
    const actor = animal(id, true, touch)
    const seat = chair.clone(),
      blur = contact(256, 218)
    scene.add(seat, actor.root)
    actor.head.scale.setScalar(id === 3 ? 0.87 : 1)
    return { ...actor, seat, blur, active: 0, focus: 0, dim: 0 }
  })
  const back = new T.MeshBasicMaterial({ map: texture('./back.svg', invalidate) })
  const hands = Array.from({ length: 12 }, () => {
    const hand = makeHand(back, shadow)
    scene.add(hand.fan, hand.shade)
    return hand
  })
  const mats = chipColors.map(chipMaterials)
  const pot = new T.Group()
  const chips = [
    [-54, -86, 3, 1],
    [0, -97, 6, 0],
    [54, -79, 4, 2],
    [92, -42, 2, 0],
    [-21, -46, 3, 3],
    [31, -33, 1, 1],
    [-78, -33, 1, 0],
  ].map(([x, z, h, i]) => {
    const pile = stack(x, z, h, i, mats, shadow)
    pot.add(pile)
    return pile
  })
  const thrown = stack(0, 0, 1, 0, mats, shadow)
  thrown.userData.update(0)
  thrown.visible = false
  scene.add(pot, thrown)
  let game,
    layout,
    last = 0,
    hover = -1,
    pointerX = 0,
    pointerY = 0,
    reduced = false
  let flight,
    payout,
    dealTime,
    flips = []
  let side = import.meta.env.DEV && new URLSearchParams(location.search).get('view') === 'side'
  let w, h, left, top, scale, pixelRatio
  const point = new T.Vector3()
  const project = (v) => {
    v.project(camera)
    return { x: ((1 + v.x) * w) / 2 - left, y: ((1 - v.y) * h) / 2 - top }
  }
  const position = (el, p) => {
    el.style.left = p.x + 'px'
    el.style.top = p.y + 'px'
  }
  const pick = area.querySelector('#pick'),
    total = area.querySelector('#pot')
  function projectLabels() {
    if (!game || !scale) return
    position(total, project(point.set(0, 0, -5)))
    const labels = area.querySelector('#players').children
    layout.forEach((p, i) => {
      const { root } = actors[game.players[i].id]
      const at = project(point.copy(root.position))
      const tag = project(point.set(p.x, p.near ? 17 : 6, p.z))
      p.screen = at
      position(labels[i], tag)
      if (p.self) position(pick, at)
    })
  }
  const targets = area.querySelector('#hands').children
  function updateCards(now) {
    let moving = false
    for (let i = 0; i < targets.length; i++) {
      const hand = hands[i]
      if (!dirty && !hand.moving) continue
      hand.moving = hand.pose(now)
      if (hand.moving) moving = true
      const box = hand.bounds(project)
      position(targets[i], box)
      targets[i].style.width = box.width + 'px'
      targets[i].style.height = box.height + 'px'
      // Keep DOM order equal to the fan's depth order, so the top card wins an overlap.
      box.cards.forEach(({ left, right, top, bottom, points, visible }, j) => {
        const hit = targets[i].children[j]
        if (hit.disabled) return
        hit.hidden = !visible
        const width = Math.max(1, right - left),
          height = Math.max(1, bottom - top)
        hit.style.left = 'calc(50% + ' + ((left + right) / 2 - box.x) + 'px)'
        hit.style.top = 'calc(50% + ' + ((top + bottom) / 2 - box.y) + 'px)'
        hit.style.width = width + 'px'
        hit.style.height = height + 'px'
        hit.style.clipPath =
          'polygon(' +
          points
            .map((p) => ((p.x - left) / width) * 100 + '% ' + ((p.y - top) / height) * 100 + '%')
            .join(',') +
          ')'
      })
    }
    return moving
  }
  // Frame the whole table inside the safe play area. Perspective and world units
  // stay fixed across aspect ratios. Only the camera and the HUD projection change.
  function fit() {
    const viewport = canvas.getBoundingClientRect(),
      bounds = area.getBoundingClientRect()
    if (!viewport.width || !viewport.height || !bounds.width || !bounds.height) return
    w = viewport.width
    h = viewport.height
    left = bounds.left - viewport.left
    top = bounds.top - viewport.top
    scale = Math.min(bounds.width / 1750, bounds.height / 836)
    const distance = 2800,
      yaw = side ? 0.48 : 0,
      elevation = side ? 0.34 : 0.485
    const horizontal = distance * Math.cos(elevation)
    camera.position.set(
      horizontal * Math.sin(yaw),
      distance * Math.sin(elevation),
      horizontal * Math.cos(yaw),
    )
    camera.lookAt(0, 0, 0)
    camera.fov = (2 * Math.atan(h / (2 * scale * distance)) * 180) / Math.PI
    camera.setViewOffset(
      w,
      h,
      (w - bounds.width) / 2 - left,
      (h - bounds.height) / 2 - top - (side ? 0 : 19 * scale),
      w,
      h,
    )
    camera.updateMatrixWorld()
    pixelRatio = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2, (touch ? 1600 : 2400) / w, 1920 / h)
    projectLabels()
    invalidate()
  }
  const resize = new ResizeObserver(fit)
  resize.observe(canvas)
  resize.observe(area)
  fit()
  if (import.meta.env.DEV)
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]'))
        return
      side = !side
      fit()
    })
  if (!touch)
    window.addEventListener('pointermove', (e) => {
      pointerX = e.clientX - left
      pointerY = e.clientY - top
      hover =
        layout?.findIndex(
          ({ screen }) => screen && Math.hypot(screen.x - pointerX, screen.y - pointerY) < 75 * scale,
        ) ?? -1
    })
  function moveChips(now) {
    if (flight) {
      const step = T.MathUtils.clamp((now - flight.start) / 360, 0, 1)
      const lift = Math.sin(step * Math.PI)
      thrown.position.set(
        flight.from.x * (1 - step),
        T.MathUtils.lerp(flight.from.y, 30, step) + 90 * lift,
        T.MathUtils.lerp(flight.from.z, -90, step),
      )
      thrown.rotation.z = 0.48 * lift
      thrown.visible = step < 1
      if (!thrown.visible) flight = null
    }
    if (payout) {
      const p = layout[game.winners[0]]
      const step = T.MathUtils.smootherstep(now - payout, 0, 500)
      pot.position.set(p.cardX * step, 0, (p.cardZ + 65) * step)
      pot.scale.setScalar(1 - step)
      if (step === 1) {
        pot.visible = false
        payout = null
      }
    }
  }
  function frame(now) {
    queued = false
    if (!game || document.hidden || !scale || area.closest('[inert]') || gl.isContextLost()) return
    if (!dirty && now - last < 30) return requestFrame()
    const ambient = !touch && !reduced
    const t = ambient ? now / 1000 : 0
    last = now
    if (ambient || dirty) animate(t)
    moveChips(now)
    let moving = updateCards(now)
    dirty = false
    for (const [i, player] of game.players.entries()) {
      const { id } = player,
        actor = actors[id],
        { head, eyes, arms } = actor,
        p = layout[i]
      const active = game.turn === i || game.winners.includes(i)
      actor.active += (Number(active) - actor.active) * (ambient ? 0.18 : 1)
      actor.focus += (Number(hover === i && ambient) - actor.focus) * (ambient ? 0.16 : 1)
      actor.dim += (Number(!!player.out) - actor.dim) * (ambient ? 0.18 : 1)
      const f = actor.focus,
        a = actor.active,
        d = actor.dim
      let looking = 0
      if (!reduced && flips[i] && now < flips[i] + 640) {
        looking = Math.max(0, now - flips[i]) / 640
        moving = true
      }
      const pushing = flight?.seat === i ? (now - flight.start) / 360 : 0
      const yaw = (pointerX - p.screen.x) * 0.003 * f
      const pitch = 0.27 * d - 0.105 * a + (pointerY - p.screen.y) * 0.004 * f
      if (actor.dragon) {
        actor.dragon.pose(t, looking, Math.max(0, pushing), p.near, yaw, pitch)
        continue
      }
      const look = Math.sin(Math.PI * looking),
        push = Math.sin(Math.PI * pushing)
      head.rotation.y = (p.near ? -0.48 : 0) + Math.sin(t * 0.96 + id * 11) * 0.09 + yaw
      head.rotation.x = -0.065 + Math.sin(t * 1.54 + id) * 0.035 + pitch + 0.36 * look
      head.rotation.z = Math.cos(t * 1.16 + id) * 0.042 + 0.072 * f
      head.position.y = 0.025 * Math.sin(t * 2.5 + id * 7) + 0.05 * a - 0.09 * d
      const blink = (t + 1.21 + id * 11.31) % (3.6 + id * 0.127)
      eyes.scale.y = ambient ? Math.min(1, 0.054 + Math.abs(blink - 0.12) * 13) : 1
      arms.forEach((arm, j) => {
        arm.rotation.x = -0.1 - look * 0.38 - (j ? push * 0.23 : 0)
        arm.rotation.y = (j ? -1 : 1) * (look * 0.22 + push * 0.32)
        arm.scale.z = 1 + 0.25 * look + (j ? 0.5 * push : 0)
      })
    }
    // Changing either canvas dimension clears it. Resize only when necessary,
    // in the same frame that draws the replacement image.
    if (canvas.width !== Math.floor(w * pixelRatio) || canvas.height !== Math.floor(h * pixelRatio))
      renderer.setDrawingBufferSize(w, h, pixelRatio)
    renderer.render(scene, camera)
    if (ambient || moving || flight || payout) requestFrame()
  }
  function show(g, positions, motion, events = []) {
    const now = performance.now()
    const live = motion && !document.hidden && !area.closest('[inert]')
    const fresh = positions !== layout || !live
    if (fresh) {
      flight = payout = dealTime = null
      flips = []
      thrown.visible = false
      pot.position.set(0, 0, 0)
      pot.scale.setScalar(1)
    }
    if (live) {
      for (const e of events) {
        if (e.kind === 'deal') dealTime = now
        else if (e.kind === 'end') payout = now + (flight ? 360 : 0)
        else if (e.amount) {
          const player = actors[g.players[e.seat].id]
          const from = player.dragon
            ? player.dragon.grip.getWorldPosition(new T.Vector3())
            : player.arms[1].localToWorld(new T.Vector3(0, 0, 1.15))
          flight = { seat: e.seat, start: now, from }
        }
        if (e.kind === 'look') flips[e.seat] = now
      }
    }
    layout = positions
    reduced = !motion
    actors.forEach(({ root, seat, blur }) => {
      root.visible = seat.visible = blur.visible = false
    })
    hands.forEach((hand, i) => {
      const p = layout[i],
        player = g.players[i]
      if (!p) return hand.set(null)
      const actor = actors[player.id]
      if (player.id === CHENLONG) actor.ready ??= attachChenlong(actor, true, invalidate)
      const { root, seat, blur } = actor
      root.visible = seat.visible = blur.visible = true
      root.position.set(p.x, 98, p.z)
      root.rotation.y = p.yaw
      root.scale.setScalar(68)
      seat.position.copy(root.position)
      seat.rotation.y = p.yaw
      seat.scale.copy(root.scale)
      blur.position.set(p.x, floorY + 1, p.z)
      if (!fresh && g.hands[i]) {
        // Later individual peeks are private and have no public look event.
        const peek =
          player.id === CHENLONG
            ? p.self &&
              !g.winners.length &&
              g.hands[i].some((card, j) => card != null && game.hands[i]?.[j] == null)
            : !game.hands[i]
        if (peek) flips[i] = now
      }
      hand.set(p, g.hands[i], player.out, dealTime && dealTime + i * 11, fresh ? null : now)
    })
    game = g
    pot.visible = g.pot > 0 && (!g.winners.length || !!payout)
    chips.forEach((pile, i) => pile.userData.update(Math.min(6, Math.floor(g.pot / (160 + 80 * i)))))
    projectLabels()
    invalidate()
  }
  let portraitView
  function preview(host, id) {
    portraitView ??= turntable()
    portraitView(host, id)
  }
  return { show, preview, fit }
}
// Independent resting poses for the picker, built on demand.
function turntable() {
  const models = []
  const view = document.createElement('canvas')
  const context = view.getContext('webgl2', { alpha: true, antialias: true })
  if (!context)
    return (host, id) => {
      host.innerHTML = portrait(id)
    }
  const renderer = new T.WebGLRenderer({ canvas: view, context, alpha: true, antialias: true })
  renderer.setSize(520, 520, false)
  const camera = new T.OrthographicCamera(-1.77, 1.77, 1.77, -1.77, 0.1, 25)
  camera.position.z = 7
  const scene = new T.Scene()
  lights(scene)
  let model, index, rotation, lastX
  function update() {
    model.rotation.y = rotation
    renderer.render(scene, camera)
  }
  view.tabIndex = 0
  view.setAttribute('aria-label', '生肖模型，左右拖动或按方向键旋转')
  view.onpointerdown = (e) => {
    view.setPointerCapture(e.pointerId)
    lastX = e.clientX
  }
  view.onpointermove = (e) => {
    if (!view.hasPointerCapture(e.pointerId)) return
    rotation += ((e.clientX - lastX) * tau) / view.clientWidth
    lastX = e.clientX
    update()
  }
  view.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    rotation += e.key === 'ArrowRight' ? 0.2 : -0.2
    update()
  }
  return (host, id) => {
    if (view.parentElement !== host) host.append(view)
    if (index !== id) {
      if (model) scene.remove(model)
      index = id
      rotation = 0.22
      if (!models[id]) {
        const actor = animal(id)
        models[id] = actor.root
        if (id === CHENLONG)
          attachChenlong(actor, false, () => {
            if (model === actor.root) update()
          })
      }
      model = models[id]
      scene.add(model)
      model.visible = true
      model.position.set(0, id === 3 ? -0.14 : 0.025, 0)
      model.scale.setScalar(id === 3 ? 0.87 : id === CHENLONG ? 0.98 : 1.022)
    }
    update()
  }
}
