import { CAST } from './cast'

/**
 * What the three Old Masters stages (the intro, the hero's painting, the
 * title cards) hand old-masters-preloader besides their own words and
 * composition. Imported only by the stages, which load after the page, so
 * none of it is first-load JS (cast.ts is: the gate and the hero fetch the
 * photographs by name).
 */

/**
 * A cast photograph's natural size, by its file, for the stages to hand the
 * component with each figure (old-masters-preloader's width and height): it
 * places the figure at once instead of loading the file first to measure it.
 */
export function sizeOf(src: string): { width: number; height: number } | Record<string, never> {
  for (const photo of Object.values(CAST)) if (photo.src === src) return { width: photo.width, height: photo.height }
  return {}
}

/**
 * The backing pixels of every stage's light (the component's canvas of
 * shafts and dust) per CSS pixel. The component draws it at
 * min(1.5, devicePixelRatio) under a 4px blur; at three quarters of a pixel
 * the light on screen is the same (measured: no channel more than 3 levels
 * of 255 from the published scale, on a phone at 3x and on 1x and 2x
 * desktops, the shafts at their peak and every mote at its brightest), for
 * a quarter of the pixels to draw and hand on on a phone every frame. Not
 * less: at half a pixel a phone's title card (390 × 480) would be a canvas
 * under 257 × 256 pixels, which WebKit draws in software, on the page's own
 * thread (its minimum area for an accelerated canvas); at three quarters
 * the smallest stage, 320 × 480, is 240 × 360.
 */
export const LIGHT_SCALE = 0.75
