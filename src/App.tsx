import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const VIDEO_SRC =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260826_041744_63efcd78-bf7d-4039-99e2-2461e8a61903.mp4'

const SENSITIVITY = 0.8

const EMAIL = 'hello@mainframe.co'

const NAV_LINKS = ['Labs', 'Studio', 'Openings', 'Shop']

const PILLS = ['Pitch us an idea', 'Come work here', 'Send a brief hello', 'See how we operate']

const TYPEWRITER_TEXT =
  'Glad you stopped in. Good taste tends to find us. Now, what are we building?'

/**
 * Reveals `text` one character at a time after an initial delay.
 */
function useTypewriter(text: string, speed = 38, startDelay = 600) {
  const [displayed, setDisplayed] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    setDisplayed('')
    setDone(false)

    let interval: ReturnType<typeof setInterval> | undefined

    const timeout = setTimeout(() => {
      let index = 0
      interval = setInterval(() => {
        index += 1
        setDisplayed(text.slice(0, index))
        if (index >= text.length) {
          if (interval) clearInterval(interval)
          setDone(true)
        }
      }, speed)
    }, startDelay)

    return () => {
      clearTimeout(timeout)
      if (interval) clearInterval(interval)
    }
  }, [text, speed, startDelay])

  return { displayed, done }
}

/**
 * Scrubs the background video with horizontal mouse movement.
 * Seeks are serialised through the `seeked` event so a fast mouse
 * cannot flood the media element with currentTime writes.
 */
function useMouseScrub(videoRef: RefObject<HTMLVideoElement>) {
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    let prevX: number | null = null
    let targetTime = 0
    let seeking = false
    let queuedTarget: number | null = null

    const seekTo = (time: number) => {
      if (seeking) {
        queuedTarget = time
        return
      }
      seeking = true
      video.currentTime = time
    }

    const handleSeeked = () => {
      seeking = false
      if (queuedTarget === null) return

      const next = queuedTarget
      queuedTarget = null
      if (Math.abs(next - video.currentTime) > 0.005) seekTo(next)
    }

    const handleMouseMove = (event: MouseEvent) => {
      const duration = video.duration
      if (!duration || !Number.isFinite(duration)) return

      if (prevX === null) {
        prevX = event.clientX
        return
      }

      const delta = event.clientX - prevX
      prevX = event.clientX
      if (delta === 0) return

      const offset = (delta / window.innerWidth) * SENSITIVITY * duration
      targetTime = Math.min(Math.max(targetTime + offset, 0), duration)

      // Already where we want to be (e.g. clamped at either end).
      if (Math.abs(targetTime - video.currentTime) < 0.005) return
      seekTo(targetTime)
    }

    const handleLoadedMetadata = () => {
      targetTime = video.currentTime
      video.pause()
      // Force the first frame to decode and paint before any movement.
      if (video.currentTime === 0) video.currentTime = 0.001
    }

    if (video.readyState >= 1) handleLoadedMetadata()

    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    video.addEventListener('seeked', handleSeeked)
    window.addEventListener('mousemove', handleMouseMove)

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
      video.removeEventListener('seeked', handleSeeked)
      window.removeEventListener('mousemove', handleMouseMove)
    }
  }, [videoRef])
}

function CopyIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0.6" y="3.2" width="7.2" height="8.2" rx="0.6" />
      <rect x="4.2" y="0.6" width="7.2" height="8.2" rx="0.6" />
    </svg>
  )
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [actionsVisible, setActionsVisible] = useState(false)

  const { displayed, done } = useTypewriter(TYPEWRITER_TEXT)

  useMouseScrub(videoRef)

  // Pills arrive on their own timeline, independent of the typewriter.
  useEffect(() => {
    const timer = setTimeout(() => setActionsVisible(true), 400)
    return () => clearTimeout(timer)
  }, [])

  // A hidden overlay must not keep its links in the tab order, and while the
  // menu is open the page behind it must not be reachable either.
  useEffect(() => {
    if (overlayRef.current) overlayRef.current.inert = !menuOpen
    if (mainRef.current) mainRef.current.inert = menuOpen
  }, [menuOpen])

  // Escape closes the full-screen menu.
  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  const copyEmail = useCallback(() => {
    void navigator.clipboard.writeText(EMAIL).catch(() => {
      /* clipboard blocked — nothing to do */
    })
  }, [])

  return (
    <div className="relative min-h-screen bg-black text-white">
      {/* Background video — scrubbed by horizontal mouse movement */}
      <video
        ref={videoRef}
        src={VIDEO_SRC}
        muted
        playsInline
        preload="auto"
        className="fixed inset-0 z-0 h-full w-full object-cover"
        style={{ objectPosition: '70% center' }}
      />

      {/* Mobile overlay */}
      <div
        ref={overlayRef}
        className="fixed inset-0 z-[9] flex flex-col items-start justify-center overflow-y-auto bg-black/90 px-8 backdrop-blur-md transition-opacity duration-300 md:hidden"
        style={{
          opacity: menuOpen ? 1 : 0,
          pointerEvents: menuOpen ? 'auto' : 'none',
          paddingTop: 'var(--menu-top-safe)',
          paddingBottom: 'var(--menu-bottom-safe)',
        }}
        aria-hidden={!menuOpen}
        role="dialog"
        aria-modal="true"
        aria-label="Main menu"
      >
        {/* my-auto keeps the list centred, yet scrollable instead of clipped
            when the viewport is shorter than the list itself */}
        <div className="my-auto flex flex-col items-start" style={{ gap: 'var(--menu-gap)' }}>
          {NAV_LINKS.map((link) => (
            <a
              key={link}
              href="#"
              onClick={() => setMenuOpen(false)}
              className="font-medium text-white transition-opacity hover:opacity-60"
              style={{ fontSize: 'var(--menu-item-size)' }}
            >
              {link}
            </a>
          ))}
          <a
            href={`mailto:${EMAIL}`}
            onClick={() => setMenuOpen(false)}
            className="font-medium text-white underline underline-offset-2 transition-opacity hover:opacity-60"
            style={{ fontSize: 'var(--menu-item-size)' }}
          >
            Get in touch
          </a>
        </div>
      </div>

      {/* Navbar */}
      <header className="fixed inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
        <div className="flex items-center gap-3">
          <span
            className="text-[21px] tracking-tight text-white sm:text-[26px]"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            Mainframe®
          </span>
          <span
            className="select-none text-[25px] leading-none text-white sm:text-[30px]"
            style={{ letterSpacing: '-0.02em' }}
            aria-hidden="true"
          >
            ✳︎
          </span>
        </div>

        {/* Absolutely centred so it tracks the optical centre of the page,
            not the space left over between the logo and the CTA */}
        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center whitespace-nowrap text-[23px] text-white md:flex">
          {NAV_LINKS.map((link, index) => (
            <span key={link}>
              <a href="#" className="transition-opacity hover:opacity-60">
                {link}
              </a>
              {index < NAV_LINKS.length - 1 && <span className="whitespace-pre">{', '}</span>}
            </span>
          ))}
        </nav>

        <a
          href={`mailto:${EMAIL}`}
          className="hidden text-[23px] text-white underline underline-offset-2 transition-opacity hover:opacity-60 md:inline"
        >
          Get in touch
        </a>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          className="flex flex-col gap-[5px] md:hidden"
        >
          <span
            className={`h-[2px] w-6 bg-white transition-all duration-300 ${
              menuOpen ? 'translate-y-[7px] rotate-45' : ''
            }`}
          />
          <span
            className={`h-[2px] w-6 bg-white transition-all duration-300 ${
              menuOpen ? 'opacity-0' : 'opacity-100'
            }`}
          />
          <span
            className={`h-[2px] w-6 bg-white transition-all duration-300 ${
              menuOpen ? '-translate-y-[7px] -rotate-45' : ''
            }`}
          />
        </button>
      </header>

      {/* Hero */}
      <main
        ref={mainRef}
        className="relative z-[1] flex h-screen flex-col justify-end overflow-hidden px-5 pb-12 sm:px-8 md:justify-center md:px-10 md:pb-0"
      >
        <div className="relative z-10 max-w-xl">
          {/* Blurred intro label */}
          <div
            className="pointer-events-none select-none"
            style={{
              marginBottom: 'var(--hero-gap)',
              fontSize: 'var(--hero-eyebrow-size)',
              lineHeight: 'var(--hero-eyebrow-leading)',
              fontWeight: 400,
              color: '#fff',
              filter: 'blur(4px)',
            }}
          >
            Hey there, meet A.R.I.A,
            <br />
            Mainframe&apos;s Adaptive Response Interface Agent
          </div>

          {/* Typewriter */}
          <p
            className="text-white"
            style={{
              marginBottom: 'var(--hero-gap)',
              fontSize: 'var(--hero-type-size)',
              lineHeight: 'var(--hero-type-leading)',
              fontWeight: 400,
              minHeight: 'var(--hero-type-min)',
            }}
          >
            {displayed}
            {!done && (
              <span
                className="ml-[2px] inline-block h-[1.1em] w-[2px] animate-[blink_1s_step-end_infinite] bg-white align-middle"
                aria-hidden="true"
              />
            )}
          </p>

          {/* Action pills */}
          <div
            className="flex flex-wrap gap-y-1"
            style={{
              opacity: actionsVisible ? 1 : 0,
              transform: actionsVisible ? 'translateY(0)' : 'translateY(8px)',
              transition: 'opacity 0.4s ease, transform 0.4s ease',
            }}
          >
            {PILLS.map((label) => (
              <button
                key={label}
                type="button"
                className="mx-[0.2em] mb-[0.4em] inline-flex items-center justify-center whitespace-nowrap rounded-full border border-black/10 bg-white px-4 py-[0.3em] text-[13px] text-black transition-colors duration-200 hover:bg-black hover:text-white sm:px-5 sm:text-[15px]"
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={copyEmail}
              title={EMAIL}
              className="mx-[0.2em] mb-[0.4em] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white bg-transparent px-4 py-[0.3em] text-[13px] text-white transition-colors duration-200 hover:bg-white hover:text-black sm:gap-3 sm:px-5 sm:text-[15px]"
            >
              <span>
                Reach us:{' '}
                <span className="underline underline-offset-1">{EMAIL}</span>
              </span>
              <CopyIcon />
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
