// Runs as a Vite module in Chrome so the materials, GLB and colour space match the game.
import * as T from 'three'
import { createRoom } from '../src/room.js'
import { makeTable } from '../src/furniture.js'
import { contactShadow } from '../src/geometry.js'
import { frameTable, lights, posePortrait } from '../src/scene.js'
import { animal } from '../src/zodiac.js'
import { CHENLONG, names } from '../src/identity.js'
import { depth } from '../src/table-view.js'
import { createChenlong, loadChenlong } from '../src/chenlong.js'
import chenlongUrl from '../assets/chenlong/Chenlong.glb?url'

export async function renderArt() {
  const loader = new T.TextureLoader()
  const [sky, felt, dragon] = await Promise.all([
    loader.loadAsync('/night.webp'),
    loader.loadAsync('/table.webp'),
    loadChenlong(chenlongUrl),
  ])
  for (const map of [sky, felt]) {
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
  }
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  const scene = new T.Scene()
  lights(scene)
  const shadow = contactShadow()
  const encode = (canvas) => canvas.toDataURL('image/webp', 0.94)
  const draw = (node, camera, w, h) => {
    scene.add(node)
    renderer.setSize(w, h)
    renderer.render(scene, camera)
    scene.remove(node)
    return renderer.domElement
  }
  const view = new T.PerspectiveCamera(22, 1, 1000, 7000)
  frameTable(view, 1920, 1128, 1920 / 1750, 0, 84)
  const { room, animate } = createRoom(sky, shadow)
  animate(0)
  const images = { room: encode(draw(room, view, 1920, 1128)) }

  // Match the ellipse and centre of the legacy 1600 × 940 DOM seat map.
  const top = new T.OrthographicCamera(-800, 800, 458, -482, 10, 5000)
  const pitch = Math.asin(302 / (670 * depth))
  top.position.set(0, 2000 * Math.sin(pitch), 2000 * Math.cos(pitch))
  top.lookAt(0, 0, 0)
  images.board = encode(draw(makeTable(felt, shadow), top, 2000, 1175))

  const portrait = new T.OrthographicCamera(-1.61, 1.61, 1.61, -1.61, 0.1, 25)
  portrait.position.z = 7
  const atlas = document.createElement('canvas')
  const cell = 256
  atlas.width = cell * names.length
  atlas.height = cell
  const c = atlas.getContext('2d')
  c.imageSmoothingQuality = 'high'
  for (const id of names.keys()) {
    const root = new T.Group()
    root.add(id === CHENLONG ? createChenlong(dragon, false).model : animal(id).root)
    posePortrait(root, id)
    // The GLB includes boots. Crop its portrait to the same bust as the other icons.
    c.save()
    if (id === CHENLONG) {
      root.scale.multiplyScalar(1.37)
      root.position.y -= 0.57
      c.beginPath()
      c.ellipse((id + 0.5) * cell, 0.38 * cell, 0.53 * cell, 0.58 * cell, 0, 0, 2 * Math.PI)
      c.clip()
    }
    c.drawImage(draw(root, portrait, cell * 2, cell * 2), id * cell, 0, cell, cell)
    c.restore()
  }
  images.animals = encode(atlas)
  const icon = document.createElement('canvas')
  icon.width = icon.height = cell
  icon.getContext('2d').drawImage(atlas, -CHENLONG * cell, 0)
  images.chenlong = encode(icon)
  renderer.dispose()
  return images
}
