import { randomInt } from 'node:crypto'
import {
  act,
  bot,
  leaveHand,
  look,
  viewedHand,
  startHand,
  validSingleRate,
  validStakeLimit,
  DEFAULT_STAKE_LIMIT,
  ANTE,
  INITIAL,
} from '../src/game.js'
import { names, label, rateLabel, SYSTEM } from '../src/identity.js'

const TURN = 30000,
  GRACE = 60000,
  REPLY = 30000,
  AUTO_DEAL = 5000
const random = () => randomInt(2 ** 32) / 2 ** 32
export class RuleError extends Error {}
function check(ok, message = '当前不能执行此操作') {
  if (!ok) throw new RuleError(message)
}
export function newTable() {
  return {
    phase: 'lobby',
    version: 0,
    handId: 0,
    host: null,
    winner: null,
    dealer: null,
    initial: INITIAL,
    stakeLimit: DEFAULT_STAKE_LIMIT,
    bots: 0,
    capacity: 12,
    rate: null,
    started: null,
    deadline: null,
    winnerDeadline: null,
    people: {},
    order: [],
    offline: {},
    game: null,
    retired: [],
    extended: false,
    requests: [],
    unlocked: [],
    debts: [],
    ledger: [],
    rounds: [],
    notices: [],
  }
}
const person = (playerId, name, id, bank, bot = false) => ({
  playerId,
  name,
  id,
  bank,
  bot,
  wins: 0,
  played: 0,
})
const playing = (s) => s.phase === 'playing'
const online = (s, id) => s.order.includes(id) && !s.offline[id]
const active = (s) => s.order.filter((id) => online(s, id))
const byId = (s, id) => s.game?.players.find((p) => p.playerId === id)
const current = (s) => (playing(s) ? s.game.players[s.game.turn] : null)
const funded = (s, id) => s.people[id].bank >= ANTE
function notice(s, text) {
  s.notices.push({ id: s.version + 1, text })
  if (s.notices.length > 40) s.notices.shift()
}
function firstFree(used) {
  return names.findIndex((_, i) => !used.has(i))
}
// The order of human seats is independent of their avatars. Full-table arrivals queue.
export function seated(s) {
  if (playing(s)) return active(s).filter((id) => byId(s, id) && !s.retired.includes(id))
  const ids = active(s)
  return (s.phase === 'between' ? ids.filter((id) => funded(s, id)) : ids).slice(0, 12)
}
export function lineup(s) {
  const players = active(s)
    .filter((id) => funded(s, id))
    .slice(0, 12)
    .map((id) => s.people[id])
  if (!players.length) return []
  const used = new Set(players.map((p) => p.id))
  for (let i = 1; i <= s.bots && players.length < s.capacity; i++) {
    const key = 'bot' + i
    const p = s.people[key] ?? person(key, '人机' + i, -1, s.initial, true)
    if (p.bank < ANTE) continue
    const id = p.id < 0 || used.has(p.id) ? firstFree(used) : p.id
    players.push({ ...p, id })
    used.add(id)
  }
  return players
}
function reconcile(s, now) {
  if (!s.host || !s.order.includes(s.host)) s.host = active(s)[0] ?? null
  if (!playing(s)) {
    const used = new Set()
    for (const id of seated(s)) {
      const p = s.people[id]
      if (used.has(p.id)) p.id = firstFree(used)
      used.add(p.id)
    }
  }
  if (s.phase !== 'between') return
  const roster = lineup(s)
  const leader = s.winner ?? s.host
  const canDeal = roster.length >= 2 && (s.winner || roster.some((p) => p.playerId === leader))
  const dealer = roster.find((p) => p.playerId === leader && !p.bot)?.playerId ?? null
  // Repeated settings changes, loans and joins must not restart a running countdown.
  if (!canDeal || !s.winner) s.deadline = s.winnerDeadline = null
  else if (dealer) {
    s.winnerDeadline ??= now + TURN
    s.deadline = s.winnerDeadline
  } else if (s.deadline === null || s.dealer !== dealer) {
    s.deadline = Math.min(s.winnerDeadline ?? Infinity, now + AUTO_DEAL)
  }
  s.dealer = dealer
}
function profile(s, id, data) {
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  check(/^[\p{L}\p{N}_.· -]{1,10}$/u.test(name), '用户名请填写 1～10 个汉字、字母或数字')
  check(Number.isInteger(data.animal) && !!names[data.animal], '请选择生肖')
  const occupied = s.order.filter((k) => k !== id && (!playing(s) || !s.retired.includes(k)))
  check(
    occupied.length >= 12 || !occupied.some((k) => s.people[k].id === data.animal),
    '该生肖已被其他真人选择',
  )
  const p = (s.people[id] ??= person(id, name, data.animal, s.initial))
  p.name = name
  p.id = data.animal
}
export function join(s, id, data, now) {
  if (!s.order.includes(id)) {
    if (data.resume && s.people[id]) {
      const used = new Set(s.order.map((k) => s.people[k].id))
      if (used.size < 12 && used.has(s.people[id].id)) s.people[id].id = firstFree(used)
    } else profile(s, id, data)
    s.order.push(id)
  } else if (!data.resume && !playing(s)) profile(s, id, data)
  delete s.offline[id]
  reconcile(s, now)
}
function depart(s, id, now) {
  s.order = s.order.filter((k) => k !== id)
  delete s.offline[id]
  s.requests = s.requests.filter((r) => r.from !== id && r.to !== id)
  if (!playing(s) || !byId(s, id) || s.retired.includes(id)) return
  s.retired.push(id)
  const seat = s.game.players.findIndex((p) => p.playerId === id)
  const wasTurn = s.game.turn === seat
  if (!leaveHand(s.game, seat)) return
  s.game.log.at(s.game.winners.length ? -2 : -1).timeout = true
  if (s.game.winners.length) finishHand(s, now)
  else if (wasTurn) setTurn(s, now)
}
export function disconnect(s, id, now) {
  if (online(s, id)) s.offline[id] = now + GRACE
  reconcile(s, now)
}
export function recover(s, now) {
  // Tables saved before configurable limits used 40 for every hand.
  s.stakeLimit ??= DEFAULT_STAKE_LIMIT
  if (s.game) s.game.stakeLimit ??= DEFAULT_STAKE_LIMIT
  for (const id of s.order) s.offline[id] ??= now + GRACE
  reconcile(s, now)
}
function setTurn(s, now) {
  s.extended = false
  const p = current(s)
  s.deadline = now + (p.bot ? 800 : TURN)
}
function syncBalances(s) {
  for (const p of s.game.players) s.people[p.playerId].bank = p.bank
}
function deal(s, now, rng) {
  const roster = lineup(s)
  check(s.phase === 'between' && roster.length >= 2, '至少需要两名余额足够的玩家，其中至少一名真人')
  let dealer = roster.findIndex((p) => p.playerId === (s.winner ?? s.host))
  // If the winner left, preserve the next surviving player's right to act first.
  if (dealer < 0) {
    check(s.winner, '房主须在座才能首局发牌')
    const old = s.game?.players ?? []
    const index = old.findIndex((p) => p.playerId === s.winner)
    const next = [...old.slice(index + 1), ...old.slice(0, index)].find((p) =>
      roster.some((q) => q.playerId === p.playerId),
    )
    dealer =
      ((next ? roster.findIndex((p) => p.playerId === next.playerId) : 0) + roster.length - 1) % roster.length
  }
  const participants = roster.map((p) => {
    s.people[p.playerId] = p
    const { playerId, name, id, bank, bot } = p
    return { playerId, name, id, bank, bot }
  })
  s.game = startHand(participants, dealer, s.rounds.length + 1, rng, s.rate, s.stakeLimit)
  s.phase = 'playing'
  s.handId++
  s.winnerDeadline = null
  s.dealer = null
  s.retired = []
  s.requests = s.requests.filter((r) => byId(s, r.from) && byId(s, r.to))
  syncBalances(s)
  setTurn(s, now)
}
function move(s, kind, value, now, timeout = false) {
  const id = current(s).playerId
  check(act(s.game, kind, value), '操作无效，请检查轮次、余额或比牌对象')
  const g = s.game
  if (timeout) g.log.at(g.winners.length ? -2 : -1).timeout = true
  if (kind === 'look') {
    if (current(s).bot) s.deadline = now + 400
    return
  }
  s.requests = s.requests.filter((r) => r.from !== id)
  if (g.winners.length) return finishHand(s, now)
  syncBalances(s)
  setTurn(s, now)
}
function finishHand(s, now) {
  const g = s.game
  syncBalances(s)
  const winner = g.players[g.winners[0]]
  s.winner = winner.playerId
  s.people[s.winner].wins++
  for (const p of g.players) s.people[p.playerId].played++
  const { amount, bonus } = g.log.at(-1)
  s.rounds.push({
    number: g.number,
    at: now,
    winner: label(winner),
    winnerId: s.winner,
    pot: g.pot,
    amount,
    players: g.players.map((p) => ({
      name: label(p),
      playerId: p.playerId,
      bet: p.bet,
      bank: p.bank,
      hand: p.hand,
    })),
    bonus,
  })
  s.phase = 'between'
  s.extended = false
  s.deadline = null
  reconcile(s, now)
}

