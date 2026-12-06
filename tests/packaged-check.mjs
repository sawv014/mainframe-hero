// Serves the packaged folder from a *subdirectory* and drives it in a real
// browser — the way it will behave once uploaded to a host.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const ROOT = path.resolve('C:/Users/Lenovo/Pictures')
const SITE = '/mainframe-upload'
const PORT = 8099

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0])
  const cleanPath = urlPath.endsWith('/') ? `${urlPath}index.html` : urlPath
  const filePath = path.resolve(ROOT, '.' + cleanPath)
  if (path.relative(ROOT, filePath).startsWith('..')) {
    res.writeHead(403).end()
    return
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('404')
      return
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] ?? 'application/octet-stream' })
    res.end(data)
  })
})

await new Promise((r) => server.listen(PORT, r))

const findings = []
const flag = (area, message, detail) => findings.push({ area, message, detail })

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()

const failed = []
page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`))
page.on('response', (r) => {
  if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`)
})
const consoleErrors = []
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))

await page.goto(`http://localhost:${PORT}${SITE}/`, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(6000)

const state = await page.evaluate(() => {
  const v = document.querySelector('video')
  const css = getComputedStyle(document.querySelector('main button'))
  return {
    title: document.title,
    h1Exists: !!document.querySelector('header span'),
    text: document.querySelector('main p')?.innerText ?? '',
    pillRadius: css.borderRadius,
    videoReady: v?.readyState,
    videoDuration: v?.duration,
    bodyFont: getComputedStyle(document.body).fontFamily,
    scripts: [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')),
    styles: [...document.querySelectorAll('link[rel=stylesheet]')].map((s) => s.getAttribute('href')),
  }
})

if (!state.text.includes('what are we building?')) flag('content', '打包后文案未渲染', state)
if (state.pillRadius !== '9999px') flag('style', '打包后 Tailwind 样式未生效', state)
if (!(state.videoDuration > 0)) flag('video', '打包后视频未加载', state)
if (!state.bodyFont.includes('HelveticaNowDisplayW01-Rg')) flag('font', '打包后字体变量异常', state)
if (consoleErrors.length) flag('console', '控制台报错', consoleErrors)
const localFailures = failed.filter((f) => f.includes('localhost'))
if (localFailures.length) flag('assets', '本地资源 404 / 加载失败', localFailures)

// absolute paths would break under a subdirectory
const absolute = [...state.scripts, ...state.styles].filter((s) => s && s.startsWith('/'))
if (absolute.length) flag('assets', '仍存在根路径引用，子目录部署会 404', absolute)

// smoke test the interactions on the packaged build
await page.mouse.move(200, 500)
for (let x = 220; x < 1300; x += 60) await page.mouse.move(x, 500)
await page.waitForTimeout(600)
const scrubbed = await page.evaluate(() => document.querySelector('video').currentTime)
if (scrubbed <= 0.05) flag('video', '打包版鼠标擦洗无效', { scrubbed })

await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
await page.getByRole('button', { name: /Reach us/ }).click()
await page.waitForTimeout(150)
const clip = await page.evaluate(() => navigator.clipboard.readText())
if (clip !== 'hello@mainframe.co') flag('copy', '打包版复制失败', { clip })

await page.screenshot({ path: 'C:/Users/Lenovo/Pictures/mainframe/shots/packaged-check.png' })

// mobile menu on the packaged build
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const mpage = await mctx.newPage()
await mpage.goto(`http://localhost:${PORT}${SITE}/`, { waitUntil: 'domcontentloaded' })
await mpage.waitForTimeout(5000)
await mpage.getByRole('button', { name: /Open menu/ }).click()
await mpage.waitForTimeout(500)
const menuOk = await mpage.evaluate(() => {
  const el = document.querySelector('[aria-hidden]')
  return getComputedStyle(el).opacity === '1' && getComputedStyle(el).pointerEvents === 'auto'
})
if (!menuOk) flag('menu', '打包版菜单位于不可用状态', {})
await mpage.screenshot({ path: 'C:/Users/Lenovo/Pictures/mainframe/shots/packaged-mobile.png' })

await browser.close()
server.close()

console.log(JSON.stringify({ url: `http://localhost:${PORT}${SITE}/`, total: findings.length, findings, state, scrubbed, clip }, null, 2))
