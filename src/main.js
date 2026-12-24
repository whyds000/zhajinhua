import './font.css'
import './style.css'
import { createScene } from './scene.js'
import { staticSeats, tableSeats, visibleHands, tableChanges } from './table-view.js'
import { names } from './zodiac.js'
import {
  start,
  act,
  look,
  fullyShown,
  bot,
  legal,
  live,
  price,
  blindPrice,
  betLimit,
  face,
  suit,
  score,
  SUITS,
  TYPES,
  ANTE,
  NATURAL_SINGLE_RATE,
  validSingleRate,
} from './game.js'
import { icon, portrait } from './icons.js'
import { unlock, sound, stopClip } from './sound.js'
import { clips } from './interactions.js'
import { createOnline, waitingGame, intermission } from './online.js'
import { label } from './identity.js'
import { picker, previewAnimal, fitDialogs } from './panels.js'

const $ = (s) => document.querySelector(s)
const pad = (n) => String(n).padStart(2, '0')
const num = (n) => n.toLocaleString('en-US')
const betAmount = (n) => (n >= 10000 ? `<b class="large-bet">${num(n)}</b>` : `<b>${n}</b>`)
const labels = { look: '看牌', fold: '弃牌', duel: '比牌', raise: '加注', call: '跟注', next: '下一局' }
const prefs = {
  count: 12,
  singleRate: null,
  hero: 4,
  sound: true,
  speed: 1,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('zodiac.settings.1')))
} catch {}
if (!validSingleRate(prefs.singleRate)) prefs.singleRate = null
const save = () => {
  try {
    localStorage.setItem('zodiac.settings.1', JSON.stringify(prefs))
  } catch {}
}
const play = (type) => {
  if (prefs.sound) sound(type)
}
const scene = createScene($('#scene'), $('.table-area'))
const fitDialog = fitDialogs()
const dialog = $('#dialog'),
  pop = $('#popover')
const revealedOpponents = new Set()
let online,
  g,
  layout,
  actionButtons,
  auto = false,
  timer,
  toastTimer,
  draft,
  fast = false
