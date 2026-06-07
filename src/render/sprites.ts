// Pixel sprites, ported from the prototype. Each sprite's origin is the bottom centre of its bed,
// and big stages overflow upward. Flowers come as poppy, daisy, tulip or lavender, and trees as oak
// or pine. Winter has its own art: dry stalks with a snowy seed head, bare oaks with snow on their
// branches, snow-laden pines. Petals use `currentColor`, so one sprite serves every colour.
import type { FlowerSpecies, Plant, Season } from '../rules/types'
import { compact } from './compact'
import type { Theme } from './themes'

const OUTLINE = '#0d111799'
const GOLD = '#ffd33d'
const DRY_PETAL = '#8b7d6b'

/** Flower height above the bed, by stage. */
export const HEAD_H = [0, 4, 7, 9, 15, 23, 33, 44] as const
const HEAD_R = [0, 0, 1, 2, 3, 5, 7, 9] as const
const TREE_H = [0, 0, 0, 10, 16, 24, 34, 46] as const
const TREE_R = [0, 0, 0, 4, 6, 8, 11, 14] as const

const px = (x: number, y: number, w: number, h: number, fill: string): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/** A pixel disc: two overlapping rectangles. */
export const blob = (x: number, y: number, r: number, fill: string): string =>
  px(x - r, y - r + 1, 2 * r + 1, 2 * r - 1, fill) + px(x - r + 1, y - r, 2 * r - 1, 2 * r + 1, fill)

function pine(h: number, tiers: number, halfW: number, fill: string, hi: string, snow: string | null): string {
  let g = px(-1, -h, 2, h, '#6b4423')
  const tierH = Math.max(4, Math.round(halfW * 1.2))
  const rowWidth = (j: number, hw: number): number => 1 + 2 * Math.round((j / (tierH - 1)) * hw)
  for (let k = 0; k < tiers; k++) {
    const base = -h + 2 - k * Math.round(tierH * 0.65)
    const hw = Math.max(2, halfW - k)
    // a pixel triangle: rows get wider toward the base
    for (let j = 0; j < tierH; j++) {
      const w = rowWidth(j, hw)
      g += px(-Math.floor(w / 2) - 1, base - tierH + j, w + 2, 1, OUTLINE)
    }
    for (let j = 0; j < tierH; j++) {
      const w = rowWidth(j, hw)
      const x = -Math.floor(w / 2)
      const y = base - tierH + j
      g += px(x, y, w, 1, fill) + (j > 1 ? px(x, y, 1, 1, hi) : '')
      // snow sits on the upper slope of each tier
      if (snow && j < tierH - 1 && j % 2 === 0) {
        g += px(x, y, Math.max(1, Math.floor(w / 3)), 1, snow)
        g += px(Math.floor(w / 2) - Math.max(0, Math.floor(w / 4)), y, Math.max(1, Math.floor(w / 4)), 1, snow)
      }
    }
  }
  return g
}

function bareOak(h: number, r: number, T: Theme): string {
  // a forked trunk; each branch steps outward and up, with snow resting on top
  let g = px(-1, -h, 3, h, T.bark)
  const arms: [number, number][] = [
    [-1, 0.9],
    [1, 0.7],
    [-1, 0.45],
    [1, 0.3],
  ]
  arms.forEach(([dir, at], k) => {
    const len = Math.max(3, Math.round(r * (1 - k * 0.15)))
    const y0 = -h - Math.round(r * at)
    for (let s = 0; s < len; s++) {
      const x = dir < 0 ? -1 - s : 1 + s
      const y = y0 - Math.floor(s / 2)
      g += px(x, y, 1, 2, T.bark)
      if (s % 2 === 0) g += px(x, y - 1, 1, 1, T.snow)
    }
  })
  return g + px(0, -h - r - 2, 1, r + 2, T.bark) + px(0, -h - r - 3, 1, 1, T.snow)
}

/** A ring of `n` discs around (hx, hy), outlines first so they never cover a neighbour's petal. */
function ring(n: number, hx: number, hy: number, radius: number, r: number, fill: string): string {
  let outline = ''
  let body = ''
  for (let k = 0; k < n; k++) {
    const x = hx + Math.round(Math.cos((k / n) * 6.283) * radius)
    const y = Math.round(hy + Math.sin((k / n) * 6.283) * radius)
    outline += blob(x, y, r + 1, OUTLINE)
    body += blob(x, y, r, fill)
  }
  return outline + body
}

