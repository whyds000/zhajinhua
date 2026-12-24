import './online.css'
import { icon, portrait } from './icons.js'
import { names, label, rateLabel, SYSTEM } from './identity.js'
import { connectTable } from './network.js'
import { ANTE, STAKE_STEP, MAX_STAKE_LIMIT, validStakeLimit } from './game.js'
import { clips } from './interactions.js'
import { playClip, stopClip } from './sound.js'
import { picker, previewAnimal, refreshDialog } from './panels.js'

const $ = (selector) => document.querySelector(selector)
const num = (n) => n.toLocaleString('en-US')
const signed = (n) => (n > 0 ? '+' : '') + num(n)
const when = (n) => new Date(n).toLocaleString('zh-CN', { hour12: false })
const button = (key, text, css = '', value = '') =>
  `<button type="button" class="${css}" data-net="${key}" data-id="${value}">${text}</button>`
const field = (id, title, value = '', min = 1, max = Number.MAX_SAFE_INTEGER, step = 1) =>
  `<label>${title}<input type="number" inputmode="numeric" id="${id}" step="${step}" min="${min}" max="${max}" value="${value}" required></label>`
const setting = (content, action) => `<div class="net-line">${content}${action}</div>`
const option = (id, text, selected) => `<option value="${id}" ${selected ? 'selected' : ''}>${text}</option>`
const list = (id, title, choices) => `<label>${title}<select id="${id}">${choices}</select></label>`
const panel = (title, body) => `<section><h3>${title}</h3>${body}</section>`
const table = (columns, rows) =>
  `<div class="net-scroll"><table><thead><tr>${columns.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
function stats(rows) {
  return table(
    ['玩家', '实际盈亏', '余额', '初始', '真人借入', '系统借入', '借出未收', '胜局 / 参赛', '胜率'],
    rows.map((p) => [
      label(p),
      `<strong class="${p.profit < 0 ? 'negative' : ''}">${signed(p.profit)}</strong>`,
      num(p.bank),
      num(p.initial),
      num(p.borrowed),
      num(p.system),
      num(p.lent),
      p.wins + ' / ' + p.played,
      p.played ? ((100 * p.wins) / p.played).toFixed(1) + '%' : '—',
    ]),
  )
}
function detail({ report, list: archives, key }, finished) {
  const select = list(
    'archive',
    '查看记录',
    (!finished ? option(0, '当前场次', !key) : '') +
      archives
        .map((a) =>
          option(a.id, when(a.at) + (a.reason === 'finish' ? ' · 最终排行' : ' · 重置前'), a.id === key),
        )
        .join(''),
  )
  if (!report) return select + '<p>暂无历史记录</p>'
  const { started, at, rows, ledger, rounds, debts } = report
  const who = (id) => (id === SYSTEM ? '系统' : label(rows.find((p) => p.playerId === id)))
  const seconds = started ? Math.max(0, Math.floor((at - started) / 1000)) : 0
  return (
    select +
    panel(
      `${key ? '结算排行' : '本场排行'} · ${rounds.length} 局 · ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`,
      stats(rows),
    ) +
    panel(
      '未还本金',
      debts.map((d) => `<p>${who(d.from)} 欠 ${who(d.to)} ${num(d.amount)} 分</p>`).join('') ||
        '<p>无欠款</p>',
    ) +
    panel(
      '借贷明细',
      [...ledger]
        .reverse()
        .map(
          (e) =>
            `<p>${when(e.at)}　${e.borrower} ${e.repay ? '还给' : '借自'} ${e.lender} ${num(e.amount)} 分</p>`,
        )
        .join('') || '<p>暂无借还记录</p>',
    ) +
    panel(
      '逐局结算',
      [...rounds]
        .reverse()
        .map(
          (r) =>
            `<details><summary>第 ${r.number} 局　${r.winner} 赢得 ${num(r.amount)} 分</summary>
      <p>${when(r.at)} · 底池 ${num(r.pot)}${r.bonus ? ' · 闷牌' + r.bonus.type + '加付 ' + r.bonus.total : ''}</p>` +
            table(
              ['玩家', '下注', '另付', '结余'],
              r.players.map((p, i) => [p.name, num(p.bet), num(r.bonus?.payments[i] ?? 0), num(p.bank)]),
            ) +
            '</details>',
        )
        .join('') || '<p>还没有已结算的牌局</p>',
    )
  )
}
function profile(name, animal, taken, joining) {
  const full = taken.length >= 12
  if (!full && (animal == null || taken.includes(animal)))
    animal = names.findIndex((_, i) => !taken.includes(i))
  return picker(
    `<label>用户名<input id="nickname" type="text" maxlength="10" placeholder="输入 1～10 个字" autocomplete="nickname" required value="${name ?? ''}"></label>
    <h3>我的生肖</h3><div class="animals">${names
      .map(
        (n, i) =>
          `<button type="button" data-net="animal" data-id="${i}" aria-pressed="${animal === i}" ${!full && taken.includes(i) ? 'disabled' : ''}>${portrait(i)}${n}</button>`,
      )
      .join('')}</div>
    <p>${full ? '本桌已满，先旁观等候空位。入座时若生肖已被占用将自动分配。' : joining ? '同桌共用一副牌，开局后加入将先旁观。' : '更换生肖和用户名不会改变积分或欠款。'}</p>`,
    true,
  )
}

export function createOnline({ update, say, prefs, save, preview, fitDialog }) {
  const root = $('#game')
  root.classList.add('online')
  root.insertAdjacentHTML(
    'beforeend',
    `
    <div id="net-bar" hidden>
      <button data-net="desk" id="desk-link">牌桌</button>
      <button data-net="funds" id="funds-link">资金<span></span></button>
      <button data-net="report">战绩</button>
      <button data-cmd="interaction" aria-controls="popover" aria-expanded="false" hidden disabled>互动</button>
    </div>
    <button data-net="desk" id="table-state" hidden></button>
    <dialog id="net-dialog"></dialog>`,
  )
  const modal = $('#net-dialog')
  const interaction = $('#net-bar [data-cmd="interaction"]')
  let s,
    hello,
    tab,
    offset = 0,
    stopped = false,
    disconnected = false,
    lastNotice,
    selectedReport,
    hideWarn
  const person = (id) => s.people.find((p) => p.playerId === id)
  const who = (id) => (id === SYSTEM ? '系统' : person(id) ? label(person(id)) : '系统')
  const host = () => s.me === s.host
  const mine = () => person(s.me)
  const waiting = () => s.phase === 'between'
  const funding = () => s.seats.includes(s.me) || (waiting() && mine().bank < ANTE)
  const incoming = () => s.requests.filter((r) => r.to === s.me)
  function warn(message) {
    const line = $('#net-warn')
    if (!modal.open || !line) return say(message, 3700)
    line.textContent = message
    clearTimeout(hideWarn)
    hideWarn = setTimeout(() => {
      if ($('#net-warn')) $('#net-warn').textContent = ''
    }, 4400)
  }
  const network = connectTable({ receive, status })
  const submit = (type, data, done) => {
    if (disconnected) return warn('连接恢复后可操作')
    network.submit(type, data, done)
  }
  function status(message, terminal) {
    disconnected = true
    interaction.disabled = true
    stopClip()
    stopped = terminal
    if (!s || terminal) {
      hello = null
      open('join')
      $('#connecting').textContent = message
    } else {
      say(message)
      clock()
    }
  }
  function receive(msg) {
    if (msg.type === 'interaction') {
      if (s?.handId !== msg.handId || !clips.includes(msg.clip)) return
      say(label(s.game.players[msg.seat]) + ' · ' + msg.clip)
      if (prefs.sound) playClip(msg.clip).catch(() => say('互动音频播放失败'))
      return
    }
    if (msg.type === 'error') {
      if (msg.taken && hello && tab === 'join') {
        hello.taken = msg.taken
        draw(true)
      }
      return warn(msg.message)
    }
    if (msg.type === 'hello') {
      hello = msg
      if (!msg.resuming) open('join')
      return
    }
    if (msg.type === 'report' && tab === 'report') {
      const same = selectedReport?.key === msg.key
      selectedReport = msg
      draw(same)
      return
    }
    if (msg.type !== 'state') return
    const previous = s
    const resuming = disconnected
    s = msg
    disconnected = false
    if (previous?.handId !== s.handId) stopClip()
    const hero = s.game?.players[s.game.seat]
    interaction.hidden = s.phase !== 'playing' || !hero || !!hero.out
    interaction.disabled = interaction.hidden || s.game.turn !== s.game.seat
    interaction.title = interaction.disabled ? '轮到你时可互动' : '选择音频，全桌播放'
    offset = s.now - Date.now()
    if (tab === 'join') close()
    for (const el of ['#net-bar', '#table-state']) $(el).hidden = false
    const latest = s.notices.at(-1)
    if (previous && latest && latest.id !== lastNotice) warn(latest.text)
    lastNotice = latest?.id
    const requests = incoming()
    $('#funds-link span').textContent = requests.length ? ' ' + requests.length : ''
    if (requests.some((r) => !previous?.requests.some((old) => old.id === r.id))) {
      const r = requests.at(-1)
      warn(who(r.from) + ' 想借 ' + num(r.amount) + ' 分，请在资金中答复')
    }
    update(s, previous, resuming)
    clock()
    if (s.phase === 'finished' && previous?.phase !== 'finished') open('report')
    else if (previous?.phase === 'finished' && s.phase !== 'finished' && tab === 'report') close()
    else if (s.phase === 'lobby' && !previous && host()) open('desk')
    else if (modal.open && ['desk', 'funds'].includes(tab))
      draw(tab === 'funds' || previous?.phase === s.phase)
    else if (modal.open && tab === 'report' && selectedReport?.key === 0) network.send({ type: 'report' })
  }
  function clock() {
    if (!s) return
    const remaining = (ms) => Math.max(0, Math.ceil((ms - Date.now() - offset) / 1000))
    const time = s.deadline ? ' · ' + remaining(s.deadline) + ' 秒' : ''
    const message =
      s.phase === 'playing'
        ? s.game.turn === s.game.seat
          ? '轮到你'
          : label(s.game.players[s.game.turn]) + ' 行动'
        : waiting()
          ? s.roster.length < 2
            ? '人数不足'
            : s.dealer
              ? s.dealer === s.me
                ? '请发牌'
                : who(s.dealer) + ' 发牌'
              : s.deadline
                ? '系统代发'
                : '等待房主'
          : s.phase === 'finished'
            ? '本场已结束'
            : '等待开场'
    const status = $('#table-state')
    const suffix = time + ' ｜ 单牌 ' + (s.rate === null ? '自然 74.4%' : s.rate + '%')
    const title = disconnected ? '断线重连中…' : message + suffix
    if (status.title !== title) {
      status.title = title
      const actor = document.createElement('span')
      actor.textContent = disconnected ? title : message
      status.replaceChildren(actor, disconnected ? '' : suffix)
    }
    if ($('#net-clock')) $('#net-clock').textContent = disconnected ? '断线重连中…' : message + time
    const r = s.requests.find((r) => r.from === s.me)
    if (r && $('#loan-time'))
      $('#loan-time').textContent = s.canSystem
        ? '可向系统借款'
        : remaining(r.at + 30000) + ' 秒后可向系统借款'
  }
  setInterval(clock, 250)
  function desk() {
    const setup = ['lobby', 'finished'].includes(s.phase)
    const people = s.phase === 'playing' ? s.game.players : s.roster
    const members = panel(
      '本桌成员 · ' + people.length + ' / 12',
      `<p>房主　${who(s.host)}　·　${s.phase === 'playing' ? '本局庄家　' + label(s.game.players[s.game.dealer]) : '发牌人　' + who(s.dealer ?? (setup ? s.host : null))}</p>` +
        `<p>${people.map((p) => label(p) + (p.playerId === s.me ? ' · 我' : '')).join('、') || '等待玩家入座'}</p>` +
        `<p>每人初始 ${num(s.initial)} 分　·　单牌 ${rateLabel(s.rate)}</p>` +
        (setup
          ? ''
          : `<p>${waiting() ? '下局' : '本局'}明注上限 ${num(s.stakeLimit)} 分　·　闷注上限 ${num(s.stakeLimit / 2)} 分</p>`),
    )
    let html = ''
    if (host() && (setup || waiting())) {
      html += panel(
        setup ? '房主开场' : '房主管理',
        (setup ? field('initial', '每人初始积分', s.initial, 10, 1e9) : '') +
          setting(
            field('bots', '人机数量（0 关闭）', s.bots, 0, 11),
            setup ? '' : button('bots', '更新人机', 'net-btn'),
          ) +
          '<p>真人优先入座。至少 2 人方可发牌。</p>' +
          setting(
            field('stake-limit', '明注上限', s.stakeLimit, STAKE_STEP, MAX_STAKE_LIMIT, STAKE_STEP),
            setup ? '' : button('stakeLimit', '应用到下局', 'net-btn'),
          ) +
          '<p class="limit-hint">填 20 的倍数，最高 10 亿分。<output id="blind-limit" for="stake-limit"></output></p>' +
          (setup
            ? ''
            : setting(
                button('reset', '重置资金', 'net-btn'),
                button('finish', '结束本场', 'net-btn danger'),
              )),
      )
    }
    if (waiting() && s.dealer === s.me) {
      html += panel(
        '下一局发牌',
        setting(
          field('rate', '单牌概率（%）', s.rate ?? '', 0, 100),
          button('rate', '应用', 'net-btn') + button('natural', '恢复自然', 'net-btn'),
        ) +
          (s.roster.length >= 2 ? button('deal', '发牌', 'confirm') : '<p>等待其他玩家或由房主添加人机</p>'),
      )
    }
    const personal = panel(
      '我的设置',
      setting(
        `<span>${who(s.me)}</span>`,
        s.phase !== 'playing' || s.game.seat < 0 ? button('profile', '更换身份信息', 'net-btn') : '',
      ) +
        setting('<span>动态效果</span>', button('motion', prefs.motion ? '已开启' : '已关闭', 'net-btn')) +
        setting('<span>离开后保留本场余额和债务</span>', button('leave', '离桌', 'net-btn danger')),
    )
    return (
      '<div class="desk-layout"><div>' +
      (html || members) +
      '</div><div>' +
      (html ? members : '') +
      personal +
      panel(
        '牌桌消息',
        [...s.notices]
          .reverse()
          .map((n) => `<p>${n.text}</p>`)
          .join('') || '<p>暂无消息</p>',
      ) +
      '</div></div>'
    )
  }
  function funds() {
    const r = s.requests.find((r) => r.from === s.me)
    const myDebts = s.debts.filter((d) => d.from === s.me)
    const can = funding() && (waiting() || s.phase === 'playing')
    let html = incoming()
      .map((r) =>
        panel(
          '收到借款申请',
          setting(
            `<span>${who(r.from)} 申请 ${num(r.amount)} 分</span>`,
            button('yes', '同意', 'net-btn', r.id) + button('no', '拒绝', 'net-btn', r.id),
          ),
        ),
      )
      .join('')
    if (can) {
      const choices = s.lenders.map((k) => option(k, who(k) + ' · ' + num(person(k).bank))).join('')
      html += panel(
        '我的余额 · ' + num(mine().bank) + ' 分',
        (r
          ? setting(
              `<span>等候 ${who(r.to)} 答复 · ${num(r.amount)} 分<br><small id="loan-time"></small></span>`,
              button('cancel', '结束等待', 'net-btn'),
            )
          : '') +
          (choices ? list('lender', '出借人', choices) : '') +
          setting(
            field('amount', '借款金额'),
            (choices ? button('borrow', r ? '重新申请' : '申请借款', 'net-btn') : '') +
              (s.canSystem ? button('system', '向系统借款', 'net-btn') : ''),
          ) +
          `<p>${s.extended && s.game?.seat === s.game?.turn ? '本次行动已增加 60 秒。' : '本人行动时首次借款增加 60 秒。'}${s.canSystem ? '系统借款无息，需手动归还。' : '被拒或等待 30 秒后可向系统借款。'}</p>`,
      )
      if (myDebts.length)
        html += panel(
          '手动还款',
          list(
            'creditor',
            '还给',
            myDebts.map((d) => option(d.to, who(d.to) + ' · 欠 ' + num(d.amount))).join(''),
          ) + setting(field('repay-amount', '还款金额'), button('repay', '确认还款', 'net-btn')),
        )
    }
    return (
      (html ? '<div class="funds-layout">' + html + '</div>' : '') +
      panel(
        '全桌资金',
        stats(s.people) +
          '<p>实际盈亏 = 余额 + 借出未收 − 真人借入 − 系统借入 − 初始积分。未结算底池暂未计入。</p>' +
          button('report', '借贷明细与历史排行', 'net-btn'),
      )
    )
  }
  function open(page) {
    if (page === 'funds' && s.phase === 'finished') page = 'report'
    tab = page
    if (page === 'report') {
      selectedReport = null
      network.send({ type: 'report' })
    }
    draw()
    if (!modal.open) modal.showModal()
  }
  function close() {
    tab = null
    modal.close()
  }
  function previewLimit() {
    const limit = $('#stake-limit').valueAsNumber
    $('#blind-limit').textContent = validStakeLimit(limit) ? `闷注上限 ${num(limit / 2)} 分` : '明注上限无效'
  }
  function draw(preserve = false) {
    const titles = {
      join: '联机入桌',
      desk: '牌桌设置',
      profile: '用户名与生肖',
      funds: '全桌资金',
      report: '战绩与借贷',
    }
    const joining = tab === 'join'
    const picking = (joining && hello) || tab === 'profile'
    const scrollTop = preserve ? modal.querySelector('.dialog-content').scrollTop : 0
    const old = preserve ? [...modal.querySelectorAll('input, select')].map((el) => [el.id, el.value]) : []
    const expanded = preserve
      ? [...modal.querySelectorAll('details[open]')].map((el) => el.querySelector('summary').textContent)
      : []
    const scrolls = preserve ? [...modal.querySelectorAll('.net-scroll')].map((el) => el.scrollLeft) : []
    const focus = document.activeElement?.id
    const warning = preserve ? $('#net-warn')?.textContent : ''
    let body
    if (joining) {
      const selected = preserve ? modal.querySelector('[aria-pressed="true"]') : null
      body = hello
        ? profile(
            hello.name,
            selected ? Number(selected.dataset.id) : (hello.animal ?? prefs.hero),
            hello.taken,
            true,
          )
        : '<p id="connecting">正在连接牌桌…</p>' + (stopped ? button('retry', '重新连接', 'net-btn') : '')
    }
    if (tab === 'desk') body = desk()
    if (tab === 'funds') body = funds()
    if (tab === 'report')
      body = selectedReport ? detail(selectedReport, s.phase === 'finished') : '<p>正在读取记录…</p>'
    if (tab === 'profile')
      body = profile(
        mine().name,
        mine().id,
        s.people.filter((p) => p.online && p.playerId !== s.me).map((p) => p.id),
        false,
      )
    const begin = tab === 'desk' && host() && ['lobby', 'finished'].includes(s.phase)
    const actions =
      (begin ? button('begin', '开启本场', 'confirm') : '') +
      (joining ? button('solo', '单机游玩', 'solo-link') : '') +
      (picking ? button(joining ? 'join' : 'save-profile', joining ? '进入牌桌' : '保存身份', 'confirm') : '')
    modal.classList.toggle('wide', ['desk', 'funds', 'report'].includes(tab))
    modal.classList.toggle('has-preview', !!picking)
    modal.dataset.page = tab
    modal.setAttribute('aria-label', titles[tab])
    refreshDialog(
      modal,
      `<div class="dialog-box"><div class="dialog-title">${titles[tab]}${joining ? '' : '<small id="net-clock"></small>' + button('close', icon('close'))}</div>
      <div role="status" id="net-warn"></div><div class="dialog-content">${body}</div>
      ${actions ? '<div class="dialog-actions">' + actions + '</div>' : ''}</div>`,
      preserve,
    )
    modal.querySelector('[data-net="close"]')?.setAttribute('aria-label', '关闭')
    if (picking)
      previewAnimal(modal, preview, Number(modal.querySelector('[aria-pressed="true"]').dataset.id))
    for (const [id, value] of old) {
      const el = document.getElementById(id)
      if (
        el &&
        el !== document.activeElement &&
        (el.tagName !== 'SELECT' || Array.from(el.options).some((o) => o.value === value))
      )
        el.value = value
    }
    if ($('#stake-limit')) previewLimit()
    if (expanded.length)
      for (const el of modal.querySelectorAll('details'))
        el.open = expanded.includes(el.querySelector('summary').textContent)
    if (preserve)
      modal.querySelectorAll('.net-scroll').forEach((el, i) => {
        el.scrollLeft = scrolls[i] ?? 0
      })
    $('#net-warn').textContent = warning || ''
    clock()
    modal.querySelector('.dialog-content').scrollTop = scrollTop
    if (preserve && focus) modal.querySelector('#' + CSS.escape(focus))?.focus({ preventScroll: true })
    if (preserve) fitDialog?.()
  }
  modal.addEventListener('cancel', (e) => {
    if (tab === 'join') e.preventDefault()
    else tab = null
  })
  modal.addEventListener('change', (e) => {
    if (e.target.id === 'archive') network.send({ type: 'report', archive: Number(e.target.value) })
  })
  modal.addEventListener('input', (e) => {
    if (e.target.id === 'stake-limit') previewLimit()
  })
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'nickname') modal.querySelector('.confirm').click()
  })
  root.addEventListener('click', (e) => {
    if (e.target === modal && tab !== 'join') return close()
    const b = e.target.closest('[data-net]')
    if (!b || b.disabled) return
    const { net: action, id } = b.dataset
    const value = (key) => $('#' + key).valueAsNumber
    if (['desk', 'profile', 'funds', 'report'].includes(action)) return open(action)
    switch (action) {
      case 'close':
        return close()
      case 'retry':
        return location.reload()
      case 'solo':
        location.search = '?solo'
        return
      case 'animal':
        for (const el of modal.querySelectorAll('[data-net="animal"]'))
          el.setAttribute('aria-pressed', el === b)
        previewAnimal(modal, preview, Number(id))
        return
      case 'join':
      case 'save-profile': {
        const data = {
          name: $('#nickname').value.trim(),
          animal: Number(modal.querySelector('[aria-pressed="true"]').dataset.id),
        }
        if (action === 'join') network.send({ type: 'join', ...data })
        else submit('profile', data, close)
        return
      }
      case 'begin':
      case 'stakeLimit': {
        if (!$('#stake-limit').reportValidity()) return
        const data = { stakeLimit: value('stake-limit') }
        if (action === 'begin') Object.assign(data, { initial: value('initial'), bots: value('bots') })
        return submit(action, data, close)
      }
      case 'bots':
        return submit('bots', { bots: value('bots') }, close)
      case 'natural':
      case 'rate':
        if (action === 'rate' && !$('#rate').reportValidity()) return
        return submit('rate', { rate: action === 'natural' ? null : value('rate') }, close)
      case 'deal':
        return submit('deal', {}, close)
      case 'leave':
        if (confirm('确认离桌？本局将自动弃牌，积分和借贷记录保留。')) submit('leave', {}, close)
        return
      case 'finish':
      case 'reset': {
        const question =
          action === 'finish'
            ? '结束本场并保存最终排行？所有欠款将清空。'
            : '保存历史、清空全部欠款并恢复每人初始积分？'
        if (confirm(question)) submit(action, { confirm: true }, close)
        return
      }
      case 'yes':
      case 'no':
        return submit('answer', { requestId: Number(id), accept: action === 'yes' })
      case 'borrow':
        return submit('borrow', { to: $('#lender').value, amount: value('amount') })
      case 'system':
        return submit('system', { amount: value('amount') }, close)
      case 'cancel':
        return submit('cancel', {}, close)
      case 'repay':
        return submit('repay', { to: $('#creditor').value, amount: value('repay-amount') }, close)
      case 'motion':
        prefs.motion = !prefs.motion
        save()
        update(s, s)
        draw(true)
        return
    }
  })
  open('join')
  return {
    open,
    submit,
    interact(clip) {
      if (disconnected || interaction.disabled || !clips.includes(clip)) return
      network.send({ type: 'interaction', handId: s.handId, round: s.game.round, clip })
    },
    get looking() {
      return network.looking
    },
    get state() {
      return s
    },
    get paused() {
      return disconnected || modal.open
    },
  }
}

export function waitingGame(s) {
  const players = s.roster.length
    ? s.roster
    : s.people.filter((p) => p.online && s.seats.includes(p.playerId))
  return {
    waiting: true,
    players,
    seat: players.findIndex((p) => p.playerId === s.me),
    winners: [],
    dealer: players.findIndex((p) => p.playerId === s.dealer),
    turn: -1,
    pot: 0,
    stake: ANTE,
    log: [],
  }
}
export function intermission(s) {
  if (s.phase === 'finished')
    return (
      button('report', '最终排行', 'action next') +
      (s.host === s.me ? button('desk', '新的一场', 'action look') : '')
    )
  if (s.phase === 'lobby')
    return s.host === s.me
      ? button('desk', '开启本场', 'action next')
      : '<div class="summary">等待房主开场</div>'
  const end = s.game?.log.at(-1)
  const winner = end ? label(s.game.players[end.winners[0]]) + ' 赢得 ' + num(end.amount) : ''
  const bonus = end?.bonus ? `<small>闷牌${end.bonus.type} · 另收 ${num(end.bonus.total)}</small>` : ''
  const ready = s.roster.length >= 2
  const low = s.people.find((p) => p.playerId === s.me).bank < ANTE
  const title = low
    ? '余额不足底注'
    : !ready
      ? '等待玩家入座'
      : !s.seats.includes(s.me)
        ? '旁观中'
        : '等待发牌'
  const action = low
    ? button('funds', '借款', 'action next')
    : ready && s.dealer === s.me
      ? button('deal', '发牌', 'action next')
      : button('desk', '牌桌设置', 'action look')
  return (
    `<div class="summary">${winner || title}${bonus || (winner ? '<small>' + title + '</small>' : '')}</div>` +
    action
  )
}