const mySeat = () => (online ? g.seat : 0)
const myTurn = () => g && g.turn >= 0 && g.turn === mySeat()
const name = (i) => (online ? label(g.players[i]) : i === 0 ? '你' : names[g.players[i].id])
const seated = (i) => (online ? label(g.players[i]) : names[g.players[i].id])
const pos = (x, y) => 'left:' + x / 16 + '%;top:' + y / 9.4 + '%'
const coin = '<img src="./chip.svg" class="coin" alt="积分">'
function tool(key, title, glyph = key) {
  return (
    '<button data-cmd="' +
    key +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    icon(glyph) +
    '</button>'
  )
}
function controls() {
  $('#tools').innerHTML =
    (!online && $('meta[name="zjh-online"]') ? tool('online', '联机入桌', 'people') : '') +
    tool('rules', '玩法说明') +
    tool('sound', prefs.sound ? '关闭音效' : '开启音效', prefs.sound ? 'sound' : 'silent') +
    tool('settings', '牌桌设置') +
    (document.fullscreenEnabled
      ? tool(
          'expand',
          document.fullscreenElement ? '退出全屏' : '全屏',
          document.fullscreenElement ? 'shrink' : 'expand',
        )
      : '')
  const game = $('#game')
  const still = fast || !prefs.motion
  if (still && !game.classList.contains('still')) finishEffects()
  game.classList.toggle('still', still)
}
function say(message, delay = 1800) {
  const t = $('#toast')
  clearTimeout(toastTimer)
  t.textContent = message
  t.classList.add('show')
  toastTimer = setTimeout(() => t.classList.remove('show'), delay)
}
const winText = (e) => name(e.winners[0]) + ' 赢得 ' + num(e.amount) + ' 积分'
function describe(e) {
  if (e.kind === 'deal') return g.players.length + ' 人入座，每人底注 ' + ANTE
  if (e.kind === 'end') {
    if (!e.bonus) return winText(e)
    const { type, perLoser, payments, total } = e.bonus
    const count = payments.length - 1
    const detail =
      total === count * perLoser
        ? `${count} 人各付 ${perLoser} 分`
        : payments
            .flatMap((paid, i) => (i === e.winners[0] ? [] : [name(i) + ' 付 ' + paid + ' 分']))
            .join('、')
    return `${winText(e)}，底池 ${num(g.pot)} 分，闷牌${type}另收 ${num(total)} 分（${detail}）`
  }
  if (e.kind === 'duel')
    return name(e.seat) + ' 花 ' + e.amount + ' 分与 ' + name(e.other) + ' 比牌，' + name(e.loser) + ' 出局'
  return (
    name(e.seat) + ' ' + (e.timeout ? '自动弃牌' : labels[e.kind]) + (e.amount ? ' ' + num(e.amount) : '')
  )
}
function syncTable(state, previous, resuming) {
  const next = state.game ?? waitingGame(state)
  const effects = !resuming && !vertical.matches && !document.hidden
  const { fresh, events } = tableChanges(previous, state, effects)
  const oldHand = g?.players[g.seat]?.hand
  const newHand = next.players[next.seat]?.hand
  if (
    !fresh &&
    effects &&
    !next.winners.length &&
    oldHand &&
    newHand?.some((c, j) => c != null && oldHand[j] == null)
  )
    play('look')
  g = next
  const choicesChanged =
    !pop.hidden &&
    (events.some((e) => e.kind === 'fold') ||
      previous?.game?.players[g.seat]?.bank !== g.players[g.seat]?.bank)
  if (fresh || resuming || !myTurn() || (!oldHand && newHand) || choicesChanged) closePop()
  if (fresh || g.winners.length) auto = false
  if (fresh && !g.waiting && !g.winners.length) {
    if (dialog.open) dialog.close()
    $('#toast').classList.remove('show')
  }
  controls()
  if (fresh || resuming) placeSeats(events)
  else render(events)
  for (const e of events) {
    if (e.kind === 'end') {
      play(g.winners.includes(mySeat()) ? 'win' : 'end')
      continue
    }
    play(e.kind)
    if (e.kind === 'duel') say(describe(e))
    if (e.amount && e.seat != null && prefs.motion && !scene) tossCoin(e.seat)
  }
  if (fresh || resuming || g.turn !== previous?.game?.turn) schedule()
}
const vertical = matchMedia('(orientation: portrait)')
const rotate = $('#rotate')
rotate.addEventListener('cancel', (e) => e.preventDefault())
function finishEffects() {
  $('#hands').classList.remove('dealing')
  document.querySelectorAll('.flying').forEach((el) => el.remove())
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !g) return
  closePop()
  finishEffects()
  if (scene) render()
})
function orientation() {
  $('#game').inert = vertical.matches
  if (vertical.matches) {
    clearTimeout(timer)
    $('#toast').classList.remove('show')
    finishEffects()
    closePop()
    rotate.querySelector('p').textContent = online ? '联机牌局计时继续' : '单机牌局已暂停'
    if (!rotate.open) rotate.showModal()
  } else {
    if (rotate.open) rotate.close()
    scene?.fit()
    if (scene && g) {
      layout = tableSeats(g.players.length, mySeat())
      render()
    }
    schedule()
  }
}
vertical.addEventListener('change', orientation)
function deal(reset) {
  clearTimeout(timer)
  clearTimeout(toastTimer)
  $('#toast').classList.remove('show')
  g = start(prefs.count, prefs.hero, reset ? null : g, Math.random, prefs.singleRate)
  revealedOpponents.clear()
  auto = false
  fast = false
  closePop()
  controls()
  play('deal')
  placeSeats(g.log)
  schedule()
}
function placeSeats(events) {
  const me = mySeat()
  finishEffects()
  $('#hands').classList.toggle(
    'dealing',
    !scene && prefs.motion && !vertical.matches && events[0]?.kind === 'deal',
  )
  layout = (scene ? tableSeats : staticSeats)(g.players.length, me)
  $('#hands').innerHTML = g.waiting
    ? ''
    : g.players
        .map((_, i) => {
          const { cardX, cardY, angle } = layout[i]
          const deg = i === me ? 0 : Math.sin(angle * 2) * -11
          const style = scene
            ? ''
            : pos(cardX, cardY) +
              ';--tilt:' +
              deg +
              'deg;--fromX:' +
              (800 - cardX) / 16 +
              'cqw;--fromY:' +
              (454 - cardY) / 16 +
              'cqw'
          const slots = [0, 1, 2]
            .map((j) => {
              const hit = '<button data-card="' + j + '" disabled'
              if (scene) return hit + '></button>'
              return (
                hit +
                ' class="slot" style="--j:' +
                j +
                ';--wait:' +
                (j * 180 + i * 12) +
                'ms"><span class="flip"><span class="back"></span><span class="face"></span></span></button>'
              )
            })
            .join('')
          return (
            '<div role="group" class="hand ' +
            (i === me ? 'mine' : '') +
            '" id="hand' +
            i +
            '" style="' +
            style +
            '">' +
            slots +
            '<span class="type"></span></div>'
          )
        })
        .join('')
  $('#pick').hidden = me < 0
  if (!scene && me >= 0) $('#pick').style.cssText = pos(layout[me].x, layout[me].y)
  render(events)
}
function showCards(hand, cards, canLook) {
  const labels = []
  hand.querySelectorAll('[data-card]').forEach((button, j) => {
    const c = cards?.[j]
    const shown = c != null
    const text = shown ? SUITS[suit(c)] + face(c) : '暗牌'
    labels.push(text)
    button.disabled = !shown && !canLook
    button.setAttribute('aria-label', shown ? text : (canLook ? '查看' : '') + '第' + (j + 1) + '张暗牌')
    if (button.classList.contains('shown') === shown) return
    button.classList.toggle('shown', shown)
    if (scene) return
    const el = button.querySelector('.face')
    el.classList.toggle('red', shown && !!(suit(c) % 2))
    el.innerHTML = shown
      ? '<span>' +
        face(c) +
        '</span><small>' +
        SUITS[suit(c)] +
        '</small><strong>' +
        SUITS[suit(c)] +
        '</strong>'
      : ''
  })
  const all = fullyShown(cards)
  hand.classList.toggle('revealed', all)
  hand.querySelector('.type').textContent = all ? TYPES[score(cards)[0]] : ''
  hand.setAttribute('aria-label', labels.join(' '))
}
function setActions(html) {
  // A look from another seat must not replace a button between pointerdown and click.
  if (html === actionButtons) return
  $('#actions').innerHTML = html
  actionButtons = html
}
function render(events = []) {
  const over = !!g.winners.length,
    mine = myTurn(),
    me = mySeat(),
    hero = g.players[me],
    last = g.log.at(-1)
  const options = g.waiting ? {} : legal(g)
  if (over || !hero || hero.out || (mine && !options.call)) auto = false
  const hands = visibleHands(g, me, !!online, revealedOpponents)
  const round = g.waiting
    ? '联机 · ' + g.players.length + ' 人'
    : '第 ' + pad(g.number) + ' 局 <i></i> 第 ' + g.round + ' 轮'
  let limitLabel = ''
  if (online?.state.phase === 'between') limitLabel = '下局封顶 ' + num(online.state.stakeLimit)
  if (online?.state.phase === 'playing') limitLabel = '明注封顶 ' + num(g.stakeLimit)
  $('#round').innerHTML = round + (limitLabel ? '<span class="limit"><i></i>' + limitLabel + '</span>' : '')
  $('#pot').innerHTML = g.waiting
    ? '<div class="pot-label">生肖牌桌</div><b>' + g.players.length + ' / 12</b>'
    : '<div class="pot-label">底 池</div><b>' +
      num(g.pot) +
      '</b><div class="pot-info">底注 <em>' +
      ANTE +
      '</em><i></i>闷注 <em>' +
      num(blindPrice(g)) +
      '</em><i></i>明注 <em>' +
      num(g.stake) +
      '</em></div>'
  $('#players').innerHTML = g.players
    .map((p, i) => {
      const { x, y, cardX, cardY } = layout[i],
        active = g.turn === i,
        winner = g.winners.includes(i)
      const hand = $('#hand' + i)
      const self = i === me
      if (hand) showCards(hand, hands[i], self && !p.out && !over)
      hand?.classList.toggle('lost', !!p.out && !over)
      hand?.classList.toggle('champion', winner)
      const tag =
        p.out ||
        (winner ? '胜' : active ? (self ? '轮到你了' : '思考中') : !over && !self && p.seen ? '已看牌' : '')
      const status =
        !over && last?.seat === i && last.amount && !p.out ? labels[last.kind] + ' ' + num(last.amount) : tag
      const balance =
        online && over ? online.state.people.find((row) => row.playerId === p.playerId).bank : p.bank
      const bank = num(balance)
      const offset = scene ? '' : 'left:' + (cardX - x) / 16 + 'cqw;top:' + (cardY - y) / 9.4 + 'cqh'
      return (
        '<div class="seat ' +
        (self ? 'self ' : '') +
        (x < (scene ? 0 : 800) ? 'west ' : '') +
        (scene && layout[i].near ? 'near ' : '') +
        (active ? 'active ' : '') +
        (winner ? 'winner ' : '') +
        (p.out ? 'out' : '') +
        '" style="' +
        (scene ? '' : pos(x, y)) +
        '">' +
        (!scene ? portrait(p.id, 'sprite') : '') +
        `<button class="plate" data-seat="${i}" title="${seated(i)} · ${bank} 分">` +
        (i === g.dealer ? '<span class="dealer">庄</span>' : '') +
        (online
          ? `<span class="name"><span>${p.name}</span>（${names[p.id]}）${!p.bot && !p.online && !g.waiting && !over ? '<em>离线</em>' : ''}`
          : '<span class="name">' + seated(i)) +
        (self ? ' <em>我</em>' : '') +
        '</span><span class="bank">' +
        coin +
        (bank.length > 13 ? '约' + num(Math.round(balance / 1e8)) + '亿' : bank) +
        '</span>' +
        (self && tag ? '<span class="tag">' + tag + '</span>' : '') +
        '</button>' +
        (!self && status ? '<div class="tag" style="' + offset + '">' + status + '</div>' : '') +
        '</div>'
      )
    })
    .join('')
  if (scene) {
    const { turn, winners, pot } = g
    const players = g.players.map(({ id, out }) => ({ id, out }))
    scene.show(
      { turn, winners, pot, players, hands },
      layout,
      prefs.motion && !fast && !vertical.matches,
      events,
    )
  }
  $('#announce').textContent = last ? describe(last) + (mine ? '，轮到你了' : '') : ''
  $('#history').disabled = !!g.waiting
  $('#auto').setAttribute('aria-checked', String(auto))
  $('#auto').disabled = !!g.waiting || over || !hero || !!hero.out
  if (online && (g.waiting || over || !hero || hero.out)) {
    setActions(
      g.waiting || over
        ? intermission(online.state)
        : '<div class="summary">' + (hero ? '你已' + hero.out : '旁观中 · 下一局有空位时入座') + '</div>',
    )
    return
  }
  const btn = (key, title, enabled = true, desc = '', glyph = key) =>
    '<button class="action ' +
    key +
    '" data-cmd="' +
    key +
    '" ' +
    (enabled ? '' : 'disabled') +
    ' title="' +
    (desc || title) +
    '">' +
    icon(glyph) +
    title +
    '</button>'
  if (over) {
    const { bonus } = last
    const paid = bonus && hero.out ? ' · 你付 ' + bonus.payments[0] : ''
    const extra = bonus ? `<small>闷牌${bonus.type} +${num(bonus.total)}${paid}</small>` : ''
    setActions('<div class="summary">' + winText(last) + extra + '</div>' + btn('next', '下一局'))
  } else if (hero.out) {
    setActions(
      '<div class="summary">你已' +
        (hero.out === '弃牌' ? '弃牌' : '出局') +
        '</div>' +
        btn('skip', fast ? '结算中' : '快速结束', !fast, '', 'next'),
    )
  } else {
    const all = fullyShown(hands[me]),
      looking = online?.looking,
      call = looking ? g.stake : price(g, me),
      raise = mine && !looking && options.raises.length === 1 ? options.raises[0] : null,
      capped = call >= betLimit(g, hero.seen || looking)
    const buttons =
      btn('fold', '弃牌', mine) +
      btn('look', all ? '已看牌' : '全部看牌', !all, all ? '已看牌' : '免费翻开剩余手牌') +
      btn('call', '跟注 ' + betAmount(call), mine && hero.bank >= call, '跟注 ' + call) +
      btn(
        'raise',
        capped ? '已封顶' : raise ? '加注 ' + betAmount(raise) : '加注',
        mine && !looking && options.raises.length,
        raise ? '加至 ' + raise : '',
      ) +
      btn(
        'duel',
        g.round === 1 ? '比牌' : '比牌 ' + betAmount(call),
        mine && !looking && options.duel,
        g.round === 1 ? '第二轮起可比牌' : '比牌费用 ' + call,
      )
    setActions(buttons)
  }
  if (mine && !options.call) say(online ? '余额不足，请在时限内借款或弃牌' : '剩余积分不足以跟注，请弃牌')
}
function schedule() {
  clearTimeout(timer)
  if (!g || vertical.matches || dialog.open || g.winners.length) return
  if (online) {
    if (auto && myTurn())
      timer = setTimeout(() => {
        if (auto && myTurn() && !online.paused && legal(g).call) take('call')
      }, 760)
    return
  }
  if (g.turn === 0 && !auto) return
  const delay = fast ? 34 : g.turn === 0 ? 760 : (g.log.at(-1).kind === 'look' ? 260 : 620) / prefs.speed
  timer = setTimeout(() => {
    if (g.turn === 0) {
      if (auto && legal(g).call) take('call')
    } else take(...bot(g))
  }, delay)
}
// Peeking is independent of whose turn it is. Leave any bot or auto-call timer running.
function peek(index) {
  const hero = g.players[mySeat()]
  if (vertical.matches || g.waiting || g.winners.length || !hero || hero.out) return
  closePop()
  if (online) {
    online.submit('act', { kind: 'look', value: index })
    if (online.looking) render()
    return
  }
  const first = g.log.length
  if (!look(g, 0, index)) return
  play('look')
  render(g.log.slice(first))
}
function take(kind, value) {
  if (vertical.matches) return
  if (online) {
    closePop()
    if (myTurn()) online.submit('act', { kind, value })
    return
  }
  const from = g.turn,
    first = g.log.length
  if (!act(g, kind, value)) return
  if (from === 0 && kind === 'duel') revealedOpponents.add(value)
  closePop()
  if (!fast) play(kind)
  const msg = g.log[first]
  if (!scene && msg.amount && prefs.motion && !fast) tossCoin(from)
  if (kind === 'duel' && !fast) say(describe(msg))
  if (g.winners.length) play(g.winners.includes(0) ? 'win' : 'end')
  render(g.log.slice(first))
  schedule()
}
function tossCoin(from) {
  const flying = document.createElement('div')
  flying.className = 'flying'
  const { cardX, cardY } = layout[from]
  flying.style.cssText = pos(cardX, cardY)
  flying.innerHTML = coin
  $('.table-area').append(flying)
  flying.animate([{ opacity: 0.9 }, { left: '50%', top: '43%', opacity: 0.9, transform: 'scale(.65)' }], {
    duration: 320,
    easing: 'ease-in',
  }).onfinish = () => flying.remove()
}
function closePop() {
  if (online) $('[data-cmd="interaction"]').setAttribute('aria-expanded', 'false')
  pop.hidden = true
  pop.innerHTML = ''
}
function chooseAction(kind) {
  $('#toast').classList.remove('show')
  if (!pop.hidden && pop.dataset.kind === kind) {
    closePop()
    return
  }
  if (kind === 'interaction') {
    pop.dataset.kind = kind
    pop.hidden = false
    $('[data-cmd="interaction"]').setAttribute('aria-expanded', 'true')
    pop.innerHTML =
      '<div class="choice-line">选择音频，全桌播放' +
      tool('cancel', '取消', 'close') +
      '</div><div class="choices">' +
      clips.map((clip) => '<button data-clip="' + clip + '">' + clip + '</button>').join('') +
      '</div>'
    return
  }
  if (auto) {
    auto = false
    clearTimeout(timer)
    render()
  }
  const raising = kind === 'raise',
    choices = raising ? legal(g).raises : live(g).filter((i) => i !== mySeat())
  if (raising && choices.length === 1) {
    take('raise', choices[0])
    return
  }
  pop.dataset.kind = kind
  pop.hidden = false
  const limit = raising && online ? betLimit(g, g.players[mySeat()].seen) : null
  const buttons = choices
    .map((i) => {
      const text = raising
        ? '加至 ' + num(i) + (i === limit ? '<small>封顶</small>' : '')
        : portrait(g.players[i].id) + seated(i)
      return `<button data-value="${i}">${text}</button>`
    })
    .join('')
  pop.innerHTML =
    '<div class="choice-line">' +
    (raising ? '选择加注金额' : '点名牌或下方对手 · 消耗 ' + num(price(g, mySeat()))) +
    tool('cancel', '取消', 'close') +
    '</div><div class="choices">' +
    buttons +
    '</div>'
}
const rules = () =>
  '<ol class="rules">' +
  (online ? '<li>初始积分由房主设置' : '<li>每人初始 10,000 分') +
  '，每局先下 10 分底注，发 3 张牌。从庄家下家起顺时针行动。积分仅用于这张牌桌。</li>' +
  '<li>出局前随时可点自己的暗牌逐张翻开，或点「全部看牌」。看牌免费，不占行动机会。翻开第一张起按明注计费，三张全开才显示牌型。底注不算闷牌。</li>' +
  '<li>有人闷 10 分，明注就至少为 20 分。明注 20 分时仍可闷 10 分。' +
  (online
    ? '房主在开场或局间设置明注上限，闷注上限为其一半。加注金额从 10 分起逐档翻倍，最后一档可直接加到上限。点「牌桌」查看上限。'
    : '有人闷 20 分或明牌加至 40 分后，闷注 20 分、明注 40 分封顶。') +
  '即使后来所有人都看牌，本局也不降价。</li>' +
  '<li>第 2 轮起可选一名对手比牌。只有发起人支付自己的跟注额，闷牌也能直接比。牌小的一方出局，同点时发起人输。</li>' +
  '<li>不限轮数，其他人都弃牌或比牌出局后，最后一人赢得全部底池。' +
  (online
    ? '行动限时 30 秒。余额不足可借款，超时自动弃牌。上局赢家下局坐庄。轮到你时可点「互动」选择音频，全桌播放，不重置计时。'
    : '积分不够跟注时须弃牌，下局不足底注时补至 10,000 分。') +
  '</li>' +
  '<li>赢家闷跟或闷加过至少一次，且牌型是顺金或豹子（飞机），每个输家就要另付（开局人数 − 1）× 10 分。先闷后看也算，提前弃牌也要付，余额不足时付剩余积分。5 人局每家付 40 分，赢家多收 160 分。6 人局每家付 50 分，赢家多收 250 分。</li>' +
  '<li>牌型从大到小</li></ol><div class="ranking">豹子 › 顺金 › 金花 › 顺子 › 对子 › 单张</div>' +
  '<p>相同牌型先比大牌，对子先比对子的点数。A 最大，A23 是最小顺子，K A 2 不成顺。不比花色，235 没有特殊规则。</p>'
