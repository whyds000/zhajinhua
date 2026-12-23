export const TYPES = ['单张', '对子', '顺子', '金花', '顺金', '豹子']
const STRAIGHT_FLUSH = 4,
  THREE_OF_A_KIND = 5
export const RANKS = '23456789TJQKA'
export const SUITS = ['♠', '♥', '♣', '♦']
export const INITIAL = 10000,
  ANTE = 10
export const DEFAULT_STAKE_LIMIT = 40,
  STAKE_STEP = ANTE * 2,
  MAX_STAKE_LIMIT = 1e9
export const validStakeLimit = (n) =>
  Number.isSafeInteger(n) && n >= STAKE_STEP && n <= MAX_STAKE_LIMIT && n % STAKE_STEP === 0
export const NATURAL_SINGLE_RATE = (16440 / 22100) * 100
export const validSingleRate = (rate) => Number.isInteger(rate) && rate >= 0 && rate <= 100
export const rank = (card) => (card % 13) + 2
export const suit = (card) => Math.floor(card / 13)
export const face = (card) => RANKS[rank(card) - 2].replace('T', '10')

// Order ties by the relevant ranks only. A-2-3 is the smallest straight.
export function score(cards) {
  const [a, b, c] = cards.map(rank).sort((x, y) => y - x)
  const flush = cards.every((card) => suit(card) === suit(cards[0]))
  const top = a === 14 && b === 3 && c === 2 ? 3 : a === b + 1 && b === c + 1 ? a : 0
  if (a === c) return [THREE_OF_A_KIND, a]
  if (top) return [flush ? STRAIGHT_FLUSH : 2, top]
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
function shuffle(cards, rng, count = cards.length - 1) {
  for (let i = cards.length - 1; i >= cards.length - count; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}
function drawMatching(deck, single, rng) {
  const matches = (hand) => (score(hand)[0] === 0) === single
  // Draw uniformly from the remaining cards. Only remove an accepted hand.
  for (let attempt = 0; attempt < 64; attempt++) {
    shuffle(deck, rng, 3)
    if (matches(deck.slice(-3))) return deck.splice(-3)
  }
  // Even a constant RNG must finish. At least 19 cards remain before the last draw.
  for (let i = 0; i < deck.length - 2; i++)
    for (let j = i + 1; j < deck.length - 1; j++)
      for (let k = j + 1; k < deck.length; k++) {
        const hand = [deck[i], deck[j], deck[k]]
        if (!matches(hand)) continue
        for (const card of hand) deck.splice(deck.indexOf(card), 1)
        return hand
      }
  throw new Error('剩余牌无法组成指定牌型')
}
function deal(count, rng, singleRate) {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  if (singleRate === null) {
    shuffle(deck, rng)
    return Array.from({ length: count }, () => deck.splice(-3))
  }
  if (!validSingleRate(singleRate)) throw new RangeError('单牌概率应为 0 到 100 的整数')
  const hands = Array.from({ length: count }, () => drawMatching(deck, rng() * 100 < singleRate, rng))
  // Randomize who receives the earlier draws from the fuller deck.
  return shuffle(hands, rng)
}
export function start(count = 12, hero = 4, last = null, rng = Math.random, singleRate = null) {
  if (!Number.isInteger(count) || count < 2 || count > 12 || !Number.isInteger(hero) || hero < 0 || hero > 11)
    throw new RangeError('人数或生肖不正确')
  const ids = [4, 3, 6, 8, 1, 9, 2, 11, 0, 5, 10, 7]
  if (hero !== 4) ids[ids.indexOf(hero)] = 4
  ids[0] = hero
  const roster = ids.slice(0, count).map((id, i) => {
    const bank = last?.players[i]?.bank ?? INITIAL
    return { id, bank: bank < ANTE ? INITIAL : bank }
  })
  const dealer = last ? (last.dealer + 1) % count : count - 1
  return startHand(roster, dealer, (last?.number ?? 0) + 1, rng, singleRate)
}

// Only the single-player wrapper above can replenish a seat or rotate the dealer.
export function startHand(
  roster,
  dealer,
  number,
  rng = Math.random,
  singleRate = null,
  stakeLimit = DEFAULT_STAKE_LIMIT,
) {
  const count = roster.length
  if (
    count < 2 ||
    count > 12 ||
    !Number.isInteger(dealer) ||
    !roster[dealer] ||
    roster.some((p) => !Number.isSafeInteger(p.bank) || p.bank < ANTE)
  )
    throw new RangeError('参赛名单无效')
  if (!validStakeLimit(stakeLimit)) throw new RangeError('明注上限无效')
  const hands = deal(count, rng, singleRate)
  const players = roster.map((player, i) => ({
    ...player,
    bank: player.bank - ANTE,
    bet: ANTE,
    hand: hands[i],
    seen: false,
    seenMask: 0,
    hasBetBlind: false,
    out: '',
  }))
  return {
    players,
    number,
    round: 1,
    stake: ANTE,
    stakeLimit,
    pot: count * ANTE,
    dealer,
    turn: (dealer + 1) % count,
    pending: count,
    winners: [],
    log: [{ kind: 'deal', round: 1, amount: count * ANTE }],
  }
}
export const live = (g) => g.players.flatMap((p, i) => (p.out ? [] : [i]))
const ALL_CARDS = 0b111
export const fullyShown = (hand) => hand?.length === 3 && hand.every(Number.isInteger)
// Older saved hands only have the all-or-nothing seen flag.
const maskOf = (p) => p.seenMask ?? (p.seen ? ALL_CARDS : 0)
export function viewedHand(p) {
  const mask = maskOf(p)
  if (!mask) return null
  return p.hand.map((card, i) => (mask & (1 << i) ? card : null))
}
export function look(g, seat, index) {
  const p = g.players[seat]
  if (!Number.isInteger(seat) || !p || p.out || g.waiting || g.winners.length) return false
  if (index !== undefined && (!Number.isInteger(index) || index < 0 || index > 2)) return false
  const before = maskOf(p)
  const after = index === undefined ? ALL_CARDS : before | (1 << index)
  if (before === after) return false
  p.seenMask = after
  p.seen = after !== 0
  // Only the change from blind to seen is public.
  if (!before) g.log.push({ kind: 'look', seat, round: g.round })
  return true
}
// The table tracks the seen price. Both prices start at 10 until someone bets blind or raises.
export const blindPrice = (g) => Math.max(ANTE, g.stake / 2)
export const price = (g, i = g.turn) => (g.players[i].seen ? g.stake : blindPrice(g))
export const betLimit = (g, seen) => (seen ? g.stakeLimit : g.stakeLimit / 2)
export function legal(g) {
  if (g.winners.length) return { raises: [] }
  const p = g.players[g.turn],
    cost = price(g),
    canCall = p.bank >= cost,
    limit = betLimit(g, p.seen)
  // The final step is the table limit, never a player's remaining balance.
  const raises = []
  for (let amount = ANTE * 2; amount < limit && amount <= p.bank; amount *= 2)
    if (amount > cost) raises.push(amount)
  if (limit > cost && limit <= p.bank) raises.push(limit)
  return {
    look: maskOf(p) !== ALL_CARDS || (p.hand != null && !fullyShown(p.hand)),
    fold: true,
    call: canCall,
    duel: g.round >= 2 && canCall,
    raises,
  }
}
function settle(g, winner) {
  const player = g.players[winner]
  g.winners = [winner]
  g.turn = -1
  const end = { kind: 'end', winners: g.winners, amount: g.pot, round: g.round }
  const [tier] = score(player.hand)
  if (player.hasBetBlind && (tier === STRAIGHT_FLUSH || tier === THREE_OF_A_KIND)) {
    // All original opponents pay the winner directly, including those who folded early.
    const perLoser = (g.players.length - 1) * ANTE
    const payments = g.players.map((p, i) => {
      if (i === winner) return 0
      const paid = Math.min(p.bank, perLoser)
      p.bank -= paid
      return paid
    })
    const total = payments.reduce((sum, paid) => sum + paid, 0)
    end.bonus = { type: TYPES[tier], perLoser, payments, total }
    end.amount += total
  }
  player.bank += end.amount
  g.log.push(end)
}
function removePendingSeat(g, seat) {
  const order = Array.from({ length: g.players.length }, (_, k) => (k + g.turn) % g.players.length).filter(
    (k) => !g.players[k].out,
  )
  if (order.indexOf(seat) < g.pending) g.pending--
}
// A player can leave between other players' actions. Preserve the active player's clock.
export function leaveHand(g, seat) {
  if (g.winners.length || !g.players[seat] || g.players[seat].out) return false
  if (seat === g.turn) return act(g, 'fold')
  removePendingSeat(g, seat)
  g.players[seat].out = '弃牌'
  g.log.push({ kind: 'fold', seat, round: g.round })
  const remaining = live(g)
  if (remaining.length === 1) settle(g, remaining[0])
  return true
}
// The pending count tracks the seats still due to act in this circuit of the table.
export function act(g, kind, value) {
  if (kind === 'look') return look(g, g.turn, value)
  const i = g.turn,
    p = g.players[i],
    actions = legal(g)
  if (!p || g.winners.length || p.out) return false
  const event = { kind, seat: i, round: g.round }
  if (kind === 'fold') p.out = '弃牌'
  else if ((kind === 'call' && actions.call) || (kind === 'raise' && actions.raises.includes(value))) {
    event.amount = kind === 'call' ? price(g) : value
    if (!p.seen) p.hasBetBlind = true
    // Only an actual blind bet sets a doubled minimum. Antes and looking never do.
    g.stake = Math.max(g.stake, p.seen ? event.amount : event.amount * 2)
  } else if (
    kind === 'duel' &&
    actions.duel &&
    Number.isInteger(value) &&
    value !== i &&
    g.players[value] &&
    !g.players[value].out
  ) {
    event.amount = price(g)
    event.other = value
    event.loser = compare(p.hand, g.players[value].hand) > 0 ? value : i
    // A duel can eliminate a seat that has not acted yet this round.
    if (event.loser !== i) removePendingSeat(g, event.loser)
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
  if (remaining.length === 1) settle(g, remaining[0])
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
  // Long games should still leave strong hands a chance to play.
  const pressure = Math.min(0.5, g.round * 0.049) + (blindPrice(g) - ANTE) / 315
  if (!available.call || (p.seen && rng() < Math.max(0.012, 0.4 + pressure - strength))) return ['fold']
  if (available.duel && rng() < Math.min(0.89, 0.085 * g.round + strength * 0.19)) {
    const targets = live(g).filter((k) => k !== i)
    return ['duel', targets[Math.floor(rng() * targets.length)]]
  }
  if (available.raises.length && rng() < strength * (g.round === 1 ? 0.15 : 0.26))
    return ['raise', available.raises[Math.floor(rng() * available.raises.length)]]
  return ['call']
}
