import * as T from 'three'
import { batchFixtures, paint } from './geometry.js'
import { floorY } from './table-view.js'

// Local room units are converted to table coordinates just once, at the root.
function gradient(ctx, x, y, w, h, colors) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
function shade(ctx, x, y, radius, center, edge) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, center)
  g.addColorStop(1, edge)
  return g
}
function panel(c, w, h) {
  // Rice paper, framed fretwork and lower wood panels
  c.fillStyle = shade(c, w / 2, 580, 500, '#ffb860', '#451624')
  c.fillRect(0, 0, w, h)
  c.shadowColor = '#2e0d08'
  c.shadowBlur = 9
  c.strokeStyle = '#361319'
  c.lineWidth = 12
  c.beginPath()
  for (let x = 0; x <= w; x += 128) {
    c.moveTo(x, 0)
    c.lineTo(x, h)
    for (let y = 0; y < 840; y += 128) {
      c.rect(x - 30, y - 30, 60, 60)
      c.rect(x + 50, y + 50, 28, 28)
      c.moveTo(x, y)
      c.lineTo(x + 128, y)
      c.moveTo(x + 30, y + 30)
      c.lineTo(x + 98, y + 98)
      c.moveTo(x + 30, y + 98)
      c.lineTo(x + 98, y + 30)
    }
  }
  c.stroke()
  c.shadowBlur = 0
  c.fillStyle = shade(c, 250, 530, 395, '#26081966', '#130a1ae5')
  c.fillRect(0, 0, w, h)
  c.fillStyle = gradient(c, 0, 762, 0, 260, ['#2d0e10', '#511e17', '#170f18'])
  c.fillRect(0, 762, w, 268)
  for (const [x, y, a, b] of [
    [0, 0, w, h],
    [30, 24, w - 60, 704],
    [30, 806, w - 60, 176],
  ]) {
    c.strokeStyle = '#170a12'
    c.lineWidth = 32
    c.strokeRect(x, y, a, b)
    c.strokeStyle = '#9e532b'
    c.lineWidth = 3
    c.strokeRect(x + 11, y + 11, a - 22, b - 22)
  }
  c.fillStyle = gradient(c, 0, 732, 0, 47, ['#34110d', '#ac6030', '#44120e', '#190b0f'])
  c.fillRect(0, 732, w, 47)
}
function floorboards(c, w, h) {
  c.scale(w / 1024, h / 1024)
  c.fillStyle = '#100914'
  c.fillRect(0, 0, w, h)
  for (let row = 0; row < 32; row++) {
    const y = row * 32
    for (let col = -1; col < 4; col++) {
      const x = col * 256 + (row % 3) * 80
      c.fillStyle = gradient(c, x, y, 0, 32, ['#764237', '#462225', '#34151c', '#37181e'])
      c.fillRect(x, y, 255, 31)
      for (let j = 0; j < 19; j++) {
        c.fillStyle = j % 2 ? '#ffd68c13' : '#0c09151f'
        c.fillRect(x + ((j * 59) % 169), y + ((j * 41 + col) % 31), 93, 1)
      }
    }
  }
  c.fillStyle = gradient(c, 0, 0, 0, 900, ['#10071ad6', '#0b091654', '#0b071498', '#080714'])
  c.fillRect(0, 0, 1024, 1024)
  // The floor spans 38 × 24 room units. Centre the woven rug on the table in world space.
  c.translate(512, ((13 - 615 / 112) * 1024) / 24)
  c.scale(1024 / (38 * 112), (1024 / (24 * 112)) * 0.84)
  c.fillStyle = shade(c, 0, 0, 1030, '#0d182d', '#172739')
  c.beginPath()
  c.arc(0, 0, 989, 0, 2 * Math.PI)
  c.fill()
  for (const [radius, weight, color] of [
    [981, 22, '#180f1e'],
    [939, 64, '#4a1b29'],
    [980, 4, '#c88848'],
    [969, 3, '#aa6540'],
    [909, 4, '#d19758'],
    [898, 3, '#a5683e'],
    [874, 2, '#cf946083'],
    [746, 4, '#c18a5c66'],
  ]) {
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.lineWidth = weight
    c.strokeStyle = color
    c.stroke()
  }
  for (let i = 0; i < 96; i++) {
    c.rotate(Math.PI / 48)
    c.strokeStyle = '#dfa059bf'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(-31, 938)
    c.lineTo(-19, 938)
    c.lineTo(0, 918)
    c.lineTo(19, 938)
    c.lineTo(0, 958)
    c.lineTo(-19, 938)
    c.moveTo(19, 938)
    c.lineTo(31, 938)
    c.stroke()
    c.fillStyle = '#e3a361'
    c.fillRect(-4, 934, 8, 8)
    if (i % 2) continue
    c.strokeStyle = '#78b6b14d'
    c.beginPath()
    c.moveTo(0, 861)
    c.bezierCurveTo(20, 830, 86, 800, 0, 760)
    c.bezierCurveTo(-86, 800, -20, 830, 0, 861)
    c.stroke()
  }
  // Pools of lantern light on the boards and a cooler wash from the moon gate.
  c.globalCompositeOperation = 'lighter'
  for (const x of [-912, 912]) {
    c.fillStyle = shade(c, x, -390, 596, '#f25a163d', '#a7280000')
    c.fillRect(x - 600, -1000, 1200, 1200)
  }
  c.fillStyle = shade(c, 0, -810, 670, '#56b6e96b', '#00316c00')
  c.fillRect(-680, -1500, 1360, 1400)
}
// A gathered valance. All folds share one surface and taper towards the tie.
function drapery() {
  const map = paint(256, 512, (c, w, h) => {
    c.fillStyle = gradient(c, 0, 0, 0, h, ['#2f0615', '#910f19', '#520817', '#73101b', '#2c0616'])
    c.fillRect(0, 0, w, h)
    for (const x of [8, 16, 229, 236, 246]) {
      c.fillStyle = '#e1a14a'
      c.fillRect(x, 0, x === 236 ? 5 : 2, h)
    }
    for (let i = 0; i < 5; i++) {
      c.fillStyle = gradient(c, (i * w) / 5, 0, w / 5, 0, [
        '#1b0514c9',
        '#eb53422e',
        '#ff8a653d',
        '#39021351',
        '#160714b0',
      ])
      c.fillRect((i * w) / 5, 0, w / 5, h)
    }
  })
  const fabric = new T.PlaneGeometry(1, 1, 56, 20)
  const { position, uv } = fabric.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const fold = Math.sin(u * 10 * Math.PI)
    position.setXYZ(
      i,
      u * (0.5 + v ** 2 * 3.2),
      3.5 * v + Math.sin(u * Math.PI) * v * -0.39,
      fold * (0.08 + 0.11 * v),
    )
  }
  fabric.computeVertexNormals()
  return new T.Mesh(
    fabric,
    new T.MeshPhongMaterial({ map, side: T.DoubleSide, specular: 0x5f1711, shininess: 8 }),
  )
}
function silk(c, w, h) {
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#801013', '#f23812', '#ff802e', '#ff4919', '#8c0912'])
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 32; i++) {
    c.fillStyle = gradient(c, i * 16, 0, 16, 0, ['#8b080e88', '#ffce6544', '#ff401500', '#af0b2044'])
    c.fillRect(i * 16, 0, 16, h)
  }
  for (let i = 0; i < 4; i++) {
    const x = 64 + i * 128
    c.fillStyle = shade(c, x, 128, 92, '#fff3a2a9', '#ff812000')
    c.fillRect(x - 64, 0, 128, h)
    c.save()
    c.translate(x, 128)
    c.scale(0.68, 1)
    c.strokeStyle = '#ffdf78'
    c.lineWidth = 4
    c.rotate(Math.PI / 4)
    c.strokeRect(-44, -44, 88, 88)
    c.strokeRect(-34, -34, 68, 68)
    c.fillStyle = '#fff0a5'
    c.fillRect(-16, -16, 32, 32)
    c.restore()
  }
  c.fillStyle = '#ffc05e'
  for (const y of [20, 28, 225, 233]) c.fillRect(0, y, w, 3)
}
export function createRoom(sky, shadow) {
  const room = new T.Group()
  room.scale.setScalar(112)
  room.position.set(0, floorY + room.scale.y, 615)
  const plain = (color) => new T.MeshBasicMaterial({ color })
  const surface = (map) => new T.MeshBasicMaterial({ map })
  const wood = new T.MeshPhongMaterial({ color: 0x652119, specular: 0xa14e29, shininess: 19 })
  const brass = new T.MeshPhongMaterial({ color: 0xe99a45, specular: 0xffdb9c, shininess: 19 })
  const dark = plain(0x220d15)
  const screen = surface(paint(512, 1024, panel))
  const glow = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [x, a] of [
      [0, 1],
      [0.24, 0.54],
      [0.53, 0.13],
      [1, 0],
    ])
      g.addColorStop(x, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  function halo(parent, x, y, z, w, h, opacity) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color: 0xff6020,
        opacity,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    sprite.position.set(x, y, z)
    sprite.scale.set(w, h, 1)
    parent.add(sprite)
    return sprite
  }
  function mesh(parent, geo, material, x, y, z) {
    const obj = new T.Mesh(geo, material)
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  const walls = new T.Group()
  room.add(walls)
  const quad = new T.PlaneGeometry(1, 1)
  const box = new T.BoxGeometry(1, 1, 1)
  const pole = new T.CylinderGeometry(1, 1, 1, 32)
  function column(x, z) {
    const pool = mesh(walls, quad, shadow, x, -0.992, z)
    pool.scale.set(2.3, 1.75, 1)
    pool.rotation.x = -Math.PI / 2
    mesh(walls, pole, wood, x, 3, z).scale.set(0.31, 10, 0.31)
    for (const [y, r, h, mat] of [
      [0.12, 0.34, 0.08, brass],
      [-0.02, 0.36, 0.16, dark],
      [-0.27, 0.4, 0.34, wood],
      [-0.47, 0.41, 0.08, brass],
      [-0.8, 0.42, 0.6, dark],
      [4.85, 0.34, 0.08, brass],
      [4.72, 0.32, 0.024, brass],
    ]) {
      mesh(walls, pole, mat, x, y, z).scale.set(r, h, r)
    }
  }
  // Extend only the dark sky to the top of a tablet or side view, without stretching stars.
  const backdrop = new T.PlaneGeometry(22, 24, 1, 6)
  const uv = backdrop.attributes.uv
  const tint = []
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i) * 1.5
    uv.setY(i, v > 1 ? 1 - (v - 1) * 0.12 : v)
    const light = v > 1 ? 0 : 1
    tint.push(light, light, light)
  }
  backdrop.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  mesh(room, backdrop, new T.MeshBasicMaterial({ map: sky, vertexColors: true }), 4.7, -2.68, -18)
  const floor = mesh(room, quad, surface(paint(2048, 1280, floorboards)), 0, -1, -1)
  floor.rotation.x = -Math.PI / 2
  floor.scale.set(38, 24, 1)
  const ball = new T.SphereGeometry(1, 12, 8)
  // Buds and flower centres are only a few pixels across even on desktop.
  const bud = new T.SphereGeometry(1, 6, 4)
  const turned = (points, n = 24) =>
    new T.LatheGeometry(
      points.map(([r, y]) => new T.Vector2(r, y)),
      n,
    )
  // A distant tower behind the balustrade. Its roofs move against the mountains in side view.
  const tile = plain(0x152235)
  const windowLight = plain(0xffbb64)
  const eaves = turned(
    [
      [0.3, 0],
      [0.61, 0.035],
      [0.65, 0.12],
      [0.44, 0.11],
      [0.18, 0.23],
      [0, 0.35],
    ],
    8,
  )
  for (let i = 0; i < 4; i++) {
    const y = -1.42 + 0.44 * i
    const scale = 1 - 0.11 * i
    mesh(walls, eaves, tile, 2.95, y, -16.1).scale.setScalar(scale)
    mesh(walls, box, tile, 2.95, y - 0.2, -16.1).scale.set(0.68 * scale, 0.47, 0.55 * scale)
    for (let j = -3; j <= 3; j++)
      mesh(walls, quad, windowLight, 2.95 + j * 0.083 * scale, y - 0.12, -16.09 + 0.28 * scale).scale.set(
        0.042 * scale,
        0.1,
        1,
      )
  }
  mesh(walls, pole, tile, 2.95, 0.22, -16.1).scale.set(0.023, 0.41, 0.023)
  halo(walls, 2.95, -0.49, -15.7, 1.4, 1.9, 0.21)

  const glaze = new T.MeshPhongMaterial({ color: 0x287879, specular: 0xbaedcf, shininess: 52 })
  const porcelain = new T.MeshPhongMaterial({ color: 0xb5cec5, specular: 0xf4e3a0, shininess: 24 })
  const petal = new T.MeshLambertMaterial({ color: 0xed5464 })
  const vase = turned([
    [0.16, 0],
    [0.14, 0.09],
    [0.26, 0.26],
    [0.265, 0.38],
    [0.12, 0.57],
    [0.1, 0.73],
    [0.15, 0.79],
  ])
  const cup = turned(
    [
      [0.05, 0],
      [0.1, 0.04],
      [0.12, 0.15],
      [0.1, 0.15],
      [0.085, 0.05],
      [0, 0.05],
    ],
    16,
  )
  function teaStand(side) {
    const z = -10.72
    const put = (geo, mat, x, y, dz, a, b = a, d = a) => {
      const part = mesh(walls, geo, mat, side * x, y, z + dz)
      if (a) part.scale.set(a, b, d)
      return part
    }
    // Rosewood console, celadon vase, porcelain pot and cups.
    put(box, wood, 6.23, 0.27, 0, 2.84, 0.16, 0.93)
    put(box, brass, 6.23, 0.24, 0, 2.86, 0.024, 0.95)
    put(box, dark, 6.23, 0.078, 0, 2.54, 0.23, 0.76)
    put(quad, shadow, 6.23, -0.992, 0, 4.6, 1.8, 1).rotation.x = -Math.PI / 2
    for (const x of [5.03, 7.43]) {
      for (const dz of [-0.33, 0.33]) put(box, wood, x, -0.45, dz, 0.13, 1.1, 0.13)
      put(ball, brass, x, 0.077, 0.4, 0.055)
    }
    put(vase, glaze, 5.46, 0.35, 0)
    put(pole, brass, 5.46, 1.135, 0, 0.146, 0.034, 0.146)
    put(pole, brass, 5.46, 0.399, 0, 0.165, 0.042, 0.165)
    put(ball, porcelain, 6.43, 0.539, 0, 0.3, 0.21, 0.26)
    put(new T.TorusGeometry(0.16, 0.033, 6, 18), porcelain, 6.71, 0.57, 0)
    put(new T.CylinderGeometry(0.044, 0.091, 0.335, 12), porcelain, 6.126, 0.598, 0).rotation.z = side * 0.96
    put(ball, glaze, 6.43, 0.728, 0, 0.194, 0.056, 0.174)
    put(ball, brass, 6.43, 0.81, 0, 0.052)
    put(quad, shadow, 6.43, 0.356, 0, 1.12, 0.74, 1).rotation.x = -Math.PI / 2
    put(quad, shadow, 5.46, 0.356, 0, 0.81, 0.64, 1).rotation.x = -Math.PI / 2
    for (const x of [6.04, 6.91, 7.23]) {
      put(cup, porcelain, x, 0.35, 0.2)
      put(pole, wood, x, 0.46, 0.2, 0.094, 0.01, 0.094)
      put(quad, shadow, x, 0.356, 0.2, 0.4, 0.35, 1).rotation.x = -Math.PI / 2
    }
    // Tapered plum twigs. The blossoms are part of the fixed batches, with no particle loop.
    for (const points of [
      [
        [5.46, 1.08, 0],
        [5.36, 1.49, 0],
        [4.91, 1.85, 0.06],
        [4.68, 2.31, 0],
        [4.15, 2.56, 0.09],
      ],
      [
        [5.44, 1.08, 0],
        [5.53, 1.67, 0],
        [5.89, 1.94, 0.06],
        [6.13, 2.37, 0.14],
      ],
      [
        [5.36, 1.49, 0],
        [4.95, 1.59, 0.02],
        [4.59, 1.93, 0.11],
        [4.14, 1.95, 0.23],
      ],
      [
        [5.53, 1.67, 0],
        [5.24, 2.07, 0],
        [5.14, 2.51, 0.18],
        [4.82, 2.91, 0.24],
      ],
    ]) {
      const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
      const twig = new T.TubeGeometry(path, 12, 0.024, 5)
      put(twig, dark, 0, 0, 0).rotation.y = side < 0 ? Math.PI : 0
      for (let j = 3; j <= 10; j++) {
        const { x, y, z } = path.getPoint(j / 10)
        const dx = (j % 2 ? 1 : -1) * 0.058
        if (j % 3 === 0) put(bud, petal, x + dx, y, side * z, 0.045)
        else {
          for (let i = 0; i < 5; i++) {
            const angle = (2 * Math.PI * i) / 5 + j
            put(
              bud,
              petal,
              x + dx + Math.cos(angle) * 0.056,
              y + Math.sin(angle) * 0.056,
              side * z,
              0.046,
              0.046,
              0.031,
            )
          }
          put(bud, brass, x + dx, y, side * z + 0.023, 0.036)
        }
      }
    }
  }
  // Side walls turn towards the viewer. Their columns sit in front of the screens.
  const curtain = drapery()
  for (const side of [-1, 1]) {
    teaStand(side)
    const fabric = curtain.clone()
    fabric.scale.x = -side
    fabric.position.set(side * 8.3, 0.62, -11.55)
    fabric.scale.x *= 1.24
    mesh(walls, pole, brass, side * 7.94, 0.74, -11.55).scale.set(0.43, 0.124, 0.24)
    walls.add(fabric)
    for (const x of [5.8, 9.05]) {
      mesh(walls, quad, screen, x * side, 2.7, -13).scale.set(3.3, 7.6, 1)
      column((x - 1.65) * side, -12.8)
    }
    column(10.6 * side, -12.8)
    for (const z of [-11, -7, -3]) {
      const wall = mesh(walls, quad, screen, 10.6 * side, 2.7, z)
      wall.scale.set(4, 7.6, 1)
      wall.rotation.y = (-side * Math.PI) / 2
      column(10.4 * side, z + 2)
    }
    // Decorative moon gate, with a thin brass lip and an open view to the mountains.
    for (const [r, width, mat] of [
      [4.75, 0.21, wood],
      [4.52, 0.038, brass],
      [5.01, 0.032, brass],
    ]) {
      const gate = mesh(walls, new T.TorusGeometry(r, width, 12, 96, Math.PI), mat, 0, 2.65, -12.28)
      gate.rotation.z = (side * Math.PI) / 2
    }
    halo(walls, side * 7.4, 1.45, -11.7, 5, 5, 0.27)
  }
  for (const y of [0.13, 0.49]) mesh(walls, box, wood, 0, y, -13.1).scale.set(9, 0.12, 0.14)
  mesh(walls, box, brass, 0, 0.56, -13.1).scale.set(9, 0.027, 0.16)
  for (let i = -6; i <= 6; i++) {
    mesh(walls, box, wood, i * 0.65, -0.43, -13.1).scale.set(0.077, 2, 0.09)
    const fret = mesh(walls, box, wood, i * 0.65, 0.305, -13.03)
    fret.scale.set(0.23, 0.23, 0.077)
    fret.rotation.z = Math.PI / 4
    mesh(walls, ball, brass, i * 0.65, 0.305, -12.986).scale.setScalar(0.051)
  }
  const paper = surface(paint(512, 256, silk))
  const lanternShape = new T.LatheGeometry(
    [
      [0.29, -0.58],
      [0.4, -0.54],
      [0.51, -0.42],
      [0.58, -0.19],
      [0.595, 0],
      [0.58, 0.19],
      [0.51, 0.42],
      [0.4, 0.54],
      [0.29, 0.58],
    ].map(([x, y]) => new T.Vector2(x, y)),
    48,
  )
  const cord = plain(0xdf3418)
  const lamps = []
  function lantern(side, far) {
    const group = new T.Group()
    room.add(group)
    const light = mesh(group, lanternShape, paper, 0, 0, 0)
    light.rotation.y = Math.PI / 4
    for (const sign of [-1, 1]) {
      mesh(group, pole, dark, 0, sign * 0.61, 0).scale.set(0.31, 0.13, 0.31)
      mesh(group, pole, brass, 0, sign * 0.558, 0).scale.set(0.37, 0.043, 0.37)
      mesh(group, pole, brass, 0, sign * 0.68, 0).scale.set(0.3, 0.032, 0.3)
    }
    mesh(group, pole, cord, 0, 3.1, 0).scale.set(0.018, 5, 0.018)
    mesh(group, pole, cord, 0, -0.84, 0).scale.set(0.024, 0.41, 0.024)
    mesh(group, new T.SphereGeometry(0.096, 14, 10), brass, 0, -0.85, 0)
    mesh(group, new T.CylinderGeometry(0.042, 0.095, 0.59, 16), cord, 0, -1.29, 0)
    for (const sign of [-1, 1]) {
      const tassel = mesh(group, new T.CylinderGeometry(0.011, 0.031, 0.58, 8), cord, sign * 0.082, -1.28, 0)
      tassel.rotation.z = sign * 0.158
    }
    const bloom = halo(group, 0, 0, 0.64, 3.9, 3.9, 0.56)
    batchFixtures(group)
    group.scale.setScalar(far ? 0.58 : 0.89)
    group.position.set(side * (far ? 2.03 : 7.48), far ? 1.59 : 1.72, far ? -11.95 : -8.18)
    lamps.push({ group, side, far, bloom })
  }
  for (const side of [-1, 1]) {
    lantern(side, false)
    lantern(side, true)
  }
  batchFixtures(walls)
  batchFixtures(room)
  function animate(t) {
    for (const { group, side, far, bloom } of lamps) {
      const angle = Math.sin(t * 1.28 + side * 2 + Number(far))
      group.rotation.z = angle * 0.042
      bloom.material.opacity = 0.54 + angle * 0.055
    }
  }
  return { room, animate }
}