export function statistics(s) {
  return Object.values(s.people)
    .map((p) => {
      let lent = 0,
        borrowed = 0,
        system = 0
      for (const d of s.debts) {
        if (d.to === p.playerId) lent += d.amount
        if (d.from !== p.playerId) continue
        if (d.to === SYSTEM) system += d.amount
        else borrowed += d.amount
      }
      return {
        ...p,
        initial: s.initial,
        lent,
        borrowed,
        system,
        online: online(s, p.playerId),
        profit: p.bank + lent - borrowed - system - s.initial,
      }
    })
    .sort((a, b) => b.profit - a.profit)
}
export function report(s, now) {
  return {
    started: s.started,
    at: now,
    rows: statistics(s),
    ledger: s.ledger,
    rounds: s.rounds,
    debts: s.debts,
  }
}
function clearAccounts(s, now, reset = true) {
  if (reset)
    for (const p of Object.values(s.people)) Object.assign(p, { bank: s.initial, played: 0, wins: 0 })
  s.requests = []
  s.debts = []
  s.ledger = []
  s.unlocked = []
  s.rounds = []
  s.started = now
  s.game = null
  s.retired = []
}
function validateAmount(amount) {
  check(Number.isSafeInteger(amount) && amount > 0, '请输入正整数积分')
}
const lenders = (s, id) => seated(s).filter((k) => k !== id && s.people[k].bank > 0)
const mayUseSystem = (s, id) => s.unlocked.includes(id) || !lenders(s, id).length
function unlock(s, id) {
  if (!s.unlocked.includes(id)) s.unlocked.push(id)
}
function extend(s, id) {
  if (current(s)?.playerId === id && !s.extended) {
    s.extended = true
    s.deadline += 60000
  }
}
function transfer(s, from, to, amount, repay, now) {
  validateAmount(amount)
  const borrower = s.people[from],
    lender = to === SYSTEM ? null : s.people[to]
  check(borrower && !borrower.bot && (to === SYSTEM || (lender && !lender.bot && from !== to)))
  let debt = s.debts.find((d) => d.from === from && d.to === to)
  if (repay) check(debt && debt.amount >= amount && borrower.bank >= amount, '还款超过欠款或余额')
  else {
    check(!lender || lender.bank >= amount, '出借人余额不足')
    // Leave enough precision for settlement, including two-way borrowing.
    const principal = s.debts.reduce((sum, d) => sum + d.amount, 0)
    check(principal + amount < Number.MAX_SAFE_INTEGER / 2, '金额过大')
    if (!debt) {
      debt = { from, to, amount: 0 }
      s.debts.push(debt)
    }
  }
  const delta = repay ? -amount : amount
  borrower.bank += delta
  if (lender) lender.bank -= delta
  debt.amount += delta
  if (!debt.amount) s.debts.splice(s.debts.indexOf(debt), 1)
  if (playing(s)) for (const p of s.game.players) p.bank = s.people[p.playerId].bank
  s.ledger.push({
    from,
    to,
    borrower: label(borrower),
    lender: lender ? label(lender) : '系统',
    amount,
    repay,
    at: now,
  })
}
function finance(s, id, data, now) {
  check(playing(s) || s.phase === 'between', '请等待本场开始')
  const { type, to, amount, requestId } = data
  const members = seated(s)
  check(members.includes(id) || (!playing(s) && !funded(s, id)), '旁观期间不能借贷')
  if (type === 'answer') {
    const r = s.requests.find((r) => r.id === requestId && r.to === id)
    check(
      r &&
        online(s, r.from) &&
        (members.includes(r.from) || (!playing(s) && !funded(s, r.from))) &&
        typeof data.accept === 'boolean',
      '申请已失效',
    )
    if (data.accept) transfer(s, r.from, id, r.amount, false, now)
    else unlock(s, r.from)
    s.requests.splice(s.requests.indexOf(r), 1)
    notice(
      s,
      label(s.people[id]) + (data.accept ? ' 同意了 ' : ' 拒绝了 ') + label(s.people[r.from]) + ' 的借款申请',
    )
  } else if (type === 'repay') {
    transfer(s, id, to, amount, true, now)
  } else if (type === 'cancel') {
    s.requests = s.requests.filter((r) => r.from !== id)
  } else {
    validateAmount(amount)
    if (type === 'borrow') {
      check(lenders(s, id).includes(to), '请选择可出借的真人')
      s.requests = s.requests.filter((r) => r.from !== id)
      s.requests.push({ from: id, to, amount, id: s.version + 1, at: now })
    } else {
      check(type === 'system' && mayUseSystem(s, id), '请先向真人申请，等待答复')
      transfer(s, id, SYSTEM, amount, false, now)
      s.requests = s.requests.filter((r) => r.from !== id)
      notice(s, label(s.people[id]) + ' 向系统借入 ' + amount + ' 分，已到账。')
    }
    extend(s, id)
  }
}

