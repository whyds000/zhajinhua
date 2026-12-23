import { Mesh } from 'three'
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
