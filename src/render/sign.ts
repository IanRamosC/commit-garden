// The wooden "tend my garden" sign, shared by the garden, the status images and the landing page.
// Everything on it is pixel art, the lettering included (./font).
import { compact } from './compact'
import { pixelText, textWidth } from './font'
import type { Theme } from './themes'

const TEXT = 'tend my garden'
const SCALE = 2

export const WOOD = '#8b5a2b'
export const WOOD_DARK = '#5c3b1c'
export const WOOD_LIGHT = '#a0703d'
export const WOOD_SEAM = '#7a4c22'
export const INK = '#fff4dc'
export const INK_SHADOW = '#3d2610'

/** The plank's size; the posts hang `SIGN_POST` pixels below it. */
export const SIGN_W = textWidth(TEXT) * SCALE + 22
export const SIGN_H = 22
export const SIGN_POST = 7

const rect = (x: number, y: number, w: number, h: number, fill: string): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/** A wooden plank with a dark rim, a lit top edge, a seam and two nails, at (x, y). */
export function plank(x: number, y: number, w: number, h: number): string {
  return compact(
    // the rim skips the corner pixels, a pixel-art rounded corner
    rect(x + 1, y, w - 2, h, WOOD_DARK) +
      rect(x, y + 1, w, h - 2, WOOD_DARK) +
      rect(x + 1, y + 1, w - 2, h - 3, WOOD) +
      rect(x + 1, y + 1, w - 2, 1, WOOD_LIGHT) +
      rect(x + 1, y + Math.floor(h / 2), w - 2, 1, WOOD_SEAM) +
      rect(x + 3, y + 3, 2, 2, WOOD_DARK) +
      rect(x + w - 5, y + 3, 2, 2, WOOD_DARK),
  )
}

/** The sign with its top-left corner at (x, y); in winter it wears snow and icicles. */
export function sign(winter: boolean, T: Theme, x = 14, y = 8): string {
  const key = `${winter}|${T.snow}|${T.ice}|${x}|${y}`
  let s = MEMO.get(key)
  if (s === undefined) {
    if (MEMO.size > 50) MEMO.clear()
    s = drawSign(winter, T, x, y)
    MEMO.set(key, s)
  }
  return s
}
const MEMO = new Map<string, string>()

function drawSign(winter: boolean, T: Theme, x: number, y: number): string {
  const w = SIGN_W
  const posts = compact(
    rect(x + 14, y + SIGN_H - 1, 4, SIGN_POST + 1, WOOD_DARK) +
      rect(x + w - 18, y + SIGN_H - 1, 4, SIGN_POST + 1, WOOD_DARK),
  )
  const tx = x + w / 2
  const ty = y + 6
  let s =
    posts +
    plank(x, y, w, SIGN_H) +
    pixelText(TEXT, tx, ty + 1, SCALE, INK_SHADOW, 'middle') +
    pixelText(TEXT, tx, ty, SCALE, INK, 'middle')
  if (winter) {
    s += compact(
      rect(x - 2, y - 3, w + 4, 4, T.snow) + rect(x + 6, y - 4, 30, 1, T.snow) + rect(x + w - 50, y - 4, 36, 1, T.snow),
    )
    s += compact(
      rect(x + 22, y + SIGN_H, 2, 3, T.ice) +
        rect(x + 44, y + SIGN_H, 2, 5, T.ice) +
        rect(x + 47, y + SIGN_H, 1, 2, T.ice) +
        rect(x + w - 40, y + SIGN_H, 2, 4, T.ice) +
        rect(x + w - 10, y + SIGN_H, 1, 3, T.ice),
    )
  }
  return s
}
