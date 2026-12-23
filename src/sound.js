import { clipPath } from './interactions.js'

let ctx,
  playingClip,
  playback = 0
const buffers = new Map()
export function unlock() {
  if (!window.AudioContext) return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume()
}
export function stopClip() {
  playback++
  playingClip?.stop()
  playingClip = null
}
async function loadClip(name) {
  const response = await fetch(clipPath(name))
  if (!response.ok) throw Error('互动音频加载失败')
  return ctx.decodeAudioData(await response.arrayBuffer())
}
export async function playClip(name) {
  if (ctx?.state !== 'running') return
  stopClip()
  const current = playback
  if (!buffers.has(name)) buffers.set(name, loadClip(name))
  try {
    const buffer = await buffers.get(name)
    if (current !== playback || ctx.state !== 'running') return
    playingClip = ctx.createBufferSource()
    playingClip.buffer = buffer
    playingClip.connect(ctx.destination)
    playingClip.start()
  } catch (error) {
    buffers.delete(name)
    throw error
  }
}
export function sound(kind) {
  if (!ctx || ctx.state !== 'running') return
  const notes = {
    deal: [466, 554, 698],
    look: [784, 988],
    call: [1320, 1760],
    raise: [1397, 1661, 2093],
    fold: [277, 207],
    duel: [740, 554, 932],
    win: [523, 659, 784, 1046, 1319],
    end: [440, 392, 330],
  }
  const long = ['win', 'end', 'duel'].includes(kind)
  ;(notes[kind] || [880]).forEach((hz, i) => {
    const at = ctx.currentTime + i * (long ? 0.115 : 0.043),
      duration = long ? 0.47 : 0.115
    const osc = ctx.createOscillator(),
      volume = ctx.createGain()
    osc.frequency.value = hz
    osc.type = long ? 'triangle' : 'sine'
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.046, at + 0.006)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.connect(volume)
    volume.connect(ctx.destination)
    osc.start(at)
    osc.stop(at + duration + 0.012)
  })
}
