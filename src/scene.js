import * as T from 'three'
import { createRoom } from './room.js'
import { makeTable, makeChairs } from './furniture.js'
import { paint, contactShadow } from './geometry.js'
import { makeHand, dealDuration } from './cards.js'
import { seatScale, seatHeight } from './table-view.js'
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
const chipColors = ['#cc3432', '#147772', '#284d8d', '#d99b32']
function chipMaterials(color) {
  const top = paint(256, 256, (ctx) => {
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
  const edge = paint(256, 256, (ctx, s) => {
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
  const blur = new T.Mesh(new T.PlaneGeometry(94, 90), shadow)
  blur.position.set(1, -2, -0.2)
  group.add(blur)
  const pile = new T.Group()
  group.add(pile)
  // Move the chips, leaving their shadow on the felt during bets and payout.
  group.userData.lift = (height) => {
    pile.position.z = height
    blur.scale.setScalar(1 + height / 180)
  }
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
export function lights(scene) {
  scene.add(new T.HemisphereLight(0xfff2dd, 0xbc7771, 1.07))
  for (const [c, intensity, x, y, z] of [
    [0xffedd3, 2.32, -3, 6, 4.6],
    [0xffab59, 3.45, 4, 2.6, -4],
    [0x84cdff, 2.87, -3, 2, -5],
    [0xa7d6ff, 0.86, 4, 1, 3],
  ]) {
    const light = new T.DirectionalLight(c, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
export function frameTable(camera, w, h, scale, offsetX, offsetY, side = false) {
  const distance = 2800,
    yaw = side ? 0.48 : 0,
    elevation = side ? 0.34 : 0.485
  const horizontal = distance * Math.cos(elevation)
  camera.position.set(horizontal * Math.sin(yaw), distance * Math.sin(elevation), horizontal * Math.cos(yaw))
  camera.lookAt(0, 0, 0)
  camera.fov = (2 * Math.atan(h / (2 * scale * distance)) * 180) / Math.PI
  camera.setViewOffset(w, h, offsetX, offsetY - (side ? 0 : 19 * scale), w, h)
  camera.updateMatrixWorld()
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
  const shadow = contactShadow()
  const { room, animate } = createRoom(texture('./night.webp', invalidate), shadow)
  const board = makeTable(texture('./table.webp', invalidate), shadow)
  const chairs = makeChairs(shadow)
  scene.add(room, board, chairs.group)
  const actors = Array.from({ length: 12 }, (_, id) => {
    const actor = animal(id, true, touch)
    scene.add(actor.root)
    actor.head.scale.setScalar(id === 3 ? 0.87 : 1)
    return { ...actor, active: 0, focus: 0, dim: 0 }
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
  scene.add(pot)
  // A fast table can have several bets in flight at once. Reuse the meshes
  // and start each throw at the moving paw before releasing it towards the pot.
  const flights = []
  const pushTime = 440,
    release = 105
  function toss(seat, start, raise) {
    let flight = flights.find((f) => !f.mesh.visible)
    if (!flight) {
      const mesh = stack(0, 0, 1, 0, mats, shadow)
      flight = { mesh, from: new T.Vector3() }
      flights.push(flight)
      scene.add(mesh)
    }
    flight.mesh.userData.update(raise ? 2 : 0)
    flight.mesh.visible = true
    flight.start = start
    flight.seat = seat
    flight.released = false
  }
  let game,
    layout,
    last = 0,
    hover = -1,
    pointerX = 0,
    pointerY = 0,
    reduced = false
  let payout,
    dealTime,
    pushes = [],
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
    const compact = scale < 0.47 && area.closest('.online')
    const distance = Math.hypot(camera.position.x, camera.position.z)
    position(total, project(point.set(0, 0, -5)))
    const labels = area.querySelector('#players').children
    layout.forEach((p, i) => {
      const { root } = actors[game.players[i].id]
      const at = project(point.copy(root.position))
      const cameraDepth = (p.x * camera.position.x + p.z * camera.position.z) / distance
      const flank = cameraDepth < 0 && cameraDepth > -280 && layout.length >= 9
      const tag = project(point.set(p.x, p.near ? (scale < 0.47 ? 23 : 0) : 6, p.z))
      // In profile the next player's horns project directly below this chin.
      // Move the plate beside the chair on short screens and over the rail elsewhere.
      if (flank) {
        if (compact) {
          tag.x = T.MathUtils.clamp(at.x + Math.sign(p.x) * 154 * scale, 41, w - left * 2 - 41)
          tag.y = at.y + (Math.abs(tag.x - at.x) < 34 ? 22 : 3)
        } else {
          tag.x -= Math.sign(p.x) * (side ? 145 : 100) * scale
          tag.y -= (side ? 37 : 19) * scale
        }
      } else if (compact && p.z < 0) {
        tag.y += 5
        // Make room for the balance line at the two far corners on a 320px-high screen.
        if (scale < 0.33 && p.z > -500) tag.x += Math.sign(p.x) * 7
      } else if (compact && !p.near && p.z > 450) tag.y -= 5
      p.screen = at
      position(labels[i], tag)
      if (p.self) position(pick, at)
    })
  }
  const targets = area.querySelector('#hands').children
  const paw = new T.Vector3()
  function updateCards(now, i, actor, looking) {
    const hand = hands[i]
    if (!targets[i] || (!dirty && !hand.moving && !looking)) return false
    const hold = T.MathUtils.smootherstep(Math.min(looking, 1 - looking), 0, 0.42)
    if (hold) {
      if (actor.dragon) actor.dragon.peekGrip.getWorldPosition(paw)
      else actor.arms[1].localToWorld(paw.set(0, -0.23, 1.2))
    }
    hand.moving = hand.pose(now, paw, hold) || hold > 0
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
    return hand.moving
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
    frameTable(camera, w, h, scale, (w - bounds.width) / 2 - left, (h - bounds.height) / 2 - top, side)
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
    for (const flight of flights) {
      const { mesh, from, seat, start } = flight
      if (!mesh.visible) continue
      const step = T.MathUtils.clamp((now - start - release) / (pushTime - release), 0, 1)
      if (!flight.released) {
        const actor = actors[game.players[seat].id]
        if (actor.dragon) actor.dragon.grip.getWorldPosition(from)
        else actor.arms[0].localToWorld(from.set(0, 0, 1.15))
        from.y = Math.max(22, from.y - 8)
        flight.released = step > 0
      }
      const lift = Math.sin(step * Math.PI)
      mesh.position.set(from.x * (1 - step), 0.7, T.MathUtils.lerp(from.z, -97, step))
      mesh.userData.lift(T.MathUtils.lerp(from.y, 30, step) + 82 * lift)
      mesh.rotation.z = 0.48 * lift
      mesh.visible = step < 1
    }
    if (payout) {
      const p = layout[game.winners[0]]
      const step = T.MathUtils.smootherstep(now - payout, 0, 500)
      pot.position.set(p.x * 0.79 * step, 0, p.z * 0.79 * step)
      for (const chip of chips) chip.userData.lift(26 * step)
      pot.scale.setScalar(1 - T.MathUtils.smoothstep(step, 0.55, 1))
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
    let moving = false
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
      const pushing =
        pushes[i] != null && now < pushes[i] + pushTime ? Math.max(0, now - pushes[i]) / pushTime : 0
      const yaw = (pointerX - p.screen.x) * 0.003 * f
      const pitch = 0.27 * d - 0.105 * a + (pointerY - p.screen.y) * 0.004 * f
      if (actor.dragon) {
        actor.dragon.pose(t, looking, Math.max(0, pushing), p.near, yaw, pitch)
      } else {
        const look = Math.sin(Math.PI * looking),
          push = Math.sin(Math.PI * pushing)
        head.rotation.y = (p.near ? -0.48 : 0) + Math.sin(t * 0.96 + id * 11) * 0.09 + yaw
        head.rotation.x = -0.065 + Math.sin(t * 1.54 + id) * 0.035 + pitch + 0.36 * look
        head.rotation.z = Math.cos(t * 1.16 + id) * 0.042 + 0.072 * f
        head.position.y = 0.025 * Math.sin(t * 2.5 + id * 7) + 0.05 * a - 0.09 * d
        const blink = (t + 1.21 + id * 11.31) % (3.6 + id * 0.127)
        eyes.scale.y = ambient ? Math.min(1, 0.054 + Math.abs(blink - 0.12) * 13) : 1
        arms.forEach((arm, j) => {
          const reach = j ? look : push
          arm.rotation.x = -0.14 - reach * 0.23
          arm.rotation.y = j ? -look * 0.22 : push * 0.32
          arm.scale.z = 1 + (j ? 0.25 * look : 0.5 * push)
        })
      }
      if (updateCards(now, i, actor, looking)) moving = true
    }
    dirty = false
    moveChips(now)
    // Changing either canvas dimension clears it. Resize only when necessary,
    // in the same frame that draws the replacement image.
    if (canvas.width !== Math.floor(w * pixelRatio) || canvas.height !== Math.floor(h * pixelRatio))
      renderer.setDrawingBufferSize(w, h, pixelRatio)
    renderer.render(scene, camera)
    if (ambient || moving || flights.some((f) => f.mesh.visible) || payout) requestFrame()
  }
  function show(g, positions, motion, events = []) {
    const now = performance.now()
    const live = motion && !document.hidden && !area.closest('[inert]')
    const fresh = positions !== layout || !live
    if (fresh) {
      payout = dealTime = null
      flips = []
      pushes = []
      for (const f of flights) f.mesh.visible = false
      pot.position.set(0, 0, 0)
      pot.scale.setScalar(1)
      for (const chip of chips) chip.userData.lift(0)
    }
    // Commands remain immediate. Only wait for the last flying card before
    // tilting a fan, otherwise a quick look swings it up through the air.
    const dealtAt = (i) => (dealTime == null ? null : dealTime + i * 11)
    const readyAt = (i) => (dealTime == null ? now : Math.max(now, dealtAt(i) + dealDuration))
    if (live) {
      for (const e of events) {
        if (e.kind === 'deal') dealTime = now
        else if (e.kind === 'end') payout = readyAt(g.players.length - 1) + 500
        else if (e.amount) {
          pushes[e.seat] = now
          toss(e.seat, now, e.kind === 'raise')
        }
        if (e.kind === 'look') flips[e.seat] = readyAt(e.seat)
        if (e.kind === 'fold') {
          flips[e.seat] = null
          hands[e.seat].gesture('fold', readyAt(e.seat))
        }
        if (e.kind === 'duel') {
          flips[e.seat] = flips[e.other] = null
          const start = Math.max(readyAt(e.seat), readyAt(e.other))
          hands[e.seat].gesture('duel', start)
          hands[e.other].gesture('duel', start)
          hands[e.loser].gesture('fold', start + 190)
        }
      }
    }
    if (positions !== layout) chairs.arrange(positions)
    layout = positions
    reduced = !motion
    actors.forEach(({ root }) => {
      root.visible = false
    })
    hands.forEach((hand, i) => {
      const p = layout[i],
        player = g.players[i]
      if (!p) return hand.set(null)
      const actor = actors[player.id]
      if (player.id === CHENLONG) actor.ready ??= attachChenlong(actor, true, invalidate)
      const { root } = actor
      root.visible = true
      root.position.set(p.x, seatHeight, p.z)
      root.rotation.y = p.yaw
      root.scale.setScalar(seatScale)
      // Later individual peeks are private and have no public look event.
      if (
        !fresh &&
        p.self &&
        !g.winners.length &&
        g.hands[i]?.some((c, j) => c != null && game.hands[i]?.[j] == null)
      )
        flips[i] = readyAt(i)
      hand.set(p, g.hands[i], player.out && !g.winners.length, dealtAt(i), fresh ? null : readyAt(i))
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
// The offline thumbnail renderer and both pickers use the same resting pose.
export function posePortrait(model, id) {
  model.position.set(0, id === 3 ? -0.14 : 0.025, 0)
  model.scale.setScalar(id === 3 ? 0.87 : id === CHENLONG ? 0.98 : 1.022)
  model.rotation.y = 0.22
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
      posePortrait(model, id)
      rotation = model.rotation.y
    }
    update()
  }
}
