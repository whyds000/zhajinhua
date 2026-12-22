let ctx
export function unlock() {
  if (!window.AudioContext) return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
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
