import * as T from 'three'
import { createRoom } from './room.js'
import { animal } from './zodiac.js'
const tau = 2 * Math.PI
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
function stack(x, y, h, i, material, shadow) {
  const group = new T.Group()
  group.position.set(x, y, 700)
  const blur = new T.Mesh(new T.PlaneGeometry(103, 47), shadow)
  blur.position.set(1, -2, -3)
  group.add(blur)
  const pile = new T.Group()
  pile.rotation.x = -1.1
  group.add(pile)
  const side = material[i][1].clone()
  side.map = side.map.clone()
  side.map.wrapT = T.RepeatWrapping
  const rim = cylinder(pile, 25, 25, 1, 0, side),
    cap = disc(pile, 25, 0, material[i][0])
  group.userData.pile = pile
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
export function seats(n, portrait = false) {
  // Interpolate between the full table's seats. This leaves extra clearance
  // for antlers, the local hand and the status tags at the near edge.
  const arc = portrait
    ? [
        [0, 726, 0, 681],
        [417, 678, 207, 638],
        [571, 533, 358, 571],
        [650, 384, 411, 420],
        [580, 230, 329, 323],
        [325, 107, 188, 251],
        [0, 43, 0, 191],
      ]
    : [
        [0, 696, 0, 573],
        [443, 677, 315, 573],
        [594, 553, 435, 504],
        [691, 373, 501, 414],
        [559, 211, 410, 333],
        [318, 127, 238, 283],
        [0, 100, 0, 254],
      ]
  return Array.from({ length: n }, (_, i) => {
    const angle = (tau * i) / n,
      side = i < n / 2 ? -1 : 1
    if (i === 0)
      return portrait
        ? { x: 557, y: 821, cardX: 974, cardY: 836, scale: 100, angle }
        : { x: 619, y: 678, cardX: 868, cardY: 705, scale: 64, angle }
    const k = (Math.min(i, n - i) * 12) / n,
      j = Math.floor(k)
    const [dx, top, hand, cardY] = arc[j].map((v, a) => T.MathUtils.lerp(v, arc[Math.ceil(k)][a], k - j))
    return {
      x: 800 + side * dx,
      y: top,
      angle,
      cardX: 800 + side * hand,
      cardY,
      scale: portrait ? 86 : 54 + 3 * Math.cos(angle),
    }
  })
}
export function createScene(canvas, area) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) return null
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-800, 800, 470, -470, 1, 5000)
  cam.position.z = 2500
  lights(scene)
  // Cache the room between lighting updates. The tabletop and HUD stay sharp at device resolution.
  let dirty = true,
    lastRoom = -Infinity
  function invalidate() {
    dirty = true
    lastRoom = -Infinity
  }
  canvas.addEventListener('webglcontextrestored', invalidate)
  const room = createRoom(texture('./night.webp', invalidate))
  const backdrop = new T.WebGLRenderTarget(1, 1, { samples: 2 })
  scene.background = backdrop.texture
  const board = table(invalidate)
  board.position.set(0, 16, -850)
  scene.add(board)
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
  const contact = new T.Mesh(new T.PlaneGeometry(1, 1), shadow)
  contact.position.z = -1700
  scene.add(contact)
  const chair = makeChair()
  const actors = Array.from({ length: 12 }, (_, id) => {
    const actor = animal(id)
    const blur = new T.Mesh(new T.PlaneGeometry(213, 81), shadow)
    const seat = chair.clone()
    scene.add(blur, seat, actor.root)
    return { ...actor, seat, blur, id, active: 0, focus: 0, dim: 0 }
  })
  const mats = chipColors.map(chipMaterials)
  const chips = [
    [-53, 394, 3, 1],
    [-19, 389, 6, 0],
    [21, 396, 4, 2],
    [51, 410, 2, 0],
    [-14, 412, 3, 3],
    [17, 425, 1, 1],
    [-63, 417, 1, 0],
  ].map(([x, y, h, i]) => {
    const pile = stack(x, 0, h, i, mats, shadow)
    pile.userData.y = y
    pile.userData.x = x
    scene.add(pile)
    return pile
  })
  const thrown = stack(0, 0, 1, 0, mats, shadow)
  disc(thrown.userData.pile, 25, 0, mats[0][0]).rotation.x = Math.PI
  thrown.userData.update(0)
  thrown.visible = false
  scene.add(thrown)
  let flight
  function toss(i) {
    flight = { seat: i, start: performance.now() }
  }
  let sy = 1,
    game,
    layout,
    last = 0,
    hover = -1,
    pointerX = 0,
    pointerY = 0,
    reduced = false
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const bounds = area.getBoundingClientRect()
    if (!w || !h || !bounds.width) return
    const units = 1600 / bounds.width
    sy = (bounds.height * units) / 940
    cam.left = -800 - bounds.x * units
    cam.right = cam.left + w * units
    cam.top = 470 * sy + bounds.y * units
    cam.bottom = cam.top - h * units
    cam.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1, 2400 / w, 1920 / h))
    renderer.setSize(w, h, false)
    room.fit(w, h)
    const scale = Math.min(1, 1700 / w, 1100 / h)
    backdrop.setSize(Math.ceil(w * scale), Math.ceil(h * scale))
    invalidate()
    const tall = matchMedia('(max-aspect-ratio: 1/1)').matches
    const radiusY = (tall ? 374 : 302) * sy
    board.scale.y = Math.max(1, radiusY / 563)
    board.position.y = (tall ? 16 : 12) * sy
    contact.position.y = board.position.y - 86
    contact.scale.set(2000, radiusY * 3.5, 1)
    board.rotation.x = -Math.acos(radiusY / (670 * board.scale.y))
    for (const pile of chips) {
      pile.scale.setScalar(tall ? 1.73 : 1.12)
      pile.position.x = pile.userData.x * (tall ? 1.73 : 1.12)
      pile.position.y =
        (tall ? 82 + ((393 - pile.userData.y) * 1.73) / sy : 67 + ((393 - pile.userData.y) * 1.12) / sy) * sy
    }
  }
  const resize = new ResizeObserver(fit)
  resize.observe(canvas)
  resize.observe(area)
  fit()
  window.addEventListener('pointermove', (e) => {
    const box = area.getBoundingClientRect()
    pointerX = ((e.clientX - box.left) / box.width) * 1600
    pointerY = ((e.clientY - box.top) / box.height) * 940
    hover = layout?.findIndex((p) => Math.hypot(p.x - pointerX, (p.y - pointerY) * sy) < 72) ?? -1
  })
  function frame(now) {
    requestAnimationFrame(frame)
    if (!game || document.hidden || (reduced && !dirty) || now - last < 30) return
    dirty = false
    const t = reduced ? 0 : now / 1000
    last = now
    if (now - lastRoom > 75) {
      renderer.setRenderTarget(backdrop)
      room.render(renderer, t)
      renderer.setRenderTarget(null)
      lastRoom = now
    }
    if (flight) {
      const progress = T.MathUtils.clamp((now - flight.start) / 340, 0, 1)
      const { cardX, cardY } = layout[flight.seat]
      const lift = Math.sin(Math.PI * progress)
      thrown.position.set(
        (cardX - 800) * (1 - progress),
        ((470 - cardY) * (1 - progress) + 65 * progress) * sy + 94 * lift,
        900,
      )
      thrown.userData.pile.rotation.x = -1.1 + tau * progress
      thrown.scale.setScalar(chips[0].scale.x * (0.78 + 0.32 * lift))
      thrown.visible = progress < 1
      if (!thrown.visible) flight = null
    }
    for (const [i, player] of game.players.entries()) {
      const actor = actors[player.id],
        { root, head, eyes, seat, blur, id } = actor,
        p = layout[i]
      const active = game.turn === i || game.winners.includes(i),
        focused = hover === i && !reduced
      actor.active += ((active ? 1 : 0) - actor.active) * (reduced ? 1 : 0.18)
      actor.focus += ((focused ? 1 : 0) - actor.focus) * (reduced ? 1 : 0.16)
      actor.dim += ((player.out ? 1 : 0) - actor.dim) * (reduced ? 1 : 0.18)
      const f = actor.focus,
        a = actor.active,
        d = actor.dim,
        s = p.scale * Math.min(1, sy * 1.07) * (1 + 0.06 * f + 0.018 * a - 0.068 * d)
      root.scale.setScalar(s)
      root.position.set(p.x - 800, (470 - p.y) * sy + 2 * a + f * 7 - d * 8, 300)
      root.rotation.y = Math.sin(p.angle) * 0.45
      seat.position.set(p.x - 800, (470 - p.y) * sy, 225)
      seat.rotation.y = root.rotation.y
      seat.scale.setScalar(p.scale * Math.min(1, sy * 1.07))
      // The rabbit's ears rise above the normal silhouette.
      head.scale.setScalar(id === 3 && (p.angle === 0 || p.y < 120) ? 0.84 : 1)
      head.rotation.y =
        (p.angle === 0 ? 0.12 : 0) + Math.sin(t * 0.96 + id * 11) * 0.09 + (pointerX - p.x) * 0.003 * f
      head.rotation.x =
        -0.055 + Math.sin(t * 1.54 + id) * 0.035 + 0.274 * d - 0.108 * a + (pointerY - p.y) * 0.004 * f
      head.rotation.z = Math.cos(t * 1.16 + id) * 0.042 + 0.072 * f
      head.position.y = 0.025 * Math.sin(t * 2.5 + id * 7)
      const blink = (t + 1.21 + id * 11.31) % (3.6 + id * 0.127)
      eyes.scale.y = reduced ? 1 : Math.min(1, 0.054 + Math.abs(blink - 0.12) * 13)
      blur.position.set(p.x - 800, (470 - p.y) * sy - 1.34 * s, 100)
      blur.scale.setScalar(s / 54)
    }
    renderer.render(scene, cam)
  }
  requestAnimationFrame(frame)
  function show(g, positions, motion) {
    if (g !== game || !motion) {
      flight = null
      thrown.visible = false
    }
    game = g
    layout = positions
    dirty = true
    if (reduced !== !motion) invalidate()
    reduced = !motion
    actors.forEach((actor) => {
      actor.root.visible = actor.seat.visible = actor.blur.visible = g.players.some((p) => p.id === actor.id)
    })
    chips.forEach((pile, i) => pile.userData.update(Math.min(6, Math.floor(g.pot / (160 + 80 * i)))))
  }
  let portraitView
  function preview(host, id) {
    portraitView ??= turntable(actors)
    portraitView(host, id)
  }
  return { show, preview, toss }
}
// Reuse the original meshes and render a larger view only when the user rotates it.
function turntable(actors) {
  const view = document.createElement('canvas')
  const context = view.getContext('webgl2', { alpha: true, antialias: true })
  if (!context)
    return (host, id) => {
      host.innerHTML = '<div class="portrait" style="--id:' + id + '"></div>'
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
      model = actors[id].root.clone()
      scene.add(model)
      model.visible = true
      model.position.set(0, id === 3 ? -0.14 : 0.025, 0)
      model.scale.setScalar(id === 3 ? 0.87 : id === 4 ? 0.98 : 1.022)
      model.children[1].rotation.set(-0.06, 0.07, 0)
      model.children[1].scale.setScalar(1)
      model.children[1].position.y = 0
      model.children[1].children.find((m) => m.isGroup).scale.y = 1
    }
    update()
  }
}
