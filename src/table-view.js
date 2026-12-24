import { viewedHand } from './game.js'

// Balances and presence can advance the version without adding a log entry.
// Conversely, private peeks can keep the same version. Only animate new entries.
export function tableChanges(previous, state, live) {
  const before = previous?.game,
    next = state.game
  const changed = previous?.handId !== state.handId
  const fresh =
    !before || !next || changed || before.seat !== next.seat || next.log.length < before.log.length
  if (!live || !previous || !next) return { fresh, events: [] }
  if (!fresh) return { fresh, events: next.log.slice(before.log.length) }
  const deal = changed && next.log.length === 1 && next.log[0].kind === 'deal'
  return { fresh, events: deal ? next.log : [] }
}

// All arrays stay indexed by game seat. A spectator keeps the server's order.
export function seatOrder(count, me) {
  return Array.from({ length: count }, (_, i) => (i + count - Math.max(0, me)) % count)
}

// Share exactly the same disclosure boundary with the canvas and the static table.
export function visibleHands(game, me, online, opponents) {
  if (game.waiting) return []
  return game.players.map((p, i) => {
    if (online || game.winners.length || opponents.has(i)) return p.hand
    return i === me ? viewedHand(p) : null
  })
}

export const depth = 0.82
export const floorY = -170
export const seatHeight = 98
export const seatScale = 68
export function tableSeats(count, me) {
  return seatOrder(count, me).map((slot, i) => {
    const a = (2 * Math.PI * slot) / count
    // Give the two seats seen in profile enough vertical separation for horns and ears.
    const crowded = Math.max(0, count - 8) / 4
    const fanAngle = a + Math.max(0, count - 6) * 0.029 * Math.sin(a)
    const flank = Math.min(slot, count - slot) === 2
    const angle = fanAngle - (flank ? Math.sign(Math.sin(a)) * 0.11 * crowded : 0)
    const x = -Math.sin(angle),
      z = Math.cos(angle)
    const self = i === me
    const near = slot === 0
    const seatX = near ? -152 : x * 760
    const seatZ = near ? 617 : z * 642
    return {
      x: seatX,
      z: seatZ,
      yaw: near ? 2.24 : Math.atan2(-seatX, -seatZ),
      cardX: near ? 48 : -Math.sin(fanAngle) * 484,
      cardZ: near ? 425 : Math.cos(fanAngle) * (z < 0 ? 317 : 359),
      tilt: near ? 0 : 0.48 * x * z,
      self,
      near,
    }
  })
}

// Normalized 1600 × 940 sprite map, shared with the board bake.
export function staticSeats(count, me) {
  const arc = [
    [0, 696, 0, 573],
    [443, 677, 322, 567],
    [594, 553, 447, 536],
    [691, 373, 491, 437],
    [559, 211, 361, 379],
    [318, 127, 187, 342],
    [0, 100, 0, 315],
  ]
  return seatOrder(count, me).map((i) => {
    const angle = (2 * Math.PI * i) / count,
      side = i < count / 2 ? -1 : 1
    if (i === 0) return { x: 619, y: 697, cardX: 868, cardY: 719, angle }
    const k = (Math.min(i, count - i) * 12) / count,
      j = Math.floor(k)
    const [dx, y, hand, cardY] = arc[j].map((v, a) => v + (arc[Math.ceil(k)][a] - v) * (k - j))
    return { x: 800 + side * dx, y, cardX: 800 + side * hand, cardY, angle }
  })
}
