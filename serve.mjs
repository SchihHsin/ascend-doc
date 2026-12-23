import http from 'http'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'fs'
import path from 'path'

const ROOT = fileURLToPath(new URL('./.vitepress/dist-static/', import.meta.url))
const searchData = execFileSync('python3', [fileURLToPath(new URL('./search-excerpts.py', import.meta.url))], {maxBuffer: 8 << 20})
const PORT = 5301
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
}

// Injected into every HTML <head>（带版本号，避免浏览器缓存旧 CSS/JS）
function headInject() {
  const cssM = fs.statSync(path.join(ROOT, 'ascend-theme.css')).mtimeMs
  const jsM = fs.statSync(path.join(ROOT, 'ascend-sidebar-search.js')).mtimeMs
  const v = Math.max(cssM, jsM, ...['search.js', 'search.css', 'docs-search-worker.js'].map(name =>
    fs.statSync(path.join(ROOT, 'navigation', name)).mtimeMs)).toString(36)
  return '<script>document.documentElement.classList.add("ascend-nav-split");</script>' +
    '<link rel="stylesheet" href="/ascend-theme.css?v=' + v + '">' +
    '<link rel="stylesheet" href="/navigation/search.css?v=' + v + '">' +
    '<script defer src="/navigation/search.js?v=' + v + '"></script>' +
    '<script defer src="/ascend-sidebar-search.js?v=' + v + '"></script>'
}

// 顶部导航：按首页卡片分类（链接到首页对应卡片的锚点）
const NAV_OLD_ITEMS = [
  { text: '首页', link: '/' },
  { text: 'AscendC算子开发指南', link: '/guide/入门教程/Ascend-C概述与学习路径' },
  { text: 'Ascend C API', link: '/api/README' },
]
const NAV_NEW_ITEMS = [
  { text: '首页', link: '/' },
  { text: '算子库', link: '/#cat-ops' },
  { text: '通信库', link: '/#cat-comm' },
  { text: '图引擎', link: '/#cat-graph' },
  { text: '算子编程', link: '/#cat-programming' },
  { text: '运行时', link: '/#cat-runtime' },
  { text: '调试与分析工具', link: '/#cat-tools' },
  { text: '参考', link: '/#cat-reference' },
]
function escapeForSiteData(obj) {
  return JSON.stringify(obj).replace(/"/g, '\\"')
}
const OLD_NAV = escapeForSiteData(NAV_OLD_ITEMS)
const NEW_NAV = escapeForSiteData(NAV_NEW_ITEMS)
function patchNav(html) {
  return html.replace(OLD_NAV, NEW_NAV)
}

// Patch VP_SITE_DATA to add logo
function patchSiteData(html) {
  return html.replace(
    'themeConfig\\":{\\"nav\\"',
    'themeConfig\\":{\\"logo\\":\\"/CANNlogo.png\\",\\"nav\\"'
  )
}

function serveHtml(filePath, res) {
  let html = fs.readFileSync(filePath, 'utf-8')
  // 独立设计说明页：不注入站点主题，保持自包含样式
  if (path.basename(filePath) === 'docs-layout-spec.html') {
    res.setHeader('Content-Type', MIME['.html'])
    res.setHeader('Cache-Control', 'no-store')
    res.end(html)
    return
  }
  // 顶部导航分类
  html = patchNav(html)
  // inject into <head>
  html = html.replace('</head>', headInject() + '</head>')
  // patch logo into VP_SITE_DATA
  html = patchSiteData(html)
  res.setHeader('Content-Type', MIME['.html'])
  res.setHeader('Cache-Control', 'no-store')
  res.end(html)
}

http.createServer((req, res) => {
  let url = req.url.split('?')[0]
  if (url === '/navigation/search-data.json') {
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' })
    return res.end(searchData)
  }
  let decoded
  try { decoded = decodeURIComponent(url) } catch { decoded = url }

  let file = path.join(ROOT, decoded)

  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const html = file.endsWith('.html') ? file : file + '.html'
    file = fs.existsSync(html) ? html : path.join(ROOT, 'index.html')
  }

  const ext = path.extname(file)

  if (ext === '.html') {
    try { serveHtml(file, res) } catch { res.writeHead(404); res.end('Not found') }
    return
  }

  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-store')  // 避免浏览器缓存旧的 patched JS/CSS
  fs.createReadStream(file).pipe(res).on('error', () => {
    res.writeHead(404); res.end('Not found')
  })
}).listen(PORT, () => console.log('Themed: http://localhost:' + PORT))
