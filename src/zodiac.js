import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export { names } from './identity.js'
const coats = [
  0x364990, 0x8c2128, 0x162950, 0xe12d58, 0xad1719, 0x52278a, 0x155567, 0x7f3689, 0xce3214, 0x143981,
  0x1d6e52, 0xb2234e,
]
const furs = [
  0x8da2c3, 0xb06b3e, 0xff9722, 0xfff1e6, 0x32cbb1, 0x75c342, 0xba6038, 0xffcf91, 0xa15129, 0xffefdb,
  0xe29443, 0xff9b87,
]
const cream = 0xffe6bd,
  white = 0xfff5e6,
  ink = 0x30131b,
  pink = 0xff867b,
  red = 0xe1281d,
  gold = 0xffbf44,
  jade = 0x087e78
const skin = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x382017, shininess: 19 })
const shiny = new T.MeshPhongMaterial({ vertexColors: true, specular: 0xffdf91, shininess: 35 })
const glass = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x876555, shininess: 60 })
const spheres = [new T.SphereGeometry(1, 24, 18), new T.SphereGeometry(1, 14, 10)]
const lightSpheres = [new T.SphereGeometry(1, 16, 12), new T.SphereGeometry(1, 10, 7)]
const vec = ([x, y, z]) => new T.Vector3(x, y, z)

// Each moving part is a single mesh per material. Bake the soft contact shadows into its vertices.
function batch(group, sphere) {
  const pieces = [...group.children]
  const occluders = pieces.filter((p) => p.scale.x < 1.05 && p.scale.x >= 0.145 && p.geometry === sphere)
  for (const mat of new Set(pieces.map((p) => p.material))) {
    const shapes = []
    for (const p of pieces.filter((p) => p.material === mat)) {
      p.updateMatrix()
      const geo = p.geometry.clone().applyMatrix4(p.matrix)
      const { position: pos, normal: nor } = geo.attributes
      const color = new T.Color(p.userData.dye),
        data = new Float32Array(pos.count * 3)
      for (let k = 0; k < pos.count; k++) {
        let ao = 1
        if (mat === skin) {
          for (const o of occluders) {
            if (o === p) continue
            const x = o.position.x - pos.getX(k),
              y = o.position.y - pos.getY(k),
              z = o.position.z - pos.getZ(k)
            const reach = x * nor.getX(k) + y * nor.getY(k) + z * nor.getZ(k)
            if (reach <= 0) continue
            const d = x * x + y * y + z * z + 0.001,
              sz = o.scale
            const rr =
              (d * d) / ((x * x) / (sz.x * sz.x) + (y * y) / (sz.y * sz.y) + (z * z) / (sz.z * sz.z) + 0.001)
            ao *= 1 - Math.min(0.53, (0.56 * rr * reach) / (d * Math.sqrt(d)))
          }
        }
        color.toArray(data, 3 * k)
        for (let j = 0; j < 3; j++) data[3 * k + j] *= Math.max(0.3, ao)
      }
      geo.setAttribute('color', new T.BufferAttribute(data, 3))
      shapes.push(geo)
      group.remove(p)
    }
    group.add(new T.Mesh(mergeGeometries(shapes), mat))
  }
}

