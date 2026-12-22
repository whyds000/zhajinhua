export const TYPES = ['单张', '对子', '顺子', '金花', '顺金', '豹子']
export const RANKS = '23456789TJQKA'
export const SUITS = ['♠', '♥', '♣', '♦']
export const INITIAL = 10000,
  ANTE = 10,
  MAX_ROUNDS = 10
export const STAKES = [10, 20, 30, 50, 100]
export const rank = (card) => (card % 13) + 2
export const suit = (card) => Math.floor(card / 13)
export const face = (card) => RANKS[rank(card) - 2].replace('T', '10')

// Order ties by the relevant ranks only. A-2-3 is the smallest straight.
export function score(cards) {
  const [a, b, c] = cards.map(rank).sort((x, y) => y - x)
  const flush = cards.every((card) => suit(card) === suit(cards[0]))
  const top = a === 14 && b === 3 && c === 2 ? 3 : a === b + 1 && b === c + 1 ? a : 0
  if (a === c) return [5, a]
  if (top) return [flush ? 4 : 2, top]
  if (flush) return [3, a, b, c]
  if (a === b || b === c) return [1, b, a === b ? c : a]
  return [0, a, b, c]
}
export function compare(a, b) {
  const left = score(a),
    right = score(b)
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return left[i] - right[i]
  return 0
}
function deal(rng) {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
export function start(count = 12, hero = 4, last = null, rng = Math.random) {
  if (
    !Number.isInteger(count) ||
    count < 2 ||
    count > 12 ||
    !Number.isInteger(hero) ||
    hero < 0 ||
    hero > 11
  )
    throw new RangeError('人数或生肖不正确')
  const ids = [4, 3, 6, 8, 1, 9, 2, 11, 0, 5, 10, 7]
  if (hero !== 4) ids[ids.indexOf(hero)] = 4
  ids[0] = hero
  const deck = deal(rng),
    dealer = last ? (last.dealer + 1) % count : count - 1
  const players = ids.slice(0, count).map((id, i) => {
    const bank = last?.players[i]?.bank ?? INITIAL
    return {
      id,
      bank: (bank < ANTE ? INITIAL : bank) - ANTE,
      bet: ANTE,
      hand: deck.splice(-3),
      seen: false,
      out: '',
    }
  })
  return {
    players,
    number: (last?.number ?? 0) + 1,
    round: 1,
    stake: ANTE,
    pot: count * ANTE,
    dealer,
    turn: (dealer + 1) % count,
    pending: count,
    winners: [],
    log: [{ kind: 'deal', round: 1, amount: count * ANTE }],
  }
}
export const live = (g) => g.players.flatMap((p, i) => (p.out ? [] : [i]))
export const price = (g, i = g.turn) => g.stake * (g.players[i].seen ? 2 : 1)
export function legal(g) {
  if (g.winners.length) return { raises: [] }
  const p = g.players[g.turn],
    cost = price(g)
  return {
    look: !p.seen,
    fold: true,
    call: p.bank >= cost,
    duel: g.round >= 2 && p.bank >= cost * 2,
    raises: STAKES.filter((n) => n > g.stake && n * (p.seen ? 2 : 1) <= p.bank),
  }
}
function settle(g, active) {
  const best = active.reduce((i, j) => (compare(g.players[i].hand, g.players[j].hand) > 0 ? i : j))
  const winners = active.filter((i) => compare(g.players[i].hand, g.players[best].hand) === 0)
  winners.forEach(
    (i, n) =>
      (g.players[i].bank += Math.floor(g.pot / winners.length) + (n < g.pot % winners.length ? 1 : 0)),
  )
  g.winners = winners
  g.turn = -1
  g.log.push({ kind: 'end', winners, amount: g.pot, round: g.round })
}
// The pending count tracks the seats still due to act in this circuit of the table.
export function act(g, kind, value) {
  const i = g.turn,
    p = g.players[i],
    actions = legal(g)
  if (!p || g.winners.length || p.out) return false
  const event = { kind, seat: i, round: g.round }
  if (kind === 'look' && actions.look) {
    p.seen = true
    g.log.push(event)
    return true
  }
  if (kind === 'fold') p.out = '弃牌'
  else if (kind === 'call' && actions.call) event.amount = price(g)
  else if (kind === 'raise' && actions.raises.includes(value)) {
    g.stake = value
    event.amount = price(g)
  } else if (
    kind === 'duel' &&
    actions.duel &&
    Number.isInteger(value) &&
    value !== i &&
    g.players[value] &&
    !g.players[value].out
  ) {
    event.amount = price(g) * 2
    event.other = value
    event.loser = compare(p.hand, g.players[value].hand) > 0 ? value : i
    // A duel can eliminate a seat that has not acted yet this round.
    const order = Array.from({ length: g.players.length }, (_, k) => (k + i) % g.players.length).filter(
      (k) => !g.players[k].out,
    )
    if (event.loser !== i && order.indexOf(event.loser) < g.pending) g.pending--
    g.players[event.loser].out = '比牌负'
  } else return false
  if (event.amount) {
    p.bank -= event.amount
    p.bet += event.amount
    g.pot += event.amount
  }
  g.log.push(event)
  g.pending--
  const remaining = live(g)
  if (remaining.length === 1 || (!g.pending && g.round >= MAX_ROUNDS)) settle(g, remaining)
  else {
    if (!g.pending) {
      g.pending = remaining.length
      g.round++
    }
    do {
      g.turn = (g.turn + 1) % g.players.length
    } while (g.players[g.turn].out)
  }
  return true
}
export function bot(g, rng = Math.random) {
  const i = g.turn,
    p = g.players[i],
    available = legal(g)
  if (available.look && (g.round >= 3 || rng() < (g.round === 1 ? 0.47 : 0.78))) return ['look']
  const [tier, high] = p.seen ? score(p.hand) : [-1, 0]
  const strength = !p.seen ? 0.42 : tier >= 2 ? 0.97 : tier === 1 ? 0.56 + high * 0.025 : (high - 7) * 0.062
  const pressure = g.round * 0.049 + (g.stake - 10) / 315
  if (!available.call || (p.seen && rng() < Math.max(0.012, 0.4 + pressure - strength))) return ['fold']
  if (available.duel && rng() < Math.min(0.89, 0.085 * g.round + strength * 0.19)) {
    const targets = live(g).filter((k) => k !== i)
    return ['duel', targets[Math.floor(rng() * targets.length)]]
  }
  if (available.raises.length && rng() < strength * (g.round === 1 ? 0.15 : 0.26))
    return ['raise', available.raises[0]]
  return ['call']
}
