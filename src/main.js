import './font.css'
import './style.css'
import { createScene, seats } from './scene.js'
import { names } from './zodiac.js'
import {
  start,
  act,
  bot,
  legal,
  live,
  price,
  blindPrice,
  face,
  suit,
  score,
  SUITS,
  TYPES,
  STAKES,
  ANTE,
} from './game.js'
import { icon } from './icons.js'
import { unlock, sound } from './sound.js'

const $ = (s) => document.querySelector(s)
const pad = (n) => String(n).padStart(2, '0')
const num = (n) => n.toLocaleString('en-US')
const labels = { look: '看牌', fold: '弃牌', duel: '比牌', raise: '加注', call: '跟注', next: '下一局' }
const prefs = {
  count: 12,
  hero: 4,
  sound: true,
  speed: 1,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('zodiac.settings.1')))
} catch {}
const save = () => {
  try {
    localStorage.setItem('zodiac.settings.1', JSON.stringify(prefs))
  } catch {}
}
const play = (type) => {
  if (prefs.sound) sound(type)
}
const scene = createScene($('#scene'))
const dialog = $('#dialog'),
  pop = $('#popover')
const revealedOpponents = new Set()
let g,
  layout,
  auto = false,
  timer,
  toastTimer,
  draft,
  fast = false
