import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const URL = 'http://localhost:5173/'
const SHOTS = 'C:/Users/Lenovo/Pictures/mainframe/shots/test'
fs.rmSync(SHOTS, { recursive: true, force: true })
fs.mkdirSync(SHOTS, { recursive: true })

const VIEWPORTS = [
  { label: '1920x1080', width: 1920, height: 1080, kind: 'desktop' },
  { label: '1600x900', width: 1600, height: 900, kind: 'desktop' },
  { label: '1440x900', width: 1440, height: 900, kind: 'desktop' },
  { label: '1366x768', width: 1366, height: 768, kind: 'desktop' },
  { label: '1280x720', width: 1280, height: 720, kind: 'desktop' },
  { label: '1024x768', width: 1024, height: 768, kind: 'desktop' },
  { label: '834x1112', width: 834, height: 1112, kind: 'tablet' },
  { label: '820x1180', width: 820, height: 1180, kind: 'tablet' },
  { label: '768x1024', width: 768, height: 1024, kind: 'tablet' },
  { label: '430x932', width: 430, height: 932, kind: 'mobile' },
  { label: '390x844', width: 390, height: 844, kind: 'mobile' },
  { label: '375x667', width: 375, height: 667, kind: 'mobile' },
  { label: '360x740', width: 360, height: 740, kind: 'mobile' },
  { label: '320x568', width: 320, height: 568, kind: 'mobile' },
  { label: '844x390-landscape', width: 844, height: 390, kind: 'landscape' },
  { label: '740x360-landscape', width: 740, height: 360, kind: 'landscape' },
]

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const findings = []

