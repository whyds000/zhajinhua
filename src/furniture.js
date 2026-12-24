import * as T from 'three'
import { batchFixtures, paint } from './geometry.js'
import { depth, floorY, seatHeight, seatScale } from './table-view.js'

const tau = Math.PI * 2
function cylinder(parent, rt, rb, h, z, material) {
  const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, rt > 100 ? 192 : 48, 1, true), material)
  mesh.rotation.x = Math.PI / 2
  mesh.position.z = z
  parent.add(mesh)
  return mesh
}
// Rotate a cross-section around the tabletop. The same radial UVs work for
// the flat felt, the recessed wood inlay and the rounded cushion above it.
function rail(map) {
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
      map,
      color: 0xc4d5f2,
      specular: 0x1c1112,
      shininess: 48,
    }),
  )
}
export function makeTable(map, shadow) {
  const board = new T.Group()
  const edge = paint(512, 512, (ctx, s) => {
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
  const brass = new T.MeshPhongMaterial({ color: 0xe4a052, specular: 0xffdf9d, shininess: 32 })
  const wood = new T.MeshPhongMaterial({ map: edge, specular: 0x482012 })
  const rosewood = new T.MeshPhongMaterial({ color: 0x581d17, specular: 0x762b1d })
  const jade = new T.MeshPhongMaterial({ color: 0x098886, specular: 0x8ae6db, shininess: 28 })
  board.add(rail(map))
  // Recess the apron below the lip to leave room for knees and boots.
  cylinder(board, 670, 670, 6, 0, brass)
  cylinder(board, 670, 644, 10, -8, rosewood)
  cylinder(board, 644, 638, 31, -28.5, wood)
  cylinder(board, 645, 646, 3, -14, brass)
  cylinder(board, 640, 639, 3, -43, brass)
  cylinder(board, 638, 609, 15, -52, rosewood)
  cylinder(board, 609, 608, 4, -61, brass)
  for (const [r, tube, z] of [
    [617, 1.6, 7],
    [633, 2, 16],
    [655, 1.65, 20],
  ]) {
    const wire = new T.Mesh(new T.TorusGeometry(r, tube, 6, 192), brass)
    wire.position.z = z
    board.add(wire)
  }
  // Twelve enamel studs set into the crown of the rail.
  const stone = new T.SphereGeometry(1, 16, 8)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * tau) / 12
    for (const [mat, z, k] of [
      [brass, 21, 1],
      [jade, 23, 0.74],
    ]) {
      const stud = new T.Mesh(stone, mat)
      stud.position.set(644 * Math.cos(a), 644 * Math.sin(a), z)
      stud.rotation.z = a
      stud.scale.set(10 * k, 17 * k, 4 * k)
      board.add(stud)
    }
  }
  const lathe = new T.LatheGeometry(
    [
      [40, floorY],
      [44, floorY + 8],
      [33, floorY + 18],
      [29, -117],
      [37, -95],
      [55, -76],
      [56, -52],
    ].map(([x, y]) => new T.Vector2(x, y)),
    24,
  )
  const shade = new T.PlaneGeometry(1, 1)
  for (const x of [-388, 388])
    for (const y of [-344, 344]) {
      const leg = new T.Mesh(lathe, rosewood)
      leg.rotation.x = Math.PI / 2
      leg.position.set(x, y, 0)
      board.add(leg)
      for (const [z, r] of [
        [-76, 56],
        [-88, 46],
        [floorY + 9, 44],
      ])
        cylinder(board, r, r, 5, z, brass).position.set(x, y, z)
      const foot = new T.Mesh(shade, shadow)
      foot.position.set(x, y, floorY + 1)
      foot.scale.set(225, 214, 1)
      board.add(foot)
    }
  const pool = new T.Mesh(shade, shadow)
  pool.scale.set(2120, 2100, 1)
  pool.position.z = floorY + 0.6
  board.add(pool)
  batchFixtures(board)
  board.rotation.x = -Math.PI / 2
  board.scale.y = depth
  return board
}