function setBots(s, bots) {
  check(Number.isInteger(bots) && bots >= 0 && bots <= 11, '人机数量应为 0～11')
  s.bots = bots
  s.capacity = Math.min(12, Math.max(1, active(s).filter((id) => funded(s, id)).length) + bots)
}
function setStakeLimit(s, limit) {
  check(validStakeLimit(limit), '明注上限须为 20 的正整数倍，最高 10 亿分')
  s.stakeLimit = limit
}
// Mutate a transaction-local draft only. The caller persists the archive and draft atomically.
export function command(s, id, data, now, rng = random) {
  check(online(s, id), '请重新入桌')
  const { type } = data
  let archive
  if (['begin', 'bots', 'stakeLimit', 'reset', 'finish'].includes(type)) check(id === s.host, '仅限房主操作')
  switch (type) {
    case 'begin':
      check(['lobby', 'finished'].includes(s.phase))
      check(
        Number.isSafeInteger(data.initial) && data.initial >= ANTE && data.initial <= 1e9,
        '初始积分应为 10～10 亿的整数',
      )
      setStakeLimit(s, data.stakeLimit === undefined ? DEFAULT_STAKE_LIMIT : data.stakeLimit)
      s.initial = data.initial
      s.people = Object.fromEntries(s.order.map((k) => [k, s.people[k]]))
      clearAccounts(s, now)
      setBots(s, data.bots)
      s.winner = null
      s.rate = null
      s.phase = 'between'
      s.notices = []
      notice(
        s,
        `本场已开启，每人 ${s.initial} 分，明注上限 ${s.stakeLimit} 分，闷注上限 ${s.stakeLimit / 2} 分。等待房主发牌。`,
      )
      break
    case 'stakeLimit': {
      check(s.phase === 'between', '只能在局间调整明注上限')
      const before = s.stakeLimit
      setStakeLimit(s, data.stakeLimit)
      if (s.stakeLimit !== before)
        notice(
          s,
          `房主${label(s.people[id])}将明注上限从 ${before} 分调至 ${s.stakeLimit} 分，闷注上限 ${s.stakeLimit / 2} 分，下一局生效。`,
        )
      break
    }
    case 'bots':
      check(s.phase === 'between', '只能在局间调整人机')
      setBots(s, data.bots)
      break
    case 'profile':
      check(!playing(s) || !byId(s, id), '本局结束后可以换生肖')
      profile(s, id, data)
      break
    case 'rate':
      check(s.phase === 'between' && id === s.dealer, '仅发牌人可在发牌前调整')
      check(data.rate === null || validSingleRate(data.rate), '单牌概率应为 0～100 的整数')
      notice(
        s,
        label(s.people[id]) +
          ' 将单牌概率从' +
          rateLabel(s.rate) +
          '调为' +
          rateLabel(data.rate) +
          '，下次发牌生效。',
      )
      s.rate = data.rate
      break
    case 'deal':
      check(id === s.dealer, '请等待发牌人发牌')
      deal(s, now, rng)
      break
    case 'act':
      if (data.kind === 'look') {
        check(playing(s) && !s.retired.includes(id), '当前不能看牌')
        const seat = s.game.players.findIndex((p) => p.playerId === id)
        check(look(s.game, seat, data.value), '当前不能查看这张牌')
        break
      }
      check(current(s)?.playerId === id && !s.retired.includes(id), '还没轮到你')
      move(s, data.kind, data.value, now)
      break
    case 'reset':
    case 'finish':
      check(s.phase === 'between' && data.confirm === true, '请在局间确认操作')
      archive = structuredClone({ ...report(s, now), reason: type })
      clearAccounts(s, now, type === 'reset')
      if (type === 'finish') {
        s.phase = 'finished'
        s.stakeLimit = DEFAULT_STAKE_LIMIT
        s.deadline = s.winnerDeadline = s.dealer = s.winner = s.started = null
        notice(s, '本场已结束，最终排行与借贷明细已保存。')
      } else notice(s, '已保存历史并重置资金。')
      break
    case 'leave':
      depart(s, id, now)
      break
    case 'borrow':
    case 'system':
    case 'answer':
    case 'cancel':
    case 'repay':
      finance(s, id, data, now)
      break
    default:
      throw new RuleError('未知操作')
  }
  reconcile(s, now)
  return archive
}
export function nextDeadline(s) {
  return Math.min(
    s.deadline ?? Infinity,
    ...Object.values(s.offline),
    ...s.requests.filter((r) => !s.unlocked.includes(r.from)).map((r) => r.at + REPLY),
  )
}
export function tick(s, now, rng = random) {
  for (const [id, expiry] of Object.entries(s.offline)) if (now >= expiry) depart(s, id, now)
  for (const r of s.requests) if (now >= r.at + REPLY) unlock(s, r.from)
  reconcile(s, now)
  const p = current(s)
  if (s.deadline !== null && now >= s.deadline) {
    if (s.phase === 'between') deal(s, now, rng)
    else if (p.bot) {
      const [kind, value] = bot(s.game, rng)
      move(s, kind, value, now)
    } else move(s, 'fold', undefined, now, true)
  }
}

