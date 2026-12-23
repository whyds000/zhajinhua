import { viewedHand } from './game.js'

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
export function tableSeats(count, me) {
  return seatOrder(count, me).map((slot, i) => {
    const a = (2 * Math.PI * slot) / count
    // Open up the near corners at crowded tables, independently of the viewport.
    const angle = a + Math.max(0, count - 6) * 0.029 * Math.sin(a)
    const x = -Math.sin(angle),
      z = Math.cos(angle)
    const self = i === me
    const near = slot === 0
    const seatX = near ? -156 : x * 748
    const seatZ = near ? 593 : z * 620
    return {
      x: seatX,
      z: seatZ,
      yaw: near ? 2.24 : Math.atan2(-seatX, -seatZ),
      cardX: near ? 60 : x * 476,
      cardZ: near ? 425 : z * (z < 0 ? 305 : 365),
      tilt: near ? 0 : 0.48 * x * z,
      self,
      near,
    }
  })
}

// The pre-rendered sprites still use the original 1600 × 940 artwork.
export function staticSeats(count, me) {
  const arc = [
    [0, 696, 0, 573],
    [443, 677, 315, 573],
    [594, 553, 435, 504],
    [691, 373, 501, 414],
    [559, 211, 410, 333],
    [318, 127, 238, 283],
    [0, 100, 0, 254],
  ]
  return seatOrder(count, me).map((i) => {
    const angle = (2 * Math.PI * i) / count,
      side = i < count / 2 ? -1 : 1
    if (i === 0) return { x: 619, y: 678, cardX: 868, cardY: 705, angle }
    const k = (Math.min(i, count - i) * 12) / count,
      j = Math.floor(k)
    const [dx, y, hand, cardY] = arc[j].map((v, a) => v + (arc[Math.ceil(k)][a] - v) * (k - j))
    return { x: 800 + side * dx, y, cardX: 800 + side * hand, cardY, angle }
  })
}
