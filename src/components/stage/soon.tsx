'use client'

import { startTransition, useEffect, useRef, useState } from 'react'

/**
 * When the heavy pieces below the first screen mount (the products'
 * previews, Act III's road, Act IV's frieze, the About template, the
 * contact card and the footer: each a next/dynamic chunk with its glue).
 * Not all at once as the page hydrates, which on a phone was one frame of
 * half a second while the hero was opening, but each on its own:
 *
 * - as its place comes within two screens of the reader, either way, so it
 *   is in place long before it is on screen (a link to #contact lands on a
 *   section whose card is already mounting);
 * - all of them on the first Tab, so the keyboard's walk never skips one;
 * - all of them as the page prints;
 * - and otherwise one after another once the page has settled (loaded, the
 *   intro gone, a moment more), each in an idle moment of its own, so the
 *   whole page is there for find-in-page and screen readers soon after.
 *
 * Until then its place is held by a block of its exact height (the same
 * block next/dynamic shows while its chunk arrives), so nothing moves when
 * it lands; the mount is a transition, so that block stays until the part
 * is ready to show.
 */

/** A part waiting for its time: its place, and what mounts it (resolving once it has). */
type Part = { el: Element; mount: () => Promise<void> }

const waiting = new Set<Part>()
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

/** The first waiting part in page order. */
function first(): Part | undefined {
  let best: Part | undefined
  for (const part of waiting)
    if (!best || best.el.compareDocumentPosition(part.el) & Node.DOCUMENT_POSITION_PRECEDING) best = part
  return best
}

/** Safari has no requestIdleCallback: a short timeout stands in. */
function idle(fn: () => void) {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1000 })
  else window.setTimeout(fn, 120)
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
  const introGone = () =>
    new Promise<void>((resolve) => {
      const html = document.documentElement
      if (!html.hasAttribute('data-intro')) return resolve()
      const mo = new MutationObserver(() => {
        if (html.hasAttribute('data-intro')) return
        mo.disconnect()
        resolve()
      })
      mo.observe(html, { attributes: true, attributeFilter: ['data-intro'] })
    })
  loaded()
    .then(introGone)
    .then(() => window.setTimeout(fn, SETTLE_MS))
}

/** One part at a time: the next only once the last is on the page, in an idle moment of its own. */
function drip() {
  const part = first()
  if (!part) return
  idle(() => {
    mount(part).then(
      () => idle(drip),
      () => idle(drip),
    )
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
  whenSettled(drip)
}

function watch(el: Element, onMount: () => Promise<void>): () => void {
  const part: Part = { el, mount: onMount }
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
 * fetches its chunk (`load`, the same import its next/dynamic component
 * makes) and renders `children` (that component, whose own loading block
 * is the same as the hold). `load` and `hold` are module-level functions,
 * so they never change.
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
