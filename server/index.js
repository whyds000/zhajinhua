import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { extname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { attachTable } from './service.js'
import { clips, clipPath } from '../src/interactions.js'

const markOnline = (html) => html.replace('<head>', '<head><meta name="zjh-online" content="1">')
const audioPaths = new Set(clips.map(clipPath))
const audioTypes = { '.WAV': 'audio/wav', '.mp3': 'audio/mpeg' }
const types = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
}
function staticSite(req, res) {
  try {
    let file = decodeURIComponent(req.url.split('?')[0])
    if (file === '/') file = '/index.html'
    const audio = audioPaths.has(file)
    const type = (audio ? audioTypes : types)[extname(file)]
    if (type && (audio || /^\/(?:assets\/)?[\p{L}\d_-]+\.[a-z0-9]+$/u.test(file))) {
      const body = readFileSync('dist' + file)
      res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' })
      return res.end(file === '/index.html' ? markOnline(body.toString()) : body)
    }
  } catch {}
  res.writeHead(404).end('Not found')
}
export async function createApp({ dev = false, ...options } = {}) {
  const http = createServer((req, res) => {
    if (req.url === '/api/guest') return table.guest(req, res)
    if (vite) return vite.middlewares(req, res)
    staticSite(req, res)
  })
  const table = attachTable(http, options)
  const vite =
    dev &&
    (await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: { server: http } },
      plugins: [{ name: 'online-entry', transformIndexHtml: markOnline }],
    }))
  return {
    http,
    async close() {
      table.close()
      if (vite) await vite.close()
      http.close()
      http.closeAllConnections()
    },
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const dev = process.argv.includes('--dev')
  const host = process.env.HOST || (dev ? '127.0.0.1' : '0.0.0.0')
  const port = Number(process.env.PORT || (dev ? 5173 : 3333))
  if (!dev) readFileSync('dist/index.html')
  const app = await createApp({ dev, path: process.env.TABLE_DB })
  app.http.listen(port, host, () => {
    const url = (address) => 'http://' + address + ':' + app.http.address().port + '/'
    console.log('生肖炸金花已启动 ' + url(host === '0.0.0.0' ? '127.0.0.1' : host))
    if (host === '0.0.0.0') {
      for (const network of Object.values(networkInterfaces()).flat()) {
        if (network.family === 'IPv4' && !network.internal) console.log('局域网 ' + url(network.address))
      }
    }
  })
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close())
}
