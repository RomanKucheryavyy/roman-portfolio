'use client'

import { startTransition, useEffect, useRef, useState } from 'react'

/**
 * When the heavy pieces below the first screen arrive (the products'
 * previews, Act III's road, Act IV's frieze, the About template, the
 * contact card and the footer: each a next/dynamic chunk with its glue).
 * Fetching a part's code and mounting it are two steps, each on its own
 * schedule, so neither weighs on the hero's opening and no reader ever
 * scrolls onto a place still waiting for its code:
 *
 * - Its code is fetched as the page hydrates (or as the intro lifts), every
 *   part's chunk at once, in page order. Fetching and running a module is
 *   cheap; on a slow phone network it is what takes the time, and asked for
 *   late it waits behind the page's images.
 * - It mounts (the costly step: its DOM, its physics, its globe, its glass)
 *   as its place comes within two screens of the reader, either way, so it
 *   is in place long before it is on screen (a link to #contact lands on a
 *   section whose card is already mounting); all of them on the first Tab,
 *   so the keyboard's walk never skips one; all of them as the page prints;
 *   and otherwise one after another once the page has settled (loaded, the
 *   intro gone, a moment more), each only once the reader has been still a
 *   moment and the browser is idle, so none lands in the middle of a
 *   swipe, and the whole page is there soon after for find-in-page and
 *   screen readers.
 *
 * Until then its place is held by a block of its exact height (the same
 * block next/dynamic shows while its chunk arrives), so nothing moves when
 * it lands; the mount is a transition, so that block stays until the part
 * is ready to show.
 */

/** A part waiting for its time: its place, its code, and what mounts it (resolving once it has). */
type Part = { el: Element; load: () => Promise<unknown>; mount: () => Promise<void> }

const waiting = new Set<Part>()
/** The chunks already asked for (several parts can share one). */
const fetched = new Set<() => Promise<unknown>>()
let near: IntersectionObserver | null = null
let started = false

function mount(part: Part): Promise<void> {
  if (!waiting.delete(part)) return Promise.resolve()
  near?.unobserve(part.el)
  return part.mount()
}

function mountAll() {
  for (const part of [...waiting]) mount(part)
}

/** The waiting parts in page order. */
function inOrder(): Part[] {
  return [...waiting].sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
}

/** In an idle moment. Safari has no requestIdleCallback: just after a frame stands in. */
function idle(fn: () => void) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1000 })
  else requestAnimationFrame(() => window.setTimeout(fn, 0))
}

/** The intro gone (or never there). */
function introGone(): Promise<void> {
  return new Promise<void>((resolve) => {
    const html = document.documentElement
    if (!html.hasAttribute('data-intro')) return resolve()
    const mo = new MutationObserver(() => {
      if (html.hasAttribute('data-intro')) return
      mo.disconnect()
      resolve()
    })
    mo.observe(html, { attributes: true, attributeFilter: ['data-intro'] })
  })
}

/**
 * The parts' code, asked for as the page hydrates (once every part has
 * registered, and the intro has gone: while it is up nothing can be
 * scrolled to, and its own photographs come first), all at once in page
 * order. Not later, in idle moments: on a slow phone network a request made
 * once the reader has begun to scroll waits behind the pictures that scroll
 * brings into view, which the browser fetches first. A chunk that fails is
 * asked for again when its part mounts.
 */
function fetchAll() {
  introGone().then(() => {
    for (const part of inOrder()) {
      if (fetched.has(part.load)) continue
      fetched.add(part.load)
      part.load().catch(() => fetched.delete(part.load))
    }
  })
}

/**
 * When the reader last scrolled, swiped, turned the wheel or pressed a key:
 * a part mounting on its turn (not because it is near) waits until they
 * have been still this long, so its mount never lands in a swipe or a fling.
 */
const STILL_MS = 400
let lastMoved = -Infinity
const moved = () => {
  lastMoved = performance.now()
}

/** Once the reader has been still a moment, in an idle moment of the browser's. */
function whenStill(fn: () => void) {
  const wait = lastMoved + STILL_MS - performance.now()
  if (wait > 0) {
    window.setTimeout(() => whenStill(fn), wait)
    return
  }
  idle(() => (performance.now() - lastMoved < STILL_MS ? whenStill(fn) : fn()))
}

/**
 * Once the page is loaded, the intro gone and a moment more has passed: long
 * enough for the hero's painting (which comes once the browser is idle after
 * hydration) to arrive and rise on its own, before any of these.
 */
const SETTLE_MS = 2500
function whenSettled(fn: () => void) {
  const loaded = () =>
    new Promise<void>((resolve) => {
      if (document.readyState === 'complete') resolve()
      else addEventListener('load', () => resolve(), { once: true })
    })
  loaded()
    .then(introGone)
    .then(() => window.setTimeout(fn, SETTLE_MS))
}

/** One part at a time: the next only once the last is on the page, and the reader still. */
function drip() {
  const part = inOrder()[0]
  if (!part) return
  whenStill(() => {
    mount(part).then(drip, drip)
  })
}

function start() {
  if (started) return
  started = true
  near = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        for (const part of waiting) if (part.el === entry.target) mount(part)
      }
    },
    { rootMargin: '200% 0px 200% 0px' },
  )
  for (const part of waiting) near.observe(part.el)
  addEventListener('keydown', (e) => {
    if (e.key === 'Tab') mountAll()
  })
  addEventListener('beforeprint', mountAll)
  // Scroll does not bubble: caught on its way down, from the page or any box in it.
  for (const type of ['scroll', 'wheel', 'touchstart', 'touchmove', 'keydown'] as const) addEventListener(type, moved, { capture: true, passive: true })
  fetchAll()
  whenSettled(drip)
}

function watch(el: Element, load: () => Promise<unknown>, onMount: () => Promise<void>): () => void {
  const part: Part = { el, load, mount: onMount }
  waiting.add(part)
  if (started) near?.observe(el)
  else start()
  return () => {
    waiting.delete(part)
    near?.unobserve(el)
  }
}

/**
 * Renders `hold(ref)` (the part's place, a block of its height, with the
 * ref callback on its outer element) until the part's time comes; then
 * renders `children` (its next/dynamic component, whose own loading block
 * is the same as the hold) once its chunk is in (`load`, the same import
 * that component makes). `load` and `hold` are module-level functions, so
 * they never change.
 */
export function Soon({
  load,
  hold,
  children,
}: {
  load: () => Promise<unknown>
  hold: (ref: (el: HTMLDivElement | null) => void) => React.ReactNode
  children: React.ReactNode
}) {
  const [on, setOn] = useState(false)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const mounted = useRef<() => void>(() => {})
  useEffect(() => {
    if (on) {
      mounted.current()
      mounted.current = () => {}
      return
    }
    if (!el) return
    return watch(
      el,
      load,
      () =>
        new Promise<void>((resolve) => {
          mounted.current = resolve
          // Its code failing to load leaves the block where it stands.
          load().then(
            () => startTransition(() => setOn(true)),
            () => resolve(),
          )
        }),
    )
  }, [on, el, load])
  return on ? children : hold(setEl)
}
