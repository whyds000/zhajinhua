// A single authenticated socket owns the controllable seat. Never replay an
// uncertain action after a disconnect. The committed snapshot is authoritative.
export function connectTable({ receive, status }) {
  let ws,
    retry,
    stopped = false,
    attempt = 0,
    joined = false,
    pending = null,
    state
  const send = (message) => {
    if (ws?.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(message))
    return true
  }
  function reconnect() {
    pending = null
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
        state = msg
        joined = true
        try {
          sessionStorage.setItem('zjh.joined', '1')
        } catch {}
      }
      if (msg.type === 'error' || msg.type === 'ok') {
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
  return {
    send,
    submit(type, data = {}, done) {
      if (pending || !state) return
      const op = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('_')
      if (send({ type, ...data, op, version: state.version, handId: state.handId })) pending = { op, done }
    },
  }
}