function modal(type) {
  clearTimeout(timer)
  closePop()
  let title, body
  if (type === 'settings') {
    draft = { ...prefs }
    title = '牌桌设置'
    body =
      '<div class="setting"><label for="count">牌桌人数</label><output id="total"></output></div><input id="count" aria-label="牌桌人数" type="range" min="2" max="12" value="' +
      draft.count +
      '">' +
      '<div class="setting"><label for="single-rate">单牌概率</label><div class="rate-value">' +
      '<output id="single-value" for="single-rate"></output><button data-cmd="natural">恢复自然发牌</button></div></div>' +
      '<input id="single-rate" type="range" min="0" max="100" step="1" aria-describedby="rate-hint">' +
      '<p id="rate-hint">数值越低，三张散牌越少。下局起全桌生效。</p>' +
      '<div class="setting">我的生肖</div><div class="animals">' +
      names.map((n, i) => `<button data-animal="${i}">${portrait(i)}${n}</button>`).join('') +
      '</div>' +
      '<div class="setting">电脑速度<div class="speeds">' +
      [1, 2, 4]
        .map((v, i) => '<button data-speed="' + v + '">' + ['正常', '快速', '极速'][i] + '</button>')
        .join('') +
      '</div></div><label class="setting">动态效果<input type="checkbox" id="motion" ' +
      (draft.motion ? 'checked' : '') +
      '></label>'
  } else if (type === 'rules') {
    title = '炸金花玩法'
    body = rules()
  } else {
    title = '本局记录'
    body =
      '<div class="log">' +
      g.log
        .map((e) => '<div><em>第 ' + e.round + ' 轮</em><span>' + describe(e) + '</span></div>')
        .reverse()
        .join('') +
      '</div>'
  }
  const settings = type === 'settings'
  dialog.classList.toggle('has-preview', settings)
  dialog.innerHTML =
    '<div class="dialog-box"><div class="dialog-title">' +
    title +
    tool('close', '关闭', 'close') +
    '</div><div class="dialog-content">' +
    (settings ? picker(body) : body) +
    '</div>' +
    (settings
      ? '<div class="dialog-actions"><p id="changes"></p><button class="confirm" data-cmd="save">完成</button></div>'
      : '') +
    '</div>'
  dialog.setAttribute('aria-label', title)
  if (type === 'settings') updateSettings()
  dialog.showModal()
  dialog.scrollTop = 0
}
function updateSingleRate() {
  const natural = draft.singleRate === null
  const label = natural ? `自然发牌 · 约 ${NATURAL_SINGLE_RATE.toFixed(1)}%` : draft.singleRate + '%'
  $('#single-rate').value = draft.singleRate ?? Math.round(NATURAL_SINGLE_RATE)
  $('#single-rate').setAttribute('aria-valuetext', label)
  $('#single-value').textContent = label
  $('[data-cmd="natural"]').hidden = natural
}
function updateSettings() {
  draft.count = Number($('#count').value)
  draft.motion = $('#motion').checked
  updateSingleRate()
  previewAnimal(dialog, scene?.preview, draft.hero)
  $('#total').textContent = '你 ＋ ' + (draft.count - 1) + ' 位电脑对手 · ' + draft.count + ' 人'
  dialog
    .querySelectorAll('[data-animal]')
    .forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.animal) === draft.hero))
  dialog
    .querySelectorAll('[data-speed]')
    .forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.speed) === draft.speed))
  const reset = prefs.hero !== draft.hero || prefs.count !== draft.count
  $('#changes').textContent = reset ? '更换生肖或人数将重置积分，并重新发牌。' : ''
  $('.confirm').textContent = reset ? '确认并重新开局' : '完成'
}
dialog.addEventListener('input', (e) => {
  if (e.target.id === 'single-rate') {
    draft.singleRate = e.target.valueAsNumber
    updateSingleRate()
  } else updateSettings()
})
dialog.addEventListener('close', schedule)
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close()
})
$('#history').innerHTML = icon('history') + '牌局记录'
$('#history').dataset.cmd = 'history'
$('#pick').dataset.cmd = 'settings'
$('#auto').dataset.cmd = 'auto'
document.addEventListener('fullscreenchange', controls)
document.addEventListener('keydown', (e) => {
  if (!vertical.matches && e.key === 'Escape') closePop()
})
// A touch or keyboard activation can unlock audio on click rather than pointerdown.
for (const event of ['pointerdown', 'click'])
  document.addEventListener(event, () => {
    if (prefs.sound) unlock()
  })
