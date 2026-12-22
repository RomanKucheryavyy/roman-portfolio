/**
 * An entrance held at its first frame, waiting below the screen, without an
 * animation behind it until it plays.
 *
 * The page's entrances (an act header's parts, Act I's flat folios, Act
 * III's years, Act IV's rank and its inscription, About's portrait, the
 * contact globe, the products' inscriptions) used to be created at once and
 * paused at their first frame. A paused animation of opacity or transform
 * keeps its element on a compositor layer of its own for as long as it
 * waits, and everything painted after it that overlaps gets a layer too: a
 * phone carried a hundred-odd layers for parts nobody had reached. Held
 * here, the first frame is set as the element's own style (static, so it
 * needs no layer), and the animation is only made when it plays: from that
 * same first frame, so nothing jumps, and filling backwards through its
 * delay, as before. Cancelled (passed unseen, landed on, reduced motion) or
 * finished before it plays, the element simply gets its own style back:
 * whole.
 *
 * It answers the part of the Animation interface the entrances use (play,
 * cancel, finish, `finished`, `effect.updateTiming`, `effect.getTiming`),
 * so each entrance reads as it did. A held element carries `data-held`
 * while it waits, and a page printed or saved as a PDF lets every one go
 * (reveal.ts finishes the rest).
 */

type Timing = KeyframeAnimationOptions & { delay?: number }

const waiting = new Set<Held>()

/** CSS property names of a keyframe's own keys (letterSpacing -> letter-spacing). */
const cssName = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const SKIP = new Set(['offset', 'easing', 'composite'])

export class Held {
  private el: HTMLElement | SVGElement
  private frames: Keyframe[]
  private timing: Timing
  private saved: [string, string, string][] = []
  private real: Animation | null = null
  private done = false
  private settle!: (a: Animation | Held) => void
  private fail!: (e: unknown) => void
  readonly finished: Promise<Animation | Held>
  readonly effect: { updateTiming: (t: OptionalEffectTiming) => void; getTiming: () => Timing }

  constructor(el: Element, frames: Keyframe[], timing: Timing) {
    this.el = el as HTMLElement | SVGElement
    this.frames = frames
    this.timing = { ...timing }
    this.finished = new Promise((resolve, reject) => {
      this.settle = resolve
      this.fail = reject
    })
    // Like an Animation's, a cancelled hold's promise rejects; nobody needs to listen.
    this.finished.catch(() => {})
    this.effect = {
      updateTiming: (t) => {
        Object.assign(this.timing, t)
        this.real?.effect?.updateTiming(t)
      },
      getTiming: () => ({ ...this.timing }),
    }
    const style = this.el.style
    for (const [key, value] of Object.entries(frames[0] ?? {})) {
      if (SKIP.has(key) || value == null) continue
      const name = cssName(key)
      this.saved.push([name, style.getPropertyValue(name), style.getPropertyPriority(name)])
      style.setProperty(name, String(value))
    }
    this.el.setAttribute('data-held', '')
    waiting.add(this)
  }

  /** Waiting (held), playing, or done with. */
  get playState(): AnimationPlayState {
    if (this.real) return this.real.playState
    return this.done ? 'idle' : 'paused'
  }

  private release() {
    if (!waiting.delete(this)) return
    const style = this.el.style
    for (const [name, value, priority] of this.saved) {
      if (value) style.setProperty(name, value, priority)
      else style.removeProperty(name)
    }
    this.el.removeAttribute('data-held')
  }

  /** Plays it from its first frame (the animation takes over the held style in the same frame). */
  play() {
    if (this.done || this.real) return
    this.real = this.el.animate(this.frames, this.timing)
    this.release()
    this.real.finished.then(
      () => this.settle(this),
      (e) => this.fail(e),
    )
  }

  /** Lets it go, whole (or stops it where it plays). */
  cancel() {
    if (this.real) return this.real.cancel()
    if (this.done) return
    this.done = true
    this.release()
    this.fail(new DOMException('The entrance was let go.', 'AbortError'))
  }

  /** Ends it where the markup stands. */
  finish() {
    if (this.real) return this.real.finish()
    if (this.done) return
    this.done = true
    this.release()
    this.settle(this)
  }

  /** Already held: nothing to do (an Animation's pause, for the entrances that pause what they make). */
  pause() {}
}

/** Holds `el` at the first of `frames`, ready to play them with `timing`. */
export const hold = (el: Element, frames: Keyframe[], timing: Timing) => new Held(el, frames, timing)

/** Every entrance still held, let go whole: for a page about to print. */
export function releaseAll() {
  for (const h of [...waiting]) h.finish()
}

// Printed, or saved as a PDF: nothing still held prints blank.
if (typeof window !== 'undefined') window.addEventListener('beforeprint', releaseAll)
