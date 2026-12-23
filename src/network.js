import { fullyShown, legal } from './game.js'

// A single authenticated socket owns the controllable seat. Never replay an
// uncertain action after a disconnect. The committed snapshot is authoritative.
export function connectTable({ receive, status }) {
  let ws,
    retry,
    stopped = false,
    attempt = 0,
    joined = false,
    pending = null,
    deferredCall,
    state
  // Independent look requests may be in flight together. An omitted index opens the rest.
  const looks = new Map()
  function clearLooks() {
    looks.clear()
    deferredCall = null
  }
  const looking = () => looks.size > 0 && !state.game.players[state.game.seat].seen
  const send = (message) => {
    if (ws?.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(message))
    return true
  }
  function reconnect() {
    pending = null
    clearLooks()
    status('断线重连中…')
    retry = setTimeout(open, Math.min(10000, 800 * 2 ** attempt++))
  }
  async function open() {
    try {
      const res = await fetch('/api/guest', { method: 'POST' })
      if (!res.ok) throw Error()
      if (stopped) return
      ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/table')
    } catch {
      return reconnect()
    }
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data)
      if (msg.type === 'hello') {
        attempt = 0
        let resume = joined
        try {
          resume ||= sessionStorage.getItem('zjh.joined') === '1'
        } catch {}
        if (resume && msg.name) {
          send({ type: 'join', resume: true })
          msg.resuming = true
        }
      }
      if (msg.type === 'state') {
        const g = msg.game
        const me = g?.players[g.seat]
        if (msg.handId !== state?.handId || !me || me.out || g.winners.length) clearLooks()
        state = msg
        for (const index of looks.keys())
          if (index === undefined ? fullyShown(me.hand) : me.hand?.[index] != null) looks.delete(index)
        // A quick follow-up call must wait for the first private face and its new price.
        if (deferredCall && me.seen) {
          const { round, stake } = deferredCall
          deferredCall = null
          if (g.turn === g.seat && g.round === round && g.stake === stake && legal(g).call)
            submit('act', { kind: 'call' })
        }
        joined = true
        try {
          sessionStorage.setItem('zjh.joined', '1')
        } catch {}
      }
      if (msg.type === 'error' || msg.type === 'ok') {
        if (msg.type === 'error') {
          for (const [index, op] of looks) if (op === msg.op) looks.delete(index)
          if (!looks.size) deferredCall = null
        }
        if (pending && pending.op === msg.op) {
          const callback = pending.done
          pending = null
          if (msg.type === 'ok') callback?.()
        }
      }
      receive(msg)
    }
    ws.onclose = (e) => {
      if (e.code === 4001 || e.code === 4002) {
        stopped = true
        try {
          sessionStorage.removeItem('zjh.joined')
        } catch {}
        status(e.code === 4001 ? '此身份已在另一窗口入桌' : '已离桌', true)
      } else if (!stopped) reconnect()
    }
  }
  open()
  window.addEventListener('pagehide', () => {
    stopped = true
    clearTimeout(retry)
    ws?.close()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  function submit(type, data = {}, done) {
    if (!state) return
    const reveal = type === 'act' && data.kind === 'look'
    if (reveal) {
      if (looks.has(data.value) || looks.has(undefined)) return
      const hand = state.game.players[state.game.seat].hand
      if (data.value === undefined && [0, 1, 2].every((i) => hand?.[i] != null || looks.has(i))) return
    } else {
      if (pending || deferredCall) return
      if (type === 'act' && looking() && data.kind === 'call') {
        const { round, stake } = state.game
        deferredCall = { round, stake }
        return
      }
    }
    const op = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('_')
    if (!send({ type, ...data, op, version: state.version, handId: state.handId })) return
    if (reveal) looks.set(data.value, op)
    else pending = { op, done }
  }
  return {
    send,
    submit,
    get looking() {
      return looking()
    },
  }
}