// One template, instanced by finish. Local +Z points at the table, as for the actors.
export function makeChairs(shadow) {
  const chair = new T.Group()
  const wood = new T.MeshPhongMaterial({ color: 0x672722, specular: 0x753b28, shininess: 24 })
  const gold = new T.MeshPhongMaterial({ color: 0xda9041, specular: 0xffde93, shininess: 32 })
  const cushion = new T.MeshPhongMaterial({ color: 0x125453, specular: 0x245459, shininess: 12 })
  const floor = (floorY - seatHeight) / seatScale
  const ball = new T.SphereGeometry(1, 24, 12)
  const stud = new T.SphereGeometry(1, 10, 6)
  const post = new T.CylinderGeometry(1, 1, 1, 12)
  const shade = new T.PlaneGeometry(1, 1)
  function part(geometry, material, x, y, z, w = 1, h = 1, d = 1) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    chair.add(mesh)
    return mesh
  }
  function curve(mat, radius, points) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    part(new T.TubeGeometry(path, points.length === 3 ? 10 : 24, radius, 7), mat, 0, 0, 0)
  }
  // Curved crest rail, open back, brass key fret and a jade centre boss.
  const crest = [
    [-1.12, -0.82, -0.54],
    [-1.08, -0.36, -0.82],
    [-0.7, -0.08, -1.05],
    [0, 0.04, -1.13],
    [0.7, -0.08, -1.05],
    [1.08, -0.36, -0.82],
    [1.12, -0.82, -0.54],
  ]
  curve(wood, 0.112, crest)
  curve(
    gold,
    0.026,
    crest.map(([x, y, z]) => [x * 1.02, y + 0.08, z - 0.07]),
  )
  part(ball, wood, 0, -0.96, -1.07, 0.66, 1, 0.106)
  part(new T.TorusGeometry(0.365, 0.036, 8, 28), gold, 0, -0.64, -1.17)
  part(ball, cushion, 0, -0.64, -1.167, 0.339, 0.339, 0.071)
  for (const s of [-1, 1]) {
    curve(gold, 0.027, [
      [0, -0.38, -1.22],
      [0.22 * s, -0.64, -1.23],
      [0, -0.89, -1.22],
    ])
    curve(wood, 0.074, [
      [s * 0.72, -1.96, -0.64],
      [s * 0.85, -1.2, -0.75],
      [s * 0.72, -0.1, -1.06],
    ])
    part(post, wood, s * 1.12, -1.33, -0.54, 0.084, 1.19, 0.084)
    part(stud, gold, s * 1.12, -0.82, -0.54, 0.117, 0.127, 0.117)
    for (const z of [-0.64, 0.64]) {
      const x = 0.81 * s
      part(post, wood, x, (floor - 1.99) / 2, z, 0.109, -1.99 - floor, 0.109)
      for (const y of [floor + 0.13, -2.35]) part(post, gold, x, y, z, 0.12, 0.076, 0.12)
      part(shade, shadow, x, floor + 0.012, z, 0.91, 1.05).rotation.x = -Math.PI / 2
    }
    part(post, wood, 0, -3.35, s * 0.64, 0.07, 1.62, 0.07).rotation.z = Math.PI / 2
    part(post, wood, s * 0.81, -3.17, 0, 0.07, 1.28, 0.07).rotation.x = Math.PI / 2
  }
  part(stud, gold, 0, -0.64, -1.236, 0.094, 0.094, 0.061)
  part(ball, wood, 0, -2, 0, 1.25, 0.21, 1.09)
  part(ball, cushion, 0, -1.87, 0, 1.14, 0.23, 0.97)
  for (const [y, r] of [
    [-1.87, 1.12],
    [-2, 1.24],
  ])
    part(new T.TorusGeometry(r, 0.03, 6, 40), gold, 0, y, 0, 1, 0.87).rotation.x = Math.PI / 2
  part(shade, shadow, 0, floor + 0.007, 0, 4.6, 4.2).rotation.x = -Math.PI / 2
  batchFixtures(chair)
  const group = new T.Group()
  for (const mesh of chair.children) group.add(new T.InstancedMesh(mesh.geometry, mesh.material, 12))
  const transform = new T.Object3D()
  transform.scale.setScalar(seatScale)
  function arrange(layout) {
    layout.forEach(({ x, z, yaw }, i) => {
      transform.position.set(x, seatHeight, z)
      transform.rotation.y = yaw
      transform.updateMatrix()
      for (const mesh of group.children) mesh.setMatrixAt(i, transform.matrix)
    })
    for (const mesh of group.children) {
      mesh.count = layout.length
      mesh.instanceMatrix.needsUpdate = true
      mesh.boundingSphere = null
    }
  }
  return { group, arrange }
}