const name = (i) => (i === 0 ? '你' : names[g.players[i].id])
const seated = (i) => names[g.players[i].id]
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
  $('#game').classList.toggle('still', !prefs.motion)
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
        : payments.flatMap((paid, i) => (i === e.winners[0] ? [] : [name(i) + ' 付 ' + paid + ' 分'])).join('、')
    return `${winText(e)}，底池 ${num(g.pot)} 分，闷牌${type}另收 ${num(total)} 分（${detail}）`
  }
  if (e.kind === 'duel')
    return name(e.seat) + ' 花 ' + e.amount + ' 分与 ' + name(e.other) + ' 比牌，' + name(e.loser) + ' 出局'
  return name(e.seat) + ' ' + labels[e.kind] + (e.amount ? ' ' + num(e.amount) : '')
}
const portrait = matchMedia('(max-aspect-ratio: 1/1)')
function deal(reset) {
  clearTimeout(timer)
  clearTimeout(toastTimer)
  $('#toast').classList.remove('show')
  g = start(prefs.count, prefs.hero, reset ? null : g)
  revealedOpponents.clear()
  auto = false
  fast = false
  closePop()
  controls()
  play('deal')
  placeSeats()
  schedule()
}
portrait.addEventListener('change', placeSeats)
function placeSeats() {
  layout = seats(g.players.length, portrait.matches)
  $('#hands').innerHTML = g.players
    .map((p, i) => {
      const { cardX, cardY, angle } = layout[i]
      const deg = i === 0 ? 0 : Math.sin(angle * 2) * -15
      return (
        '<div class="hand ' +
        (i ? '' : 'mine') +
        '" id="hand' +
        i +
        '" style="' +
        pos(cardX, cardY) +
        ';--tilt:' +
        deg +
        'deg;--fromX:' +
        (800 - cardX) / 16 +
        'cqw;--fromY:' +
        (454 - cardY) / 16 +
        'cqw">' +
        p.hand
          .map(
            (_, j) =>
              '<div class="slot" style="--j:' +
              j +
              ';--wait:' +
              (j * 180 + i * 12) +
              'ms"><div class="flip"><div class="back"></div><div class="face"></div></div></div>',
          )
          .join('') +
        '<div class="type"></div></div>'
      )
    })
    .join('')
  $('#pick').style.cssText = pos(layout[0].x, layout[0].y)
  render()
}
function showCards(i) {
  const hand = $('#hand' + i),
    p = g.players[i]
  if (!hand.classList.contains('revealed')) {
    hand.querySelectorAll('.face').forEach((el, j) => {
      const c = p.hand[j],
        red = suit(c) % 2
      el.classList.toggle('red', !!red)
      el.innerHTML =
        '<span>' +
        face(c) +
        '</span><small>' +
        SUITS[suit(c)] +
        '</small><strong>' +
        SUITS[suit(c)] +
        '</strong>'
    })
    hand.classList.add('revealed')
    hand.querySelector('.type').textContent = TYPES[score(p.hand)[0]]
  }
}
function render() {
  const over = !!g.winners.length,
    mine = g.turn === 0,
    hero = g.players[0],
    last = g.log.at(-1)
  const options = legal(g)
  if (over || hero.out || (mine && !options.call)) auto = false
  scene?.show(g, layout, prefs.motion)
  $('#round').innerHTML = '第 ' + pad(g.number) + ' 局 <i></i> 第 ' + g.round + ' 轮'
  $('#pot').innerHTML =
    '<div class="pot-label">底 池</div><b>' +
    num(g.pot) +
    '</b><div class="pot-info">底注 <em>' +
    ANTE +
    '</em><i></i>闷注 <em>' +
    blindPrice(g) +
    '</em><i></i>明注 <em>' +
    g.stake +
    '</em></div>'
  $('#players').innerHTML = g.players
    .map((p, i) => {
      const { x, y } = layout[i],
        active = g.turn === i,
        winner = g.winners.includes(i)
      const hand = $('#hand' + i)
      if (over || (!i && p.seen) || revealedOpponents.has(i)) showCards(i)
      hand.classList.toggle('lost', !!p.out && !over)
      hand.classList.toggle('champion', winner)
      const tag =
        p.out ||
        (winner
          ? '胜'
          : active
            ? i === 0
              ? '轮到你了'
              : '思考中'
            : !over && i !== 0 && p.seen
              ? '已看牌'
              : '')
      return (
        '<div class="seat ' +
        (i ? '' : 'self ') +
        (y < 240 ? 'far ' : '') +
        (active ? 'active ' : '') +
        (winner ? 'winner ' : '') +
        (p.out ? 'out' : '') +
        '" style="' +
        pos(x, y) +
        '">' +
        (!scene ? '<div class="sprite" style="--id:' + p.id + '"></div>' : '') +
        '<div class="plate">' +
        (i === g.dealer ? '<div class="dealer">庄</div>' : '') +
        '<div class="name">' +
        seated(i) +
        (i ? '' : ' <em>我</em>') +
        '</div><div class="bank">' +
        coin +
        num(p.bank) +
        '</div>' +
        (tag ? '<div class="tag">' + tag + '</div>' : '') +
        '</div>' +
        (i && !over && last.seat === i && last.amount
          ? '<div class="move">' + labels[last.kind] + ' ' + last.amount + '</div>'
          : '') +
        '</div>'
      )
    })
    .join('')
  $('#announce').textContent = describe(last) + (mine ? '，轮到你了' : '')
  $('#auto').setAttribute('aria-checked', String(auto))
  $('#auto').disabled = over || !!hero.out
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
    $('#actions').innerHTML = '<div class="summary">' + winText(last) + extra + '</div>' + btn('next', '下一局')
  } else if (hero.out) {
    $('#actions').innerHTML =
      '<div class="summary">你已' +
      (hero.out === '弃牌' ? '弃牌' : '出局') +
      '</div>' +
      btn('skip', fast ? '结算中' : '快速结束', !fast, '', 'next')
  } else {
    const call = price(g, 0),
      raise = mine && options.raises.length === 1 ? options.raises[0] : null,
      capped = g.stake === STAKES.at(-1)
    $('#actions').innerHTML =
      btn('fold', '弃牌', mine) +
      btn('look', hero.seen ? '已看牌' : '看牌', mine && !hero.seen, hero.seen ? '已看牌' : '免费查看手牌') +
      btn('call', '跟注 <b>' + call + '</b>', mine && options.call, '跟注 ' + call) +
      btn(
        'raise',
        capped ? '已封顶' : raise ? '加注 <b>' + raise + '</b>' : '加注',
        mine && options.raises.length,
        raise ? '加至 ' + raise : '',
      ) +
      btn(
        'duel',
        g.round === 1 ? '比牌' : '比牌 <b>' + call + '</b>',
        mine && options.duel,
        g.round === 1 ? '第二轮起可比牌' : '比牌费用 ' + call,
      )
  }
  if (mine && !options.call) say('剩余积分不足以跟注，请弃牌')
}
function schedule() {
  clearTimeout(timer)
  if (dialog.open || g.winners.length) return
  if (g.turn === 0 && !auto) return
  const delay = fast ? 34 : g.turn === 0 ? 760 : (g.log.at(-1).kind === 'look' ? 260 : 620) / prefs.speed
  timer = setTimeout(() => {
    if (g.turn === 0) {
      if (auto && legal(g).call) take('call')
    } else take(...bot(g))
  }, delay)
}
function take(kind, value) {
  const from = g.turn
  if (!act(g, kind, value)) return
  if (from === 0 && kind === 'duel') revealedOpponents.add(value)
  closePop()
  if (!fast) play(kind)
  const msg = g.log[g.log.length - (g.winners.length ? 2 : 1)]
  if (msg.amount && prefs.motion && !fast) {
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
  if (kind === 'duel' && !fast) say(describe(msg))
  if (g.winners.length) play(g.winners.includes(0) ? 'win' : 'end')
  render()
  schedule()
}
function closePop() {
  pop.hidden = true
  pop.innerHTML = ''
}
function chooseAction(kind) {
  if (!pop.hidden && pop.dataset.kind === kind) {
    closePop()
    return
  }
  if (auto) {
    auto = false
    clearTimeout(timer)
    render()
  }
  const raising = kind === 'raise',
    choices = raising ? legal(g).raises : live(g).filter((i) => i !== 0)
  if (raising && choices.length === 1) {
    take('raise', choices[0])
    return
  }
  pop.dataset.kind = kind
  pop.hidden = false
  const buttons = choices
    .map((i) => '<button data-value="' + i + '">' + (raising ? '加至 ' + i : seated(i)) + '</button>')
    .join('')
  pop.innerHTML =
    '<div class="choice-line">' +
    (raising ? '选择加注金额' : '选择比牌对手 · 消耗 ' + price(g, 0)) +
    tool('cancel', '取消', 'close') +
    '</div><div class="choices">' +
    buttons +
    '</div>'
}
const rules =
  '<ol class="rules">' +
  '<li>每人初始 10,000 分，每局先下 10 分底注，发 3 张牌。从庄家下家起顺时针行动。积分仅用于这张牌桌。</li>' +
  '<li>轮到你时可免费看自己的手牌，看完仍可行动。底注不算闷牌。开局看牌后可跟 10 分，也可加至 20 或 40 分。</li>' +
  '<li>有人闷 10 分，明注就至少为 20 分。明注 20 分时仍可闷 10 分。有人闷 20 分或明牌加至 40 分后，闷注 20 分、明注 40 分封顶。即使后来所有人都看牌，本局也不降价。</li>' +
  '<li>第 2 轮起可选一名对手比牌。只有发起人支付自己的跟注额，闷牌也能直接比。牌小的一方出局，同点时发起人输。</li>' +
  '<li>不限轮数，其他人都弃牌或比牌出局后，最后一人赢得全部底池。积分不够跟注时须弃牌，下局不足底注时补至 10,000 分。</li>' +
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
      '"><div class="setting">我的生肖</div><div class="animals">' +
      names
        .map(
          (n, i) =>
            '<button data-animal="' +
            i +
            '"><span class="portrait" style="--id:' +
            i +
            '"></span>' +
            n +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<div class="setting">电脑速度<div class="speeds">' +
      [1, 2, 4]
        .map((v, i) => '<button data-speed="' + v + '">' + ['正常', '快速', '极速'][i] + '</button>')
        .join('') +
      '</div></div><label class="setting">动态效果<input type="checkbox" id="motion" ' +
      (draft.motion ? 'checked' : '') +
      '></label>' +
      '<p id="changes"></p><button class="confirm" data-cmd="save">完成</button>'
  } else if (type === 'rules') {
    title = '炸金花玩法'
    body = rules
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
  const preview = type === 'settings' && scene
  dialog.classList.toggle('has-preview', !!preview)
  if (preview)
    body =
      '<div class="settings-layout"><div class="preview"><div id="model"></div><div><h2 id="selected"></h2>左右拖动旋转</div></div><div class="options">' +
      body +
      '</div></div>'
  dialog.innerHTML =
    '<div class="dialog-box"><div class="dialog-title">' +
    title +
    tool('close', '关闭', 'close') +
    '</div>' +
    body +
    '</div>'
  dialog.setAttribute('aria-label', title)
  if (type === 'settings') updateSettings()
  dialog.showModal()
  dialog.scrollTop = 0
}
function updateSettings() {
  draft.count = Number($('#count').value)
  draft.motion = $('#motion').checked
  if (scene) {
    scene.preview($('#model'), draft.hero)
    $('#selected').textContent = names[draft.hero]
  }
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
dialog.addEventListener('input', updateSettings)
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
  if (e.key === 'Escape') closePop()
})
document.addEventListener('pointerdown', () => {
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
  if (!pop.hidden && button.hasAttribute('data-value') && g.turn === 0) {
    take(pop.dataset.kind, Number(button.dataset.value))
    return
  }
  if (['rules', 'history', 'settings'].includes(cmd)) {
    modal(cmd)
    return
  }
  if (cmd === 'close') dialog.close()
  if (cmd === 'save') {
    const reset = prefs.hero !== draft.hero || prefs.count !== draft.count
    Object.assign(prefs, draft)
    save()
    dialog.close()
    controls()
    if (reset) deal(true)
    else render()
  }
  if (cmd === 'sound') {
    prefs.sound = !prefs.sound
    save()
    if (prefs.sound) unlock()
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
  if (cmd === 'next' && g.winners.length) deal(false)
  if (cmd === 'skip' && g.players[0].out) {
    fast = true
    render()
    schedule()
  }
  if (g.turn === 0 && ['raise', 'duel'].includes(cmd)) chooseAction(cmd)
  if (g.turn === 0 && ['fold', 'look', 'call'].includes(cmd)) take(cmd)
})
$('#hands').addEventListener('click', (e) => {
  if (e.target.closest('#hand0') && g.turn === 0 && !g.players[0].seen) take('look')
})
$('#sparks').innerHTML = Array.from(
  { length: 54 },
  (_, i) =>
    '<i style="left:' +
    ((i * 43.56) % 100) +
    '%;top:' +
    ((i * 17.938) % 100) +
    '%;animation-delay:-' +
    (i % 17) +
    's;animation-duration:' +
    (9 + (i % 13)) +
    's"></i>',
).join('')
if (!scene) $('#game').classList.add('fallback')
deal(true)