function head(species: FlowerSpecies, s: number, hx: number, hy: number, r: number, color: string, dry: boolean) {
  if (species === 'daisy') {
    const petal = dry ? '#a89c86' : '#f0f3f6'
    const middle = dry ? '#6e5a3a' : '#e3b341'
    return (
      ring(s >= 5 ? 10 : 6, hx, hy, Math.max(2, r), Math.max(1, Math.round(r / 3)), petal) +
      blob(hx, hy, Math.max(1, Math.round(r / 2.5)), middle)
    )
  }
  if (species === 'tulip') {
    const w = 3 + Math.round(r * 0.9)
    const hgt = 3 + Math.round(r * 0.8)
    const x = hx - Math.floor(w / 2)
    const y = hy - hgt + 2
    return (
      px(x - 1, y - 1, w + 2, hgt + 2, OUTLINE) +
      px(x, y, w, hgt, color) +
      px(x, y - 1, 1, 1, color) +
      px(x + w - 1, y - 1, 1, 1, color) +
      px(x + Math.floor(w / 2), y - 1, 1, 1, color) +
      px(x + w - 2, y + 1, 1, hgt - 2, '#00000033')
    )
  }
  if (species === 'lavender') {
    // a spike of little purple buds along the top of the stem; giants become a bushy clump
    const c = dry ? DRY_PETAL : '#a371f7'
    const spikes = s >= 5 ? [-3, 0, 3] : [0]
    const len = 4 + r * 2
    let g = ''
    for (const dx of spikes) {
      for (let k = 0; k < len; k += 2)
        g += px(hx + dx - (k % 4 ? 1 : 0), hy - k + (dx ? 4 : 0), 2, 2, k % 4 ? c : '#d2a8ff')
    }
    return g
  }
  // poppy: a round head; giants open into a sunflower-like ring with a seed centre
  if (s < 4) return blob(hx, hy, r + 1, OUTLINE) + blob(hx, hy, r, color) + px(hx, hy, 1, 1, '#fff8')
  const pr = Math.max(2, Math.round(r * 0.45))
  return (
    ring(s >= 6 ? 10 : 8, hx, hy, r - pr + 1, pr, color) +
    blob(hx, hy, Math.ceil(r * 0.45), dry ? '#4a3a24' : '#6e4a1f')
  )
}

const twinkle = (x: number, y: number, k: number): string =>
  `<rect x="${x}" y="${y}" width="1" height="1" fill="${GOLD}"><animate attributeName="opacity" values="0;1;0" dur="1.6s" begin="${k * 0.4}s" repeatCount="indefinite"/></rect>`

function tree(p: Extract<Plant, { kind: 'tree' }>, season: Season, T: Theme): string {
  const s = p.stage
  const winter = season === 'winter'
  const h = TREE_H[s] ?? 0
  const r = TREE_R[s] ?? 0
  const dry = p.thirst >= 2 && !winter
  if (p.species === 'pine') {
    return compact(
      pine(
        Math.round(h * 0.35) + 3,
        Math.min(4, s - 1),
        Math.round(r * 0.8),
        dry ? '#6e6234' : '#1a7f37',
        dry ? '#8a7a4a' : '#2ea043',
        winter ? T.snow : null,
      ),
    )
  }
  if (winter) return compact(bareOak(h, r, T))
  const tw = s >= 6 ? 3 : 2
  const [c1, c2, c3] = dry
    ? ['#6e6234', '#7d7040', '#8a7a4a']
    : season === 'autumn'
      ? ['#bd561d', '#db6d28', '#d29922']
      : ['#238636', '#2ea043', '#3fb950']
  let g = px(-Math.floor(tw / 2), -h, tw, h, T.bark)
  g += blob(0, -h - r + 3, r + 1, OUTLINE) + blob(0, -h - r + 3, r, c1)
  g +=
    blob(Math.round(-r / 2), Math.round(-h - r / 2), Math.ceil(r * 0.6), c2) +
    blob(Math.round(r / 2), -h - r + 1, Math.ceil(r * 0.5), c3)
  // blossom in spring, fruit in the plant's colour on big summer trees
  const dots = season === 'spring' ? s + 3 : season === 'summer' && s >= 5 ? s : 0
  if (!dry) {
    for (let k = 0; k < dots; k++) {
      g += px(
        Math.round(Math.sin(k * 2.4) * r * 0.8),
        Math.round(-h - r + Math.cos(k * 1.7) * r * 0.7),
        2,
        2,
        season === 'spring' ? '#ffc0d9' : 'currentColor',
      )
    }
  }
  return compact(g)
}

