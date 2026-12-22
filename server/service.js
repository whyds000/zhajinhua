import { WebSocketServer, WebSocket } from 'ws'
import { randomUUID } from 'node:crypto'
import { database } from './database.js'
import {
  RuleError,
  join,
  command,
  disconnect,
  recover,
  tick,
  view,
  seated,
  report,
  nextDeadline,
} from './table.js'

const cookie = (req) => req.headers.cookie?.match(/(?:^|;\s*)zjh=([a-f0-9]{64})(?:;|$)/)?.[1]
const sameOrigin = (req) =>
  ['https://', 'http://'].some((prefix) => req.headers.origin === prefix + req.headers.host)
const send = (ws, msg) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
}

export function attachTable(http, { path = '.data/table.sqlite', iceServers = [] } = {}) {
  const db = database(path)
  let state = db.load(),
    timer,
    closing = false
  const sockets = new Map()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32768 })
  function commit(edit, id, op) {
    const draft = structuredClone(state)
    const archive = edit(draft)
    draft.version++
    db.save(draft, id, op, archive)
    state = draft
    schedule()
  }
  function snapshot(id) {
    const data = view(state, id, Date.now())
    data.voiceIds = Object.fromEntries(data.seats.map((k) => [k, sockets.get(k)?.voiceId]))
    if (data.seats.includes(id)) data.iceServers = iceServers
    return data
  }
  function broadcast() {
    for (const [id, ws] of sockets) send(ws, snapshot(id))
  }
  function advance() {
    const now = Date.now()
    if (nextDeadline(state) > now) return
    do commit((s) => tick(s, now))
    while (nextDeadline(state) <= now)
    broadcast()
  }
  function schedule() {
    clearTimeout(timer)
    const due = nextDeadline(state)
    if (Number.isFinite(due))
      timer = setTimeout(
        () => {
          try {
            advance()
            schedule()
          } catch (error) {
            console.error(error)
            timer = setTimeout(schedule, 1000)
          }
        },
        Math.max(0, due - Date.now()),
      )
  }
  commit((s) => recover(s, Date.now()))
  advance()
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15000)
  http.on('upgrade', (req, socket, head) => {
    if (req.url !== '/table') return
    const id = db.identify(cookie(req))
    if (!id || !sameOrigin(req)) return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => connect(ws, id))
  })
  function connect(ws, id) {
    ws.voiceId = randomUUID()
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (closing || sockets.get(id) !== ws) return
      sockets.delete(id)
      commit((s) => disconnect(s, id, Date.now()))
      broadcast()
    })
    const p = state.people[id]
    const taken = () => state.order.filter((k) => k !== id).map((k) => state.people[k].id)
    send(ws, { type: 'hello', name: p?.name, animal: p?.id, taken: taken() })
    ws.on('message', (raw) => {
      let data
      try {
        data = JSON.parse(raw.toString())
        if (typeof data?.type !== 'string') return
        advance()
        const now = Date.now()
        if (data.type === 'join') {
          if (ws.joined) return
          commit((s) => join(s, id, data, now))
          const previous = sockets.get(id)
          sockets.set(id, ws)
          ws.joined = true
          previous?.close(4001, 'replaced')
          return broadcast()
        }
        if (sockets.get(id) !== ws) return
        if (data.type === 'voice') {
          const members = seated(state)
          if (
            id !== data.to &&
            members.includes(id) &&
            members.includes(data.to) &&
            sockets.get(data.to)?.voiceId === data.target
          )
            send(sockets.get(data.to), { type: 'voice', from: id, source: ws.voiceId, signal: data.signal })
          return
        }
        if (data.type === 'report') {
          const list = db.list()
          const key = data.archive ?? (state.phase === 'finished' ? list[0]?.id : 0)
          if (!Number.isSafeInteger(key)) return
          return send(ws, { type: 'report', list, key, report: key ? db.archive(key) : report(state, now) })
        }
        if (typeof data.op !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(data.op))
          throw new RuleError('无效的操作编号')
        if (db.seen(id, data.op)) {
          send(ws, { type: 'ok', op: data.op })
          return send(ws, snapshot(id))
        }
        if (data.version !== state.version || data.handId !== state.handId)
          throw new RuleError('牌桌有更新，请确认后重试')
        commit((s) => command(s, id, data, now), id, data.op)
        send(ws, { type: 'ok', op: data.op })
        if (data.type === 'leave') {
          sockets.delete(id)
          ws.close(4002, 'left')
        }
        broadcast()
      } catch (error) {
        if (!(error instanceof RuleError || error instanceof SyntaxError)) console.error(error)
        send(ws, {
          type: 'error',
          op: data?.op,
          taken: !ws.joined ? taken() : undefined,
          message: error instanceof RuleError ? error.message : '操作失败，请重试',
        })
        if (sockets.get(id) === ws) send(ws, snapshot(id))
      }
    })
  }
  return {
    guest(req, res) {
      if (req.method !== 'POST' || !sameOrigin(req)) {
        res.writeHead(403).end()
        return
      }
      if (!db.identify(cookie(req))) {
        const secure = req.headers.origin.startsWith('https://') ? '; Secure' : ''
        res.setHeader(
          'Set-Cookie',
          'zjh=' + db.register() + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Strict' + secure,
        )
      }
      res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
    },
    close() {
      closing = true
      clearTimeout(timer)
      clearInterval(heartbeat)
      for (const ws of wss.clients) ws.terminate()
      wss.close()
      db.close()
    },
  }
}
