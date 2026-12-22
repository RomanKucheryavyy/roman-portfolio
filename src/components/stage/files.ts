/**
 * The lighter files the page draws in place of the records' own, beside
 * them in public/images (work.spec.ts checks each is there, at its size).
 */

/**
 * An Act I plate: the record's screenshot (a PNG) as the WebP beside it,
 * the same 1280x800 pixels to within 2 in 255 (near-lossless) and a third
 * lighter. A record whose image is not a PNG is drawn as it is.
 */
export const plateOf = (src: string) => src.replace(/\.png$/, '.webp')

/**
 * His photo at the size About draws it: the record's file (1212x1818) is
 * drawn in a 112x150 niche, so the 512-wide copy beside it (roman-512.jpg)
 * covers it at three device pixels to one, with room for the unveil's
 * 1.14x, at a tenth of the bytes.
 */
export const portraitOf = (src: string) => src.replace(/(\.\w+)$/, '-512$1')
