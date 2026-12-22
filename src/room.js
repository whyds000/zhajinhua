import * as T from 'three'

// The camera faces the back wall. Widths are in room units, with 9.4 units
// visible vertically at the depth of the main lanterns.
function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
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
  c.fillStyle = shade(c, w / 2, 330, 620, '#e68a42', '#311117')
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
  c.fillStyle = shade(c, 250, 360, 480, '#26081958', '#130a1ae5')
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
  c.fillStyle = gradient(c, 0, 0, 0, h, ['#10071aed', '#0b091669', '#0b0714ba', '#080714'])
  c.fillRect(0, 0, w, h)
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
export function createRoom(sky) {
  const room = new T.Scene()
  const camera = new T.PerspectiveCamera((2 * Math.atan(0.47) * 180) / Math.PI, 1, 0.1, 80)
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
  room.background = new T.Color(0x100917)
  room.add(new T.HemisphereLight(0xffc391, 0x863535, 1.1))
  const key = new T.DirectionalLight(0xffca80, 1.7)
  key.position.set(-1, 2, 4)
  room.add(key)
  const view = mesh(room, quad, surface(sky), 2.63, 1.28, -18)
  view.scale.set(22, 14.5, 1)
  const floor = mesh(room, quad, surface(paint(1024, 1024, floorboards)), 0, -1, -7)
  floor.rotation.x = -Math.PI / 2
  floor.scale.set(26, 13, 1)
  // Side walls turn towards the viewer. Their columns sit in front of the screens.
  const curtain = drapery()
  for (const side of [-1, 1]) {
    const fabric = curtain.clone()
    fabric.scale.x = -side
    fabric.position.set(side * 9.21, 2.34, -11.55)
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
    halo(walls, side * 7.2, -1.56, -8.9, 3, 2.2, 0.18)
  }
  for (const y of [0.7, 1.02]) mesh(room, box, wood, 0, y, -13.1).scale.set(9, 0.14, 0.14)
  for (let i = -6; i <= 6; i++) mesh(room, box, wood, i * 0.65, 0, -13.1).scale.set(0.09, 2, 0.09)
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
    lamps.push({ group, side, far, bloom })
  }
  for (const side of [-1, 1]) {
    lantern(side, false)
    lantern(side, true)
  }
  function fit(w, h) {
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    const tall = w <= h
    walls.scale.x = Math.min(1, camera.aspect / 1.68)
    view.position.x = 5.9 - 4.3 * walls.scale.x
    view.position.y = tall ? 1.46 : 1.28
    for (const { group, side, far } of lamps) {
      const x = far ? 1.57 * walls.scale.x : 4.15 * camera.aspect
      group.visible = !far || camera.aspect > 1.23
      group.scale.setScalar(far ? 0.59 : tall ? Math.min(0.59, camera.aspect * 0.86) : 0.82 * walls.scale.x)
      group.position.set(side * x, far ? 4.78 : tall ? 3.12 : 2.63, far ? -11.95 : -10)
    }
  }
  function render(renderer, t) {
    camera.position.x = Math.sin(t * 0.27) * 0.035 * walls.scale.x
    for (const { group, side, far, bloom } of lamps) {
      const angle = Math.sin(t * 1.28 + side * 2 + Number(far))
      group.rotation.z = angle * 0.042
      bloom.material.opacity = 0.54 + angle * 0.055
    }
    renderer.render(room, camera)
  }
  return { fit, render }
}