function flag(vp, severity, area, message, detail) {
  findings.push({ viewport: vp.label, severity, area, message, detail })
}

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    hasTouch: vp.kind !== 'desktop',
    isMobile: vp.kind === 'mobile',
  })
  const page = await ctx.newPage()
  const consoleErrors = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + String(e)))

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('video', { timeout: 20000 })
  await Promise.race([
    page.evaluate(() => document.fonts.ready),
    page.waitForTimeout(8000),
  ])
  await page.waitForTimeout(5200)

  const m = await page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const r = (el) => {
      const b = el.getBoundingClientRect()
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }
    }
    const header = q('header')
    const logo = header.children[0]
    const nav = q('header nav')
    const cta = q('header a[href^="mailto"]')
    const burger = q('header button')
    const main = q('main')
    const inner = main.querySelector('div')
    const label = inner.children[0]
    const para = main.querySelector('p')
    const pillWrap = para.nextElementSibling
    const pills = [...pillWrap.querySelectorAll('button')]
    const video = q('video')

    const vis = (el) => {
      const cs = getComputedStyle(el)
      const b = el.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0
    }

    return {
      docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      docOverflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      header: r(header),
      headerScrollW: header.scrollWidth,
      logo: r(logo),
      nav: { ...r(nav), visible: vis(nav) },
      cta: { ...r(cta), visible: vis(cta) },
      burger: { ...r(burger), visible: vis(burger) },
      main: r(main),
      inner: r(inner),
      label: { ...r(label), fontSize: getComputedStyle(label).fontSize, filter: getComputedStyle(label).filter },
      para: { ...r(para), text: para.innerText, fs: getComputedStyle(para).fontSize, minH: Math.round(parseFloat(getComputedStyle(para).minHeight)) },
      pillWrap: r(pillWrap),
      pills: pills.map((p) => ({ label: p.innerText.trim(), ...r(p) })),
      video: {
        readyState: video.readyState,
        duration: video.duration,
        currentTime: video.currentTime,
        objectPosition: getComputedStyle(video).objectPosition,
        rect: r(video),
      },
      fonts: {
        heading: document.fonts.check('16px "HelveticaNowDisplay-Medium"'),
        body: document.fonts.check('16px "HelveticaNowDisplayW01-Rg"'),
        bodyComputed: getComputedStyle(document.body).fontFamily,
        logoComputed: getComputedStyle(header.querySelector('span')).fontFamily,
      },
      vh: window.innerHeight,
      vw: window.innerWidth,
      dpr: window.devicePixelRatio,
    }
  })

  await page.screenshot({ path: path.join(SHOTS, `${vp.label}.png`) })

  // ---- layout assertions ----
  if (m.docOverflowX > 0) flag(vp, 'high', 'layout', `横向溢出 ${m.docOverflowX}px`, m)
  if (m.docOverflowY > 0) flag(vp, 'high', 'layout', `纵向溢出 ${m.docOverflowY}px`, { docOverflowY: m.docOverflowY })
  if (m.headerScrollW > m.vw) flag(vp, 'high', 'navbar', `header 内容宽 ${m.headerScrollW} > 视口 ${m.vw}`, m.header)

  if (m.nav.visible && m.cta.visible) {
    if (m.nav.right > m.cta.x + 1) flag(vp, 'high', 'navbar', 'nav 与 CTA 重叠', { nav: m.nav, cta: m.cta })
    if (m.logo.right > m.nav.x + 1) flag(vp, 'high', 'navbar', 'logo 与 nav 重叠', { logo: m.logo, nav: m.nav })
    const navCenter = (m.nav.x + m.nav.right) / 2
    const off = Math.round(navCenter - m.vw / 2)
    if (Math.abs(off) > 24) flag(vp, 'medium', 'navbar', `nav 视觉中心偏离页面中心 ${off}px`, { navCenter, pageCenter: m.vw / 2 })
  }
  if (m.nav.visible === m.burger.visible) {
    flag(vp, 'high', 'navbar', `nav/burger 可见性异常 nav=${m.nav.visible} burger=${m.burger.visible}`, {})
  }

  if (m.inner.y < m.header.bottom && m.kind !== 'landscape') {
    flag(vp, 'medium', 'hero', `内容顶部(y=${m.inner.y}) 高于导航底部(y=${m.header.bottom})`, { inner: m.inner, header: m.header })
  }
  if (m.inner.bottom > m.vh + 1) flag(vp, 'high', 'hero', `内容底部超出视口 ${m.inner.bottom - m.vh}px`, { inner: m.inner, vh: m.vh })
  if (m.inner.y < -1) flag(vp, 'high', 'hero', `内容顶部被裁切 ${-m.inner.y}px`, { inner: m.inner })

  if (m.para.h < m.para.minH - 1) flag(vp, 'low', 'hero', `typewriter 段落高 ${m.para.h} < min-height ${m.para.minH}`, m.para)
  if (!m.para.text.includes('what are we building?')) flag(vp, 'high', 'hero', 'typewriter 文本未打完', { text: m.para.text })

  const overflowPills = m.pills.filter((p) => p.right > m.vw + 1)
  if (overflowPills.length) flag(vp, 'high', 'pills', `按钮超出右边界`, overflowPills)
  const zeroPills = m.pills.filter((p) => p.h < 24)
  if (zeroPills.length) flag(vp, 'low', 'pills', `按钮高度过小`, zeroPills)

  if (m.video.readyState < 2 || !(m.video.duration > 0)) flag(vp, 'high', 'video', `视频未解码 readyState=${m.video.readyState}`, m.video)
  if (m.video.rect.w < m.vw - 1 || m.video.rect.h < m.vh - 1) flag(vp, 'medium', 'video', '视频未覆盖视口', m.video.rect)

  if (!m.fonts.heading) flag(vp, 'medium', 'fonts', 'HelveticaNowDisplay-Medium 未加载', {})
  if (!m.fonts.body) flag(vp, 'medium', 'fonts', 'HelveticaNowDisplayW01-Rg 未加载', {})
  if (consoleErrors.length) flag(vp, 'high', 'console', '控制台报错', consoleErrors)

  // ---- interaction: scrub ----
  if (vp.kind === 'desktop') {
    const before = await page.evaluate(() => document.querySelector('video').currentTime)
    const y = Math.round(vp.height * 0.55)
    await page.mouse.move(150, y)
    await page.waitForTimeout(60)
    for (let x = 170; x < vp.width - 100; x += 50) {
      await page.mouse.move(x, y)
      await page.waitForTimeout(14)
    }
    await page.waitForTimeout(600)
    const after = await page.evaluate(() => document.querySelector('video').currentTime)
    if (Math.abs(after - before) < 0.1) flag(vp, 'high', 'video', `鼠标拖动未推进视频 ${before} -> ${after}`, { before, after })
    if (after > m.video.duration + 0.01) flag(vp, 'high', 'video', `currentTime 越界 ${after} > ${m.video.duration}`, {})
    await page.screenshot({ path: path.join(SHOTS, `${vp.label}-scrubbed.png`) })
  }

  // ---- interaction: hamburger (mobile/tablet under md) ----
  if (m.burger.visible) {
    try {
      const barBefore = await page.evaluate(() => {
        const bars = [...document.querySelector('header button').children]
        return bars.map((b) => getComputedStyle(b).transform)
      })
      await page.getByRole('button', { name: /Open menu/ }).click()
      await page.waitForTimeout(450)
      await page.screenshot({ path: path.join(SHOTS, `${vp.label}-menu.png`) })
      const overlay = await page.evaluate(() => {
        const el = document.querySelector('[aria-hidden]')
        const header = document.querySelector('header')
        const hb = header.getBoundingClientRect()
        const r = el.getBoundingClientRect()
        const items = [...el.querySelectorAll('a')].map((a) => {
          const b = a.getBoundingClientRect()
          return {
            text: a.innerText.trim(),
            y: Math.round(b.y),
            bottom: Math.round(b.bottom),
            x: Math.round(b.x),
            right: Math.round(b.right),
            fs: getComputedStyle(a).fontSize,
          }
        })
        return {
          opacity: getComputedStyle(el).opacity,
          pe: getComputedStyle(el).pointerEvents,
          overflowY: getComputedStyle(el).overflowY,
          rect: { y: Math.round(r.y), h: Math.round(r.height) },
          headerBottom: Math.round(hb.bottom),
          items,
        }
      })
      const barAfter = await page.evaluate(() => {
        const bars = [...document.querySelector('header button').children]
        return bars.map((b) => getComputedStyle(b).transform)
      })
      if (overlay.opacity !== '1') flag(vp, 'high', 'menu', `菜单未淡入 opacity=${overlay.opacity}`, overlay)
      if (overlay.pe !== 'auto') flag(vp, 'high', 'menu', `菜单不可点击 pointerEvents=${overlay.pe}`, overlay)
      const clipped = overlay.items.filter((i) => i.bottom > vp.height + 1 || i.y < 0)
      if (clipped.length) flag(vp, 'high', 'menu', '菜单项超出视口被裁切', clipped)
      const underHeader = overlay.items.filter((i) => i.y < overlay.headerBottom)
      if (underHeader.length) {
        flag(vp, 'high', 'menu', `菜单项被固定导航遮挡（y < ${overlay.headerBottom}）`, underHeader)
      }
      const overX = overlay.items.filter((i) => i.right > vp.width + 1)
      if (overX.length) flag(vp, 'medium', 'menu', '菜单项横向溢出', overX)
      if (barBefore.join() === barAfter.join()) flag(vp, 'medium', 'menu', '汉堡图标未变形', { barBefore, barAfter })

      // close via link
      try {
        await page.getByRole('link', { name: 'Labs' }).click({ timeout: 4000 })
        await page.waitForTimeout(450)
        const closed = await page.evaluate(() => {
          const el = document.querySelector('[aria-hidden]')
          return { opacity: getComputedStyle(el).opacity, pe: getComputedStyle(el).pointerEvents }
        })
        if (closed.pe !== 'none' || closed.opacity !== '0') flag(vp, 'high', 'menu', '点击链接后菜单未关闭', closed)
      } catch (err) {
        flag(vp, 'high', 'menu', '菜单第一项无法点击（被遮挡）', String(err).split('\n')[0])
      }
    } catch (err) {
      flag(vp, 'high', 'menu', '菜单交互异常', String(err).split('\n')[0])
    }
  }

  // ---- interaction: copy ----
  // make sure the overlay is not swallowing the page
  const stillOpen = await page.evaluate(() => {
    const el = document.querySelector('[aria-hidden]')
    return getComputedStyle(el).pointerEvents === 'auto'
  })
  if (stillOpen) {
    await page.locator('header button').click()
    await page.waitForTimeout(500)
  }
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  try {
    const copyBtn = page.getByRole('button', { name: /Reach us/ })
    await copyBtn.click({ timeout: 5000 })
    await page.waitForTimeout(150)
    const clip = await page.evaluate(() => navigator.clipboard.readText())
    if (clip !== 'hello@mainframe.co') flag(vp, 'high', 'copy', `剪贴板内容错误 "${clip}"`, {})
  } catch (err) {
    flag(vp, 'high', 'copy', '复制按钮无法点击', String(err).split('\n')[0])
  }

  // ---- interaction: hover state on white pill ----
  if (vp.kind === 'desktop') {
    try {
      const first = page.getByRole('button', { name: 'Pitch us an idea' })
      const base = await first.evaluate((el) => getComputedStyle(el).backgroundColor)
      await first.hover()
      await page.waitForTimeout(320)
      const hov = await first.evaluate((el) => getComputedStyle(el).backgroundColor)
      if (base === hov) flag(vp, 'medium', 'pills', `hover 颜色未变化 ${base}`, { base, hov })
      await page.screenshot({ path: path.join(SHOTS, `${vp.label}-hover.png`) })
    } catch (err) {
      flag(vp, 'medium', 'pills', 'hover 测试失败', String(err).split('\n')[0])
    }
  }

  await ctx.close()
}

await browser.close()

const out = { total: findings.length, findings }
fs.writeFileSync('C:/Users/Lenovo/Pictures/mainframe/shots/test-report.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 2))