document.addEventListener('click', (e) => {
  const button = e.target.closest('button'),
    cmd = button?.dataset.cmd
  if (!pop.hidden && !pop.contains(e.target) && cmd !== pop.dataset.kind) closePop()
  if (!button || button.disabled) return
  if (button.hasAttribute('data-animal')) {
    draft.hero = Number(button.dataset.animal)
    updateSettings()
    return
  }
  if (button.hasAttribute('data-speed')) {
    draft.speed = Number(button.dataset.speed)
    updateSettings()
    return
  }
  if (cmd === 'online') location.search = ''
  if (online && cmd === 'interaction' && myTurn()) return chooseAction(cmd)
  if (online && button.dataset.clip && myTurn()) {
    closePop()
    return online.interact(button.dataset.clip)
  }
  if (online && cmd === 'settings') return online.open('desk')
  if (!pop.hidden && button.hasAttribute('data-value') && myTurn()) {
    take(pop.dataset.kind, Number(button.dataset.value))
    return
  }
  if (['rules', 'history', 'settings'].includes(cmd)) {
    modal(cmd)
    return
  }
  if (cmd === 'close') dialog.close()
  if (cmd === 'natural') {
    draft.singleRate = null
    updateSingleRate()
  }
  if (cmd === 'save') {
    const reset = prefs.hero !== draft.hero || prefs.count !== draft.count
    const rateChanged = prefs.singleRate !== draft.singleRate
    Object.assign(prefs, draft)
    save()
    dialog.close()
    controls()
    if (reset) deal(true)
    else {
      render()
      if (rateChanged)
        say(prefs.singleRate === null ? '下局起恢复自然发牌' : '下局起单牌概率为 ' + prefs.singleRate + '%')
    }
  }
  if (cmd === 'sound') {
    prefs.sound = !prefs.sound
    save()
    if (prefs.sound) unlock()
    else stopClip()
    play('look')
    controls()
  }
  if (cmd === 'expand') {
    const task = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    task.catch(() => say('当前窗口不支持全屏'))
  }
  if (cmd === 'auto') {
    auto = !auto
    render()
    schedule()
  }
  if (cmd === 'cancel') closePop()
  if (!online && cmd === 'next' && g.winners.length) deal(false)
  if (!online && cmd === 'skip' && g.players[0].out) {
    fast = true
    controls()
    render()
    schedule()
  }
  if (myTurn() && ['raise', 'duel'].includes(cmd)) chooseAction(cmd)
  if (cmd === 'look') peek()
  if (myTurn() && ['fold', 'call'].includes(cmd)) take(cmd)
})
$('#players').addEventListener('click', (e) => {
  const plate = e.target.closest('[data-seat]')
  if (!plate || vertical.matches) return
  const seat = Number(plate.dataset.seat)
  if (!pop.hidden && pop.dataset.kind === 'duel' && myTurn() && seat !== mySeat() && !g.players[seat].out)
    return take('duel', seat)
  say(plate.title, 2400)
})
$('#hands').addEventListener('click', (e) => {
  const button = e.target.closest('[data-card]:enabled')
  if (!button) return
  const hand = button.closest('.hand')
  if (!button.classList.contains('shown')) return peek(Number(button.dataset.card))
  const i = Number(hand.id.slice(4))
  say(seated(i) + '　' + hand.getAttribute('aria-label') + '　' + hand.querySelector('.type').textContent)
})
$('#sparks').innerHTML = Array.from(
  { length: 32 },
  (_, i) =>
    '<i style="left:' +
    (i % 2 ? 86 + ((i * 23.56) % 14) : (i * 29.33) % 14) +
    '%;top:' +
    ((i * 17.938) % 100) +
    '%;animation-delay:-' +
    (i % 17) +
    's;animation-duration:' +
    (9 + (i % 13)) +
    's"></i>',
).join('')
$('#game').classList.add(scene ? 'depth' : 'fallback')
if ($('meta[name="zjh-online"]') && !new URLSearchParams(location.search).has('solo')) {
  scene?.show({ players: [], hands: [], winners: [], turn: -1, pot: 0 }, [], prefs.motion)
  online = createOnline({ update: syncTable, say, prefs, save, preview: scene?.preview, fitDialog })
  $('#net-dialog').addEventListener('close', schedule)
} else deal(true)
// A server update can open a native dialog while the phone is upright. Keep the
// rotation notice above the newest modal without closing or redrawing its form.
const modalObserver = new MutationObserver(() => {
  if (!vertical.matches) return
  rotate.close()
  rotate.showModal()
})
for (const el of document.querySelectorAll('#game dialog'))
  modalObserver.observe(el, { attributes: true, attributeFilter: ['open'] })
if (vertical.matches) orientation()
else scene?.fit()