function visibleGame(s, id) {
  const g = s.game
  if (!g) return null
  const seat = s.retired.includes(id) ? -1 : g.players.findIndex((p) => p.playerId === id)
  const revealed = new Set(g.log.filter((e) => e.kind === 'duel' && e.seat === seat).map((e) => e.other))
  const players = g.players.map((player, i) => {
    const { hand, seenMask, ...p } = player
    const visible = g.winners.length || revealed.has(i)
    return {
      ...p,
      hand: visible ? hand : i === seat ? viewedHand(player) : null,
      online: online(s, p.playerId) && !s.retired.includes(p.playerId),
    }
  })
  return { ...g, players, seat }
}
export function view(s, id, now) {
  const seats = seated(s)
  const roster = playing(s) ? [] : lineup(s)
  const people = statistics(s)
  return {
    type: 'state',
    me: id,
    now,
    version: s.version,
    handId: s.handId,
    phase: s.phase,
    initial: s.initial,
    host: s.host,
    stakeLimit: s.stakeLimit,
    dealer: s.dealer,
    bots: s.bots,
    rate: s.rate,
    deadline: s.deadline,
    extended: s.extended,
    seats,
    people,
    roster,
    notices: s.notices,
    game: visibleGame(s, id),
    debts: s.debts,
    lenders: lenders(s, id),
    canSystem: mayUseSystem(s, id),
    requests: s.requests.filter((r) => r.from === id || r.to === id),
  }
}