function flower(p: Extract<Plant, { kind: 'flower' }>, season: Season, T: Theme): string {
  const s = p.stage
  const h = HEAD_H[s] ?? 0
  const r = HEAD_R[s] ?? 0
  if (season === 'winter') {
    // small plants sleep under the snow; taller ones stand as dry stalks, the big ones with a seed head
    if (s <= 3) return compact(px(-2, -2, 5, 2, T.snow) + px(-1, -3, 3, 1, T.snow))
    const sh = Math.round(h * 0.7)
    const lean = (s % 3) - 1
    let g = px(0, -Math.ceil(sh / 2), 1, Math.ceil(sh / 2), T.stub) + px(lean, -sh, 1, Math.floor(sh / 2), T.stub)
    if (s >= 5) g += px(lean - 1, -sh - 2, 3, 2, '#5a4630') + px(lean - 1, -sh - 3, 3, 1, T.snow)
    else g += px(lean, -sh - 1, 1, 1, T.snow)
    // a few grass blades poke out of the snow
    return compact(g + px(-2, -3, 1, 2, T.stub) + px(2, -2, 1, 1, T.stub))
  }
  const dry = p.thirst >= 2
  const lean = p.thirst ? Math.min(3, p.thirst) : 0
  const stem = dry ? '#8a7a4a' : '#3fb950'
  const leaf = dry ? '#6e6234' : '#2ea043'
  const color = dry ? DRY_PETAL : p.gold ? GOLD : 'currentColor'
  const sw = s >= 6 ? 2 : 1
  let g = px(0, -Math.ceil(h / 2), sw, Math.ceil(h / 2), stem) + px(lean, -h + lean, sw, Math.floor(h / 2), stem)
  for (let k = 1; k <= Math.min(4, s - 1); k++) g += px(k % 2 ? -3 : 1, -Math.round((h * k) / 5), 3, 2, leaf)
  if (s === 1) return compact(g + px(-2, -4, 2, 2, leaf))
  const hx = lean * 2
  const hy = -h + lean * 2
  // a closed bud, a little paler than the flower
  if (s === 2) return compact(g) + `<g fill-opacity=".6">${compact(blob(hx, hy, 1, color))}</g>`
  const flowerHead = compact(head(p.species, s, hx, hy, r, color, dry))
  let out = compact(g) + (season === 'autumn' && !dry ? `<g fill-opacity=".55">${flowerHead}</g>` : flowerHead)
  if (p.gold && !dry) {
    for (let k = 0; k < 4; k++) {
      out += twinkle(
        hx + Math.round(Math.cos(k * 1.57 + 0.8) * (r + 4)),
        hy + Math.round(Math.sin(k * 1.57 + 0.8) * (r + 4)),
        k,
      )
    }
  }
  return out
}

const MUSHROOM = compact(
  px(-1, -4, 3, 4, '#e6dccb') + blob(0, -6, 3, '#da3633') + px(-2, -8, 1, 1, '#fff') + px(1, -7, 1, 1, '#fff'),
)
const SEED = compact(px(-2, -2, 5, 2, '#a07b4f') + px(0, -3, 1, 1, '#a07b4f'))

/** The plant's sprite markup, already compacted. */
export function plantSprite(p: Plant, season: Season, T: Theme): string {
  if (p.kind === 'mushroom') return MUSHROOM
  if (p.stage === 0) return season === 'winter' ? '' : SEED
  if (p.kind === 'tree' && p.stage >= 3) return tree(p, season, T)
  // young trees look like seedlings until they grow a trunk
  if (p.kind === 'tree') return flower({ ...p, kind: 'flower', species: 'poppy' }, season, T)
  return flower(p, season, T)
}

/** The sprite cache key: everything a sprite's shape depends on (colour comes from `<use>`). */
export function spriteKey(p: Plant, season: Season): string {
  if (p.kind === 'mushroom') return 'mushroom'
  return `${p.kind}|${p.species}|${p.stage}|${p.thirst}|${p.gold ? 1 : 0}|${season}`
}

export interface Sprite {
  svg: string
  /** the highest point the sprite reaches, as a (negative) offset from its origin */
  top: number
}

const NUMBER_Y = /(?:\sy="|M-?[\d.]+ )(-?[\d.]+)/g
const cache = new WeakMap<Theme, Map<string, Sprite>>()

/** A plant's sprite and its height, cached per theme: the art depends only on the key. */
export function sprite(p: Plant, season: Season, T: Theme): Sprite {
  let byKey = cache.get(T)
  if (!byKey) cache.set(T, (byKey = new Map()))
  const key = spriteKey(p, season)
  let found = byKey.get(key)
  if (!found) {
    const svg = plantSprite(p, season, T)
    let top = 0
    for (const m of svg.matchAll(NUMBER_Y)) top = Math.min(top, Number(m[1]))
    found = { svg, top }
    byKey.set(key, found)
  }
  return found
}

// winter visitors' work: snowmen (from "plant") and robins (from "water", as birdseed)
const SCARF = ['#ff7b72', '#79c0ff', '#e3b341', '#3fb950', '#d2a8ff'] as const

/** The scarf colour comes from the snowman's number, so there are five distinct snowmen. */
export function snowman(n: number, T: Theme): string {
  const scarf = SCARF[n % 5] as string
  return compact(
    blob(0, -4, 4, OUTLINE) +
      blob(0, -4, 3, T.snow) +
      blob(0, -10, 3, OUTLINE) +
      blob(0, -10, 2, T.snow) +
      px(-1, -11, 1, 1, '#0d1117') +
      px(1, -11, 1, 1, '#0d1117') +
      px(1, -10, 2, 1, '#f0883e') +
      px(-3, -8, 6, 1, scarf) +
      px(2, -8, 1, 3, scarf) +
      px(-2, -14, 5, 1, '#30363d') +
      px(-1, -16, 3, 2, '#30363d') +
      px(-5, -6, 2, 1, T.bark) +
      px(4, -7, 2, 1, T.bark),
  )
}

/** A robin's body, without its hop. */
export const ROBIN = compact(
  px(-2, -4, 4, 3, '#8b5a2b') +
    px(-2, -3, 2, 2, '#f0883e') +
    px(1, -5, 2, 2, '#8b5a2b') +
    px(3, -4, 1, 1, '#e3b341') +
    px(-1, -1, 1, 1, '#30363d'),
)
