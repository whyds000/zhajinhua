import { CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Bake only the fixed parts of one object. Each lamp and chair can still move as a unit.
export function batchFixtures(group) {
  const batches = new Map()
  for (const child of group.children) {
    if (!child.isMesh || child.scale.x < 0) continue
    if (!batches.has(child.material)) batches.set(child.material, [])
    batches.get(child.material).push(child)
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue
    const geometry = mergeGeometries(
      parts.map((part) => {
        part.updateMatrix()
        return part.geometry.clone().applyMatrix4(part.matrix)
      }),
    )
    if (!geometry) continue
    group.remove(...parts)
    group.add(new Mesh(geometry, material))
  }
}

export function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function contactShadow() {
  return new MeshBasicMaterial({
    map: paint(128, 128, (c, s) => {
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
}