export function animal(id, seated = false, lowDetail = false) {
  const [sphere, smallSphere] = lowDetail ? lightSpheres : spheres
  const root = new T.Group(),
    body = new T.Group(),
    head = new T.Group(),
    eyes = new T.Group()
  const fur = furs[id],
    robe = coats[id],
    both = (fn) => [-1, 1].forEach(fn)
  const arms = []
  let part = body
  function piece(geometry, c, mat = skin) {
    const p = new T.Mesh(geometry, mat)
    p.userData.dye = c
    part.add(p)
    return p
  }
  function ball(c, x, y, z, w, h = w, d = w, roll = 0, mat = skin) {
    const p = piece(Math.max(w, h, d) > 0.21 ? sphere : smallSphere, c, mat)
    p.position.set(x, y, z)
    p.scale.set(w, h, d)
    p.rotation.z = roll
    return p
  }
  function stroke(c, rad, points, mat = skin) {
    const path = new T.CatmullRomCurve3(points.map(vec))
    return piece(new T.TubeGeometry(path, lowDetail ? 10 : 18, rad, lowDetail ? 6 : 9, false), c, mat)
  }
  function point(c, from, to, r1, r2 = 0.001, mat = skin) {
    const start = vec(from),
      end = vec(to),
      dv = end.clone().sub(start)
    const p = piece(new T.CylinderGeometry(r2, r1, dv.length(), 16), c, mat)
    p.position.copy(start.lerp(end, 0.5))
    p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dv.normalize())
    return p
  }
  function hoop(c, x, y, z, r, w) {
    const p = piece(new T.TorusGeometry(r, w, lowDetail ? 6 : 10, lowDetail ? 20 : 32), c, shiny)
    p.position.set(x, y, z)
    return p
  }
  function diamond(c, x, y, z, w, h) {
    const p = piece(new T.OctahedronGeometry(1, 0), c, shiny)
    // All shapes in a batch have an index.
    if (!p.geometry.index)
      p.geometry.setIndex(Array.from({ length: p.geometry.attributes.position.count }, (_, i) => i))
    p.position.set(x, y, z)
    p.scale.set(w, h, w * 0.57)
  }
  const gem = [jade, red, red, 0xff6787, jade, jade, red, 0x9945d5, red, 0x267ccc, red, jade][id]
  // Brocade shoulders, layered silk collar, jade clasps and embroidered cuffs.
  const trim = [0, 2, 5, 9, 11].includes(id) ? 0xcf2920 : 0x113b53
  both((s) => {
    ball(trim, s * 0.59, -0.84, 0.03, 0.43, 0.39, 0.42, s * 0.45)
    ball(gold, s * 0.72, -0.858, 0.31, 0.33, 0.177, 0.236, s * -0.48, shiny)
    ball(robe, s * 0.72, -0.889, 0.4, 0.317, 0.168, 0.227, s * -0.48)
    stroke(trim, 0.108, [
      [s * 0.56, -0.69, 0.33],
      [s * 0.32, -0.85, 0.5],
      [0, -1.08, 0.59],
    ])
    stroke(
      gold,
      0.019,
      [
        [s * 0.82, -0.911, 0.625],
        [s * 0.63, -0.796, 0.58],
        [s * 0.51, -0.821, 0.51],
      ],
      shiny,
    )
  })
  ball(robe, 0, -0.98, 0, 0.79, 0.58, 0.56)
  both((s) => {
    ball(robe, 0.64 * s, -1, 0.26, 0.29, 0.39, 0.32, s * 0.56)
    stroke(
      gold,
      0.037,
      [
        [s * 0.74, -0.99, 0.63],
        [s * 0.59, -0.88, 0.62],
        [s * 0.49, -0.95, 0.56],
      ],
      shiny,
    )
    if (seated) {
      // Folded robe, bent knees and boots. The arm pivots at the existing shoulder.
      ball(robe, s * 0.36, -1.51, 0.31, 0.37, 0.33, 0.74)
      ball(trim, s * 0.38, -1.87, 0.84, 0.29, 0.54, 0.28)
      ball(ink, s * 0.38, -2.32, 0.95, 0.29, 0.22, 0.44)
      part = new T.Group()
      part.position.set(s * 0.71, -0.94, 0.36)
      ball(robe, 0, -0.03, 0.41, 0.28, 0.26, 0.59)
      ball(gold, 0, -0.04, 0.84, 0.28, 0.25, 0.105, 0, shiny)
      ball(id === 9 ? gold : fur, 0, -0.06, 1.04, 0.26, 0.21, 0.27)
      arms.push(part)
      part = body
    } else ball(id === 9 ? gold : fur, s * 0.715, -1.064, 0.69, 0.251, 0.201, 0.25, s * 0.23)
    stroke(
      gold,
      0.035,
      [
        [s * 0.45, -0.73, 0.43],
        [s * 0.26, -0.87, 0.535],
        [0, -1, 0.59],
      ],
      shiny,
    )
  })
  ball(gold, 0, -1, 0.684, 0.152, 0.152, 0.065, 0, shiny)
  ball(gem, 0, -1, 0.74, 0.098, 0.098, 0.068, 0, glass)
  part = head
  const H = id === 6 ? 0.995 : id === 5 ? 0.74 : 0.872,
    W = id === 6 ? 0.825 : 1
  ball(fur, 0, 0, 0, W, H, 0.845)
  if ([0, 2, 3, 4, 8, 10].includes(id))
    ball(id === 8 ? 0xffc580 : cream, 0, -0.375, 0.43, 0.795, 0.455, 0.415)
  const ear = (s, x, y, w, h, c = fur, lining = pink, rot = -s * 0.49) => {
    ball(c, s * x, y, 0.005, w, h, 0.226, rot)
    ball(lining, s * x, y, 0.156, w * 0.641, h * 0.737, 0.101, rot)
  }
  const muzzle = (color, width = 0.325, y = -0.317) => {
    both((s) => ball(color, s * width * 0.55, y, 0.763, width * 0.731, 0.198, 0.187))
    ball(ink, 0, y + 0.122, 0.96, 0.134, 0.088, 0.077, 0, glass)
    both((s) =>
      stroke(ink, 0.016, [
        [0, y + 0.097, 0.956],
        [0, y + 0.005, 0.954],
        [0.078 * s, y - 0.038, 0.953],
        [0.154 * s, y - 0.002, 0.95],
      ]),
    )
  }
  const smile = (y, z, width = 0.19) =>
    stroke(ink, 0.021, [
      [-width, y + 0.055, z - 0.015],
      [0, y, z],
      [width, y + 0.055, z - 0.015],
    ])
  const brows = (c, angle = 0.18, y = 0.316) =>
    both((s) => ball(c, 0.42 * s, y, 0.737, 0.147, 0.058, 0.058, s * angle))
  function cap(color, rim, w, height) {
    ball(color, 0, height, 0.08, w, 0.34, w * 0.95)
    ball(rim, 0, height - 0.056, 0.14, w * 1.079, 0.134, w)
    ball(gold, 0, height - 0.108, 0.14, w * 1.065, 0.064, w, 0, shiny)
    ball(gold, 0, height + 0.322, 0.065, 0.139, 0.055, 0.13, 0, shiny)
    ball(gem, 0, height + 0.418, 0.08, 0.104, 0.104, 0.104, 0, glass)
    ball(gold, 0, height - 0.02, w + 0.106, 0.125, 0.125, 0.054, 0, shiny)
    ball(gem, 0, height - 0.02, w + 0.15, 0.079, 0.079, 0.035, 0, glass)
  }
  function plum(x, y, z, color, scale) {
    for (let j = 0; j < 5; j++) {
      const angle = (tau * j) / 5
      ball(color, x + scale * Math.cos(angle), y + scale * Math.sin(angle), z, scale * 0.79)
    }
    ball(gold, x, y, z + scale * 0.7, scale * 0.63, scale * 0.63, 0.041, 0, shiny)
  }
  const tau = 2 * Math.PI
  switch (id) {
    case 0: // Rat
      both((s) => {
        ear(s, 0.754, 0.574, 0.48, 0.464, fur, 0xff918b)
        for (const i of [-1, 1])
          stroke(ink, 0.016, [
            [s * 0.56, -0.36, 0.79],
            [s * 0.81, -0.37 + 0.06 * i, 0.69],
            [s * 1.09, -0.36 + 0.14 * i, 0.55],
          ])
        ball(white, s * 0.065, -0.475, 0.926, 0.056, 0.104, 0.051)
      })
      muzzle(white, 0.308)
      // The scholar's cap and round spectacles
      cap(0x263853, red, 0.536, 0.77)
      both((s) => hoop(gold, s * 0.416, 0.004, 0.856, 0.232, 0.024))
      stroke(
        gold,
        0.023,
        [
          [-0.18, 0, 0.86],
          [0, 0.027, 0.88],
          [0.18, 0, 0.86],
        ],
        shiny,
      )
      brows(0x4a4858)
      ball(0x602934, 0, -0.205, 1.006, 0.145, 0.107, 0.098, 0, glass)
      break
    case 1: // Ox
      both((s) => {
        ear(s, 0.955, 0.236, 0.225, 0.39, fur, 0x723724, -s * 1.17)
        stroke(cream, 0.143, [
          [0.555 * s, 0.53, 0.01],
          [0.881 * s, 0.725, 0.01],
          [1.03 * s, 0.946, 0.01],
        ])
        point(cream, [1.03 * s, 0.916, 0.01], [1.063 * s, 1.248, 0.01], 0.15)
        ball(cream, 1.03 * s, 0.92, 0.01, 0.14)
      })
      hoop(gold, -0.99, -0.02, 0.238, 0.12, 0.035)
      both((s) => {
        const ring = hoop(gold, 0.765 * s, 0.65, 0.015, 0.153, 0.036)
        ring.rotation.y = Math.PI / 2
        ring.rotation.x = 0.485
      })
      ball(0xffbd80, 0, -0.365, 0.736, 0.639, 0.398, 0.32)
      brows(ink, 0.23)
      both((s) => ball(0x702d25, 0.224 * s, -0.266, 1.029, 0.083, 0.056, 0.034, -s * 0.3))
      hoop(gold, 0, -0.504, 1.043, 0.152, 0.039)
      for (let i = -1; i < 2; i++) ball(0x61301d, 0.153 * i, 0.8, 0.35, 0.169, 0.208, 0.13, -0.3)
      break
    case 2: // Tiger
      both((s) => {
        point(cream, [s * 0.68, -0.35, 0.04], [s * 1.056, -0.38, 0.061], 0.235)
        point(fur, [s * 0.78, -0.19, 0.04], [s * 1.105, -0.155, 0.049], 0.19)
        ball(cream, s * 0.414, 0.183, 0.749, 0.18, 0.085, 0.061, s * 0.3)
      })
      both((s) => {
        ear(s, 0.71, 0.57, 0.311, 0.33, ink, 0xffc077)
        for (const i of [0, 1])
          point(ink, [0.956 * s, 0.154 - i * 0.262, 0.326], [0.623 * s, 0.055 - i * 0.214, 0.692], 0.107)
        for (let i = 0; i < 3; i++)
          ball(0x6e3826, s * (0.44 + 0.088 * (i % 2)), -0.36 - 0.08 * i, 0.79 - i * 0.026, 0.023)
      })
      for (const [y, z, w] of [
        [0.744, 0.43, 0.2],
        [0.59, 0.626, 0.277],
        [0.451, 0.732, 0.245],
      ])
        ball(ink, 0, y, z, w, 0.044, 0.044)
      stroke(ink, 0.039, [
        [0, 0.763, 0.438],
        [0, 0.636, 0.58],
        [0, 0.456, 0.729],
      ])
      brows(ink, 0.352, 0.27)
      muzzle(white, 0.355)
      break
    case 3: // Rabbit
      both((s) => ear(s, 0.466, 1.033, 0.251, 0.783, fur, 0xff9da4, -s * 0.214))
      plum(-0.63, 0.65, 0.446, 0xdc114a, 0.166)
      plum(-0.855, 0.447, 0.354, 0xff8ba6, 0.093)
      stroke(
        gold,
        0.017,
        [
          [-0.84, 0.48, 0.43],
          [-0.963, 0.283, 0.411],
          [-0.962, 0.095, 0.396],
        ],
        shiny,
      )
      ball(jade, -0.962, 0.061, 0.396, 0.064, 0.106, 0.062, 0, glass)
      ball(0xec777b, 0, -0.211, 0.888, 0.104, 0.069, 0.044)
      smile(-0.37, 0.855, 0.105)
      break
    case 4: // Azure dragon
      for (let i = -2; i <= 2; i++) {
        const y = 1.137 - Math.abs(i) * 0.113
        ball(0x007b85, i * 0.211, 0.714, -0.11, 0.227, y - 0.695, 0.294, -i * 0.28)
        point(0x007b85, [i * 0.22, 0.817, -0.11], [i * 0.24 + 0.12, y + 0.074, -0.225], 0.168)
      }
      both((s) => {
        for (let i = 0; i < 3; i++) {
          ball(0x12a396, s * (0.758 + i * 0.092), -0.208 + i * 0.176, 0.492 - i * 0.114, 0.102, 0.08, 0.067)
        }
        stroke(
          gold,
          0.024,
          [
            [s * 0.038, 0.47, 0.732],
            [s * 0.27, 0.595, 0.608],
            [s * 0.41, 0.727, 0.46],
          ],
          shiny,
        )
      })
      both((s) => {
        ear(s, 0.951, 0.382, 0.168, 0.433, jade, 0x5ff6c8, -s * 1.02)
        for (let i = 0; i < 3; i++) {
          const y = 0.324 - 0.29 * i
          point(jade, [0.792 * s, y - 0.16, -0.03], [1.303 * s, y + 0.19, 0.06], 0.32)
        }
        stroke(
          gold,
          0.107,
          [
            [s * 0.472, 0.607, 0],
            [s * 0.684, 0.988, 0],
            [s * 0.625, 1.363, 0.015],
          ],
          shiny,
        )
        stroke(
          gold,
          0.085,
          [
            [s * 0.671, 0.997, 0],
            [s * 0.923, 1.12, 0.031],
            [s * 0.988, 1.28, 0.06],
          ],
          shiny,
        )
        ball(gold, s * 0.625, 1.363, 0.015, 0.105, 0.112, 0.108, 0, shiny)
        ball(gold, s * 0.988, 1.28, 0.06, 0.085, 0.085, 0.085, 0, shiny)
        ball(0x006c71, s * 0.44, 0.297, 0.738, 0.248, 0.091, 0.086, s * 0.36)
        point(jade, [s * 0.55, 0.33, 0.733], [s * 0.886, 0.603, 0.55], 0.097)
      })
      ball(0x88ebbb, 0, -0.31, 0.772, 0.559, 0.307, 0.328)
      both((s) => {
        ball(0x086060, s * 0.192, -0.211, 1.074, 0.064, 0.05, 0.03)
        stroke(
          0xffcd66,
          0.03,
          [
            [s * 0.318, -0.409, 1.06],
            [s * 0.593, -0.363, 1.005],
            [s * 0.977, -0.593, 0.925],
            [s * 1.24, -0.507, 0.756],
            [s * 1.19, -0.319, 0.71],
            [s * 1.082, -0.36, 0.731],
          ],
          shiny,
        )
      })
      smile(-0.514, 1.006, 0.2)
      diamond(gold, 0, 0.519, 0.702, 0.13, 0.21)
      break
    case 5: // Snake
      cap(0x692685, 0x371743, 0.498, 0.66)
      both((s) => ball(gold, s * 0.537, 0.694, 0.23, 0.089, 0.214, 0.053, -s * 0.68, shiny))
      ball(0xe1f08f, 0, -0.33, 0.515, 0.797, 0.38, 0.408)
      smile(-0.317, 0.93, 0.284)
      both((s) => {
        ball(0x437938, s * 0.12, -0.147, 0.894, 0.033, 0.051, 0.03, -s * 0.284)
        stroke(0xef3156, 0.027, [
          [0, -0.323, 0.921],
          [0, -0.49, 1.042],
          [s * 0.115, -0.606, 1.096],
        ])
        for (let i = 0; i < 3; i++)
          ball(0x469238, s * (0.706 + 0.069 * i), 0.225 - 0.079 * i, 0.546 - 0.06 * i, 0.053)
      })
      diamond(0xffd45a, 0, 0.374, 0.75, 0.113, 0.14)
      diamond(0xffd45a, 0, 0.573, 0.547, 0.075, 0.091)
      break
    case 6: // Horse
      both((s) => {
        stroke(0x8b2822, 0.059, [
          [s * 0.64, 0.498, 0.398],
          [s * 0.616, 0.049, 0.591],
          [s * 0.486, -0.397, 0.718],
        ])
        hoop(gold, s * 0.55, -0.244, 0.736, 0.117, 0.03)
      })
      both((s) => ear(s, 0.557, 0.827, 0.198, 0.398, fur, 0x57271e, -s * 0.28))
      ball(0xffe8c3, 0, 0.138, 0.807, 0.134, 0.49, 0.063)
      for (let i = 0; i < 4; i++)
        ball(0x602813, (i - 1.5) * 0.19, 0.79, 0.514, 0.18, 0.375 - i * 0.028, 0.176, -0.679)
      ball(0xffbd84, 0, -0.457, 0.767, 0.604, 0.431, 0.353)
      both((s) => ball(0x693922, s * 0.243, -0.405, 1.09, 0.073, 0.053, 0.047, -s * 0.484))
      smile(-0.648, 1.083, 0.19)
      break
    case 7: // Ram
      plum(0.626, 0.616, 0.663, 0x9f4dbe, 0.139)
      plum(0.444, 0.765, 0.685, 0xff91be, 0.089)
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        ball(white, 0.816 * Math.cos(a), 0.784 * Math.sin(a), 0.035, 0.292)
      }
      both((s) => {
        ear(s, 0.937, -0.18, 0.18, 0.396, cream, pink, -s * 1.72)
        const path = []
        for (let i = 0; i < 25; i++) {
          const a = i * 0.235 + 0.61,
            r = 0.432 - i * 0.014
          path.push([s * (0.907 - r * Math.cos(a)), 0.464 + r * Math.sin(a), 0.26 + i * 0.013])
        }
        stroke(0xaa602d, 0.149, path)
        ball(0xf7b765, ...path.at(-1), 0.135)
      })
      for (let i = -2; i <= 2; i++)
        ball(white, 0.305 * i, 0.692 - 0.031 * i * i, 0.536 - 0.04 * Math.abs(i), 0.267)
      ball(0x924535, 0, -0.202, 0.848, 0.094, 0.064, 0.045)
      smile(-0.332, 0.804, 0.13)
      break
    case 8: // Monkey
      for (let j = -1; j <= 1; j++)
        ball(fur, 0.203 * j, 0.813, 0.02, 0.138, 0.266 - Math.abs(j) * 0.08, 0.146, -0.62)
      diamond(red, 0, 0.649, 0.808, 0.084, 0.127)
      both((s) => {
        ear(s, 0.968, -0.031, 0.342, 0.363, fur, 0xf59868)
        ball(0xffc580, s * 0.35, 0.056, 0.586, 0.459, 0.477, 0.261)
      })
      ball(0xffce91, 0, -0.384, 0.736, 0.573, 0.331, 0.202)
      hoop(gold, 0, 0, 0, 0.946, 0.047).rotation.x = 1.24
      stroke(
        gold,
        0.043,
        [
          [-0.89, 0.389, 0.266],
          [-0.5, 0.45, 0.687],
          [0, 0.525, 0.71],
          [0.5, 0.45, 0.687],
          [0.89, 0.389, 0.266],
        ],
        shiny,
      )
      both((s) => hoop(gold, s * 0.108, 0.548, 0.758, 0.11, 0.038))
      smile(-0.482, 0.929, 0.264)
      both((s) => ball(ink, s * 0.071, -0.265, 0.945, 0.021))
      break
    case 9: // Rooster
      both((s) => {
        ball(cream, s * 0.825, -0.093, 0.05, 0.24, 0.426, 0.218, s * 0.419)
        stroke(0x193558, 0.057, [
          [0, 0.579, 0.65],
          [s * 0.58, 0.502, 0.519],
          [s * 0.892, 0.353, 0.097],
        ])
      })
      diamond(gold, 0, 0.571, 0.698, 0.116, 0.149)
      for (let i = -1; i <= 1; i++)
        ball(red, i * 0.283, 0.861, 0.082, 0.201, 0.424 - 0.112 * Math.abs(i), 0.244, -i * 0.417)
      both((s) => ball(red, s * 0.099, -0.484, 0.769, 0.144, 0.233, 0.124, -s * 0.36))
      ball(0xff9815, 0, -0.301, 0.87, 0.231, 0.137, 0.209)
      point(0xffb618, [0, -0.174, 0.762], [0, -0.221, 1.261], 0.262)
      brows(ink, 0.232)
      break
    case 10: // Dog
      stroke(red, 0.068, [
        [-0.824, 0.44, 0.296],
        [-0.53, 0.554, 0.515],
        [0.111, 0.585, 0.637],
        [0.767, 0.437, 0.338],
      ])
      ball(red, -0.781, 0.498, 0.288, 0.141)
      for (const y of [0.6, 0.843]) ball(red, -0.988, y, 0.164, 0.28, 0.108, 0.099, 0.77 - y * 1.64)
      both((s) => {
        ear(s, 0.831, 0.524, 0.336, 0.548, 0x7e3a20, 0x4f2619, -s * 0.793)
        ball(white, 0.384 * s, 0.277, 0.762, 0.107, 0.064, 0.051, -s * 0.26)
      })
      ball(white, 0, -0.011, 0.787, 0.17, 0.45, 0.091)
      ball(0x502020, 0, -0.518, 0.809, 0.218, 0.16, 0.093)
      ball(pink, 0, -0.609, 0.865, 0.136, 0.159, 0.082)
      muzzle(white, 0.399)
      break
    case 11: // Pig
      cap(0xbf1427, 0x2a1c35, 0.59, 0.799)
      both((s) => ear(s, 0.739, 0.598, 0.343, 0.392, fur, 0xdb5367, -s * 0.759))
      ball(0xff6f77, 0, -0.234, 0.838, 0.427, 0.282, 0.227)
      both((s) => ball(0x963642, s * 0.152, -0.242, 1.041, 0.062, 0.095, 0.032))
      smile(-0.558, 0.66, 0.165)
      brows(0xb15142, -0.258)
  }
  both((s) => {
    const x = id === 6 ? 0.36 : id === 5 ? 0.482 : 0.416,
      z = id === 8 ? 0.845 : id === 5 ? 0.748 : 0.779
    if (![1, 2, 4, 6].includes(id))
      ball(0xff8375, s * 0.622, -0.224, id === 8 ? 0.766 : 0.675, 0.135, 0.072, 0.046).rotation.y = s * 0.579
    part = eyes
    ball(0x24121f, s * x, 0, z, 0.137, 0.176, 0.101, 0, glass)
    ball(0xfff8ee, s * x - 0.032, 0.056, z + 0.081, 0.048, 0.05, 0.024, 0, glass)
    ball(0xffcd9a, s * x + 0.048, -0.064, z + 0.089, 0.024, 0.024, 0.016, 0, glass)
    part = head
  })
  for (const group of [body, head, eyes, ...arms]) batch(group, sphere)
  head.add(eyes)
  root.add(body, head, ...arms)
  return { root, head, eyes, arms }
}
