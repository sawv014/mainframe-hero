# Mainframe® — hero landing page

Full-screen hero for a creative agency, built with React + TypeScript + Vite + Tailwind CSS.
No UI libraries: the layout, typewriter, and mouse-scrubbed video are all hand-rolled.

![Desktop](shots/preview-desktop.png)

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production bundle into dist/
npm run preview  # serve the production build
```

## Structure

```
index.html          fonts, favicon, #root
src/main.tsx        entry
src/index.css       Tailwind layers, --font-heading / --font-body, blink keyframes
src/App.tsx         page, useTypewriter, useMouseScrub
tailwind.config.js  content globs (index.html + src/**/*.{ts,tsx})
```

## How the pieces work

**Scroll-free video scrub** — the `<video>` is fixed behind everything at `z-0`, muted and paused.
A `mousemove` listener on `window` diffs the pointer's X against the previous X:

```
targetTime += (delta / window.innerWidth) * 0.8 * video.duration
```

`targetTime` is clamped to `[0, duration]`. Writes to `video.currentTime` are serialised: while a
seek is in flight the newest target is parked in `queuedTarget`, and the `seeked` event fires the
next one. That keeps a fast mouse from flooding the media element with seeks.

**Typewriter** — `useTypewriter(text, 38, 600)` waits 600ms, then reveals one character every 38ms.
It returns `{ displayed, done }`; the blinking cursor is only rendered while `done` is false.

**Pill buttons** — they fade in at 400ms on their own timer, so they never wait for the typing to
finish. The outline pill copies `hello@mainframe.co` via `navigator.clipboard.writeText()`.

**短视口适配** — 文案字号与间距放在 `--hero-*` 变量里，`@media (max-height: 560px)`（横屏手机、扁窗口）
时整体压缩，保证内容不会钻到固定导航栏下面。菜单的 `--menu-top-safe` / `--menu-gap` 同理，配合
`margin:auto` + `overflow-y:auto`，菜单比视口高时可滚动而不是被裁掉。

**可访问性** — 关闭状态的菜单用 `inert` 移出 Tab 序；菜单打开时 `<main>` 置为 `inert` 并声明
`role="dialog" aria-modal="true"`；Esc 关闭菜单。

## 测试

```bash
npm run dev                 # 另开一个终端保持运行
node tests/viewport-audit.mjs    # 16 个视口布局/交互审计 -> shots/test-report.json + 截图
node tests/keyboard-a11y.mjs     # 键盘与无障碍审计 -> shots/kbd-report.json
```

`viewport-audit.mjs` 覆盖 1920×1080 → 320×568，含 1366/1280/1024、768/820/834 平板、四种手机与两种横屏。
每个尺寸都检查：横向溢出、导航重叠、文案与导航栏遮挡、按钮越界、视频是否解码、字体是否加载、
控制台报错，并实际点击复制、触发 hover、拖拽擦洗视频、开关汉堡菜单。`playwright` 只是测试依赖，
用系统已装的 Edge（`channel: 'msedge'`），不需要额外下载浏览器。

## Notes for this machine

Two things that are environment-specific rather than design choices:

1. **`rollup` is aliased to `@rollup/wasm-node` in `package.json`.** A Windows Application Control
   policy on this PC blocks the native `rollup.win32-x64-msvc.node` binary, which made Vite fail at
   startup (`ERR_DLOPEN_FAILED`). The WebAssembly build is functionally identical, just a little
   slower. On an unrestricted machine you can drop that line and run `npm install` again.
2. **The background video is HEVC (H.265), 1920px, 4.04s.** It plays here with hardware decoding,
   but browsers without HEVC support (some Chrome builds, most Linux/Android setups, headless
   Chromium with `--disable-gpu`) show a black frame. If you need universal playback, transcode the
   source to H.264/AAC at the same URL.

`shots/` 是首屏参考图，`shots/test/` 是各视口审计截图（运行测试时生成，已 git 忽略）。
