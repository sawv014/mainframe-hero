import { chromium } from 'playwright'
import fs from 'node:fs'

const SHOTS = 'C:/Users/Lenovo/Pictures/mainframe/shots/test'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const findings = []
const flag = (severity, area, message, detail) => findings.push({ severity, area, message, detail })

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(5200)

const active = () =>
  page.evaluate(() => {
    const el = document.activeElement
    return {
      tag: el.tagName,
      text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
      visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
      inOverlay: !!el.closest('[aria-hidden]'),
      inMain: !!el.closest('main'),
      inert: el.closest('[inert]') !== null,
    }
  })

// --- tab order while the menu is closed ---
const closedTabs = []
for (let i = 0; i < 8; i++) {
  await page.keyboard.press('Tab')
  closedTabs.push(await active())
}
const leaked = closedTabs.filter((t) => t.inOverlay)
if (leaked.length) {
  flag('high', 'a11y', '菜单关闭时键盘仍可聚焦遮罩内链接', leaked)
}
const inertState = await page.evaluate(() => document.querySelector('[aria-hidden]').inert)
if (inertState !== true) flag('high', 'a11y', '关闭状态下遮罩未设置 inert', { inert: inertState })

await page.screenshot({ path: `${SHOTS}/kbd-focus-closed.png` })

// --- open the menu, check tab reaches the links ---
await page.getByRole('button', { name: /Open menu/ }).click()
await page.waitForTimeout(400)
const openInert = await page.evaluate(() => document.querySelector('[aria-hidden]').inert)
if (openInert !== false) flag('high', 'a11y', '打开状态下遮罩仍是 inert', { inert: openInert })

await page.evaluate(() => document.activeElement.blur())
const openTabs = []
for (let i = 0; i < 8; i++) {
  await page.keyboard.press('Tab')
  openTabs.push(await active())
}
const menuReachable = openTabs.filter((t) => t.inOverlay && ['Labs', 'Studio', 'Openings', 'Shop'].includes(t.text))
if (menuReachable.length < 3) flag('medium', 'a11y', '菜单打开后 Tab 无法正常遍历链接', openTabs)
const behindGlass = openTabs.filter((t) => t.inMain)
if (behindGlass.length) flag('high', 'a11y', '菜单打开时 Tab 仍能聚焦遮罩后方的页面内容', behindGlass)

// --- focus ring present on a pill (real keyboard focus) ---
await page.locator('header button').click()
await page.waitForTimeout(400)
await page.evaluate(() => document.activeElement.blur())
let ring = null
for (let i = 0; i < 10 && !ring; i++) {
  await page.keyboard.press('Tab')
  ring = await page.evaluate(() => {
    const el = document.activeElement
    if (!(el instanceof HTMLButtonElement) || !el.closest('main')) return null
    const cs = getComputedStyle(el)
    return {
      text: el.innerText.slice(0, 20),
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
      outlineColor: cs.outlineColor,
      boxShadow: cs.boxShadow,
    }
  })
}
if (!ring) {
  flag('medium', 'a11y', 'Tab 无法聚焦到主行动按钮', {})
} else if (!ring.focusVisible || ring.outlineStyle === 'none' || parseFloat(ring.outlineWidth) === 0) {
  flag('medium', 'a11y', '按钮键盘聚焦时没有可见的焦点环', ring)
}

const isOpen = () =>
  page.evaluate(() => getComputedStyle(document.querySelector('[aria-hidden]')).pointerEvents === 'auto')

const ensureOpen = async () => {
  if (!(await isOpen())) {
    await page.getByRole('button', { name: /Open menu/ }).click()
    await page.waitForTimeout(400)
  }
}
const ensureClosed = async () => {
  if (await isOpen()) {
    await page.locator('header button').click()
    await page.waitForTimeout(450)
  }
}

// --- hamburger is above the overlay and can close it ---
await ensureOpen()
const burgerClickable = await page.evaluate(() => {
  const btn = document.querySelector('header button')
  const r = btn.getBoundingClientRect()
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return btn.contains(hit)
})
if (!burgerClickable) flag('high', 'menu', '汉堡按钮被遮罩挡住，无法关闭菜单', {})

// --- ESC should close the menu (expected convention for a full-screen nav) ---
await ensureOpen()
await page.keyboard.press('Escape')
await page.waitForTimeout(450)
const afterEsc = await page.evaluate(() => {
  const el = document.querySelector('[aria-hidden]')
  return { opacity: getComputedStyle(el).opacity, pe: getComputedStyle(el).pointerEvents }
})
if (afterEsc.opacity !== '0') flag('medium', 'menu', 'Esc 无法关闭菜单', afterEsc)

// --- double-toggle race: click hamburger twice quickly ---
await ensureClosed()
await page.getByRole('button', { name: /Open menu/ }).click()
await page.waitForTimeout(120)
await page.getByRole('button', { name: /Close menu/ }).click()
await page.waitForTimeout(500)
const afterDouble = await page.evaluate(() => {
  const el = document.querySelector('[aria-hidden]')
  return { opacity: getComputedStyle(el).opacity, pe: getComputedStyle(el).pointerEvents }
})
if (afterDouble.pe !== 'none') flag('medium', 'menu', '快速开关后状态未复位', afterDouble)

await browser.close()
const out = { total: findings.length, findings, closedTabs, openTabs, ring }
fs.writeFileSync('C:/Users/Lenovo/Pictures/mainframe/shots/kbd-report.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 2))
