import { AnimationClip, AnimationMixer, MathUtils } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const fade = (t) => MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.18)

export async function loadChenlong(url) {
  const loader = new GLTFLoader()
  if (!url.startsWith('data:')) return loader.loadAsync(url)

  // The standalone HTML carries the original GLB bytes, with no file:// requests.
  const binary = atob(url.slice(url.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return loader.parseAsync(bytes.buffer, '')
}

export function createChenlong({ scene, animations }, seated) {
  // Share geometry and vertex colours, but never animate the picker's skeleton at the table.
  const model = clone(scene)
  const mixer = new AnimationMixer(model)
  const play = (name) => {
    const clip = AnimationClip.findByName(animations, name)
    if (!clip) throw Error('缺少辰龙动画 ' + name)
    return mixer.clipAction(clip).play()
  }
  if (!seated) {
    play('Stand')
    mixer.update(0)
    model.scale.setScalar(0.68)
    model.position.y = 0.47
    return { model }
  }

  // +Z faces the table. Keep the paws above the raised rail in seat-local coordinates.
  model.scale.setScalar(0.89)
  model.position.set(0, 0.125, 0.19)
  const sit = play('Sit'),
    peek = play('Peek'),
    push = play('Push')
  const head = model.getObjectByName('Head'),
    peekGrip = model.getObjectByName('GripL'),
    grip = model.getObjectByName('GripR')
  if (!head?.isBone || !grip?.isBone || !peekGrip?.isBone) throw Error('缺少辰龙头部或前爪骨骼')
  const base = head.quaternion.clone()

  // Sample the same clock as the cards and chips. No queued actions survive a new hand.
  function pose(seconds, looking, pushing, near, yaw, pitch) {
    sit.time = seconds % sit.getClip().duration
    peek.time = looking * peek.getClip().duration
    push.time = pushing * push.getClip().duration
    push.weight = fade(pushing)
    peek.weight = (1 - push.weight) * fade(looking)
    sit.weight = 1 - push.weight - peek.weight
    // The mixer skips unchanged tracks. Restore its pose before applying the view offset.
    head.quaternion.copy(base)
    mixer.update(0)
    base.copy(head.quaternion)
    // In the foreground, leave the neighbouring fan clear of the mane.
    model.position.x = near ? -0.24 : 0
    head.rotateY(yaw - (near ? 0.77 : 0)).rotateX(pitch)
  }
  pose(0, 0, 0, false, 0, 0)
  return { model, grip, peekGrip, pose }
}
