import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The standalone build has no fetches, including when opened directly from file://.
const dir = 'dist'
const read = (path) => readFileSync(join(dir, path), 'utf8')
const legal = ['three', '@fontsource/ma-shan-zheng']
  .map((pkg) => readFileSync(join('node_modules', pkg, 'LICENSE'), 'utf8'))
  .join('\n\n')
const mime = { woff2: 'font/woff2', svg: 'image/svg+xml', webp: 'image/webp', glb: 'model/gltf-binary' }
const files = [...readdirSync(dir), ...readdirSync(join(dir, 'assets')).map((f) => 'assets/' + f)]
const resources = files
  .filter((f) => mime[f.split('.').at(-1)])
  .map((f) => {
    const body = readFileSync(join(dir, f)).toString('base64')
    return [f, 'data:' + mime[f.split('.').at(-1)] + ';base64,' + body]
  })
function embed(text) {
  for (const [path, url] of resources) {
    const ref = path.startsWith('assets/') ? './' + path.slice(7) : '../' + path
    text = text.replaceAll(ref, url).replaceAll('./' + path, url)
    // Imported assets can use new URL("<filename>.glb", import.meta.url) beside the JS.
    if (path.startsWith('assets/')) text = text.replaceAll('"' + path.slice(7) + '"', '"' + url + '"')
  }
  return text
}
let html = read('index.html')
const script = html.match(/<script [^>]*src="([^"]+[.]js)"[^>]*><[/]script>/)
const style = html.match(/<link rel="stylesheet" [^>]*href="([^"]+[.]css)"[^>]*>/)
if (!script || !style) throw Error('Expected a single Vite entry point and stylesheet')
const code = embed(read(script[1])).replaceAll('</script', '<\\/script')
if (!code.includes('data:model/gltf-binary;base64,')) throw Error('辰龙 GLB 未内嵌到离线单文件')
const css = embed(read(style[1]))
html = embed(html.replace(script[0], '').replace(style[0], '<!-- CSS -->'))
  .replace('<!-- CSS -->', () => '<style>' + css + '</style>')
  .replace('</body>', () => '<script type="module">' + code + '</script>\n</body>')
  .replace('</head>', () => '<!--\n' + legal + '\n-->\n</head>')
writeFileSync(join(dir, 'LICENSES.txt'), legal)
writeFileSync(join(dir, '生肖炸金花.html'), html)
console.log('已生成 dist/生肖炸金花.html')
