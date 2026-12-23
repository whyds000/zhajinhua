import { WebSocketServer, WebSocket } from 'ws'
import { database } from './database.js'
import { clips } from '../src/interactions.js'
import {
  RuleError,
  join,
  command,
  disconnect,
  recover,
  tick,
  view,
  report,
  nextDeadline,
} from './table.js'

const cookie = (req) => req.headers.cookie?.match(/(?:^|;\s*)zjh=([a-f0-9]{64})(?:;|$)/)?.[1]
const send = (ws, msg) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
}

export function attachTable(http, { path = '.data/table.sqlite' } = {}) {
  const db = database(path)
  let state = db.load(),
    actionVersion = state.version,
    timer,
    closing = false
  const sockets = new Map()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32768 })
  function commit(edit, id, op, looking = false) {
    const draft = structuredClone(state)
    const archive = edit(draft)
    const privateLook = looking && draft.game.log.length === state.game.log.length
    draft.revision = (state.revision ?? state.version) + 1
    if (!privateLook) draft.version++
    db.save(draft, id, op, archive)
    state = draft
    // Only another seat's look may be crossed by an already-sent turn action.
    if (!looking || (!privateLook && state.game.players[state.game.turn].playerId === id))
      actionVersion = state.version
    schedule()
    return privateLook
  }
  const snapshot = (id) => view(state, id, Date.now())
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
    if (!id) return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => connect(ws, id))
  })
  function connect(ws, id) {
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
        if (data.type === 'interaction') {
          const g = state.game
          if (
            state.phase !== 'playing' ||
            data.handId !== state.handId ||
            data.round !== g.round ||
            g.players[g.turn].playerId !== id ||
            !clips.includes(data.clip)
          )
            throw new RuleError('仅限本人行动时发送桌面互动')
          const event = { type: 'interaction', handId: state.handId, seat: g.turn, clip: data.clip }
          for (const peer of sockets.values()) send(peer, event)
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
        const looking = data.type === 'act' && data.kind === 'look'
        const minimum = looking ? 0 : data.type === 'act' ? actionVersion : state.version
        if (
          data.handId !== state.handId ||
          !Number.isSafeInteger(data.version) ||
          data.version < minimum ||
          data.version > state.version
        )
          throw new RuleError('牌桌有更新，请确认后重试')
        const privateLook = commit((s) => command(s, id, data, now), id, data.op, looking)
        send(ws, { type: 'ok', op: data.op })
        if (privateLook) return send(ws, snapshot(id))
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
      if (req.method !== 'POST') {
        res.writeHead(405, { Allow: 'POST' }).end()
        return
      }
      if (!db.identify(cookie(req))) {
        const https =
          req.headers.origin?.startsWith('https://') || req.headers['x-forwarded-proto']?.split(',')[0] === 'https'
        const token = db.register()
        res.setHeader(
          'Set-Cookie',
          'zjh=' + token + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Strict' + (https ? '; Secure' : ''),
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
