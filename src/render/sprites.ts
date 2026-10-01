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

const MOUND = '#7a5230'
const MOUND_TOP = '#9a6b3c'
const SEED_SKIN = '#ecd29c'
const SEED_SHINE = '#fff6dc'
const STEM = '#3fb950'
const LEAF = '#2ea043'
const LEAF_HI = '#56d364'
const DRY_STEM = '#8a7a4a'
const DRY_LEAF = '#6e6234'

/** Flower height above the bed, by stage. */
export const HEAD_H = [0, 6, 11, 12, 16, 21, 27, 34] as const
const HEAD_R = [0, 0, 1, 3, 4, 5, 7, 8] as const
const TREE_H = [0, 0, 0, 8, 12, 17, 23, 30] as const
const TREE_R = [0, 0, 0, 5, 6, 8, 10, 12] as const

const px = (x: number, y: number, w: number, h: number, fill: string): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

/**
 * A sprite in two layers: every outline goes under every fill, so a rectangle's 1-pixel outline
 * never covers a neighbouring fill. The outline is what keeps thin stems readable at README size.
 */
class Art {
  private under = ''
  private over = ''
  /** a filled rectangle with a 1-pixel dark outline */
  o(x: number, y: number, w: number, h: number, fill: string): this {
    this.under += px(x - 1, y - 1, w + 2, h + 2, OUTLINE)
    this.over += px(x, y, w, h, fill)
    return this
  }
  /** a filled rectangle with no outline (highlights, details) */
  f(x: number, y: number, w: number, h: number, fill: string): this {
    this.over += px(x, y, w, h, fill)
    return this
  }
  svg(): string {
    return compact(this.under + this.over)
  }
}

/** A pixel disc: two overlapping rectangles. */
export const blob = (x: number, y: number, r: number, fill: string): string =>
  px(x - r, y - r + 1, 2 * r + 1, 2 * r - 1, fill) + px(x - r + 1, y - r, 2 * r - 1, 2 * r + 1, fill)

function pine(h: number, tiers: number, halfW: number, fill: string, hi: string, snow: string | null): string {
  let g = px(-2, -h - 1, 4, h + 1, OUTLINE) + px(-1, -h, 2, h, '#6b4423')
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
  let g = px(-2, -h - 1, 5, h + 1, OUTLINE) + px(-1, -h, 3, h, T.bark)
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
  let g = px(-Math.floor(tw / 2) - 1, -h, tw + 2, h, OUTLINE) + px(-Math.floor(tw / 2), -h, tw, h, T.bark)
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

/** Seed, sprout and bud: chunky, outlined shapes that still read when a bed is 11 pixels wide. */
function seedling(s: number, color: string, dry: boolean): string {
  const stem = dry ? DRY_STEM : STEM
  const leaf = dry ? DRY_LEAF : LEAF
  const hi = dry ? DRY_LEAF : LEAF_HI
  const a = new Art()
  if (s === 1) {
    // two leaves on a short stem, out of a small mound
    a.o(-2, -2, 5, 1, MOUND).o(0, -6, 1, 4, stem)
    a.o(-3, -7, 3, 2, leaf).o(1, -7, 3, 2, leaf)
    return a.f(-3, -7, 2, 1, hi).f(2, -7, 2, 1, hi).svg()
  }
  // a taller stem, a pair of leaves and a closed bud in the flower's colour
  a.o(-2, -2, 5, 1, MOUND).o(0, -10, 1, 8, stem)
  a.o(-3, -6, 3, 2, leaf).o(1, -5, 3, 2, leaf)
  a.o(-1, -13, 3, 3, color)
  return a.f(-3, -6, 2, 1, hi).f(2, -5, 2, 1, hi).f(-1, -10, 3, 1, leaf).f(0, -13, 1, 1, '#ffffff66').svg()
}

function flower(p: Extract<Plant, { kind: 'flower' }>, season: Season, T: Theme): string {
  const s = p.stage
  const h = HEAD_H[s] ?? 0
  const r = HEAD_R[s] ?? 0
  if (season === 'winter') {
    // small plants sleep under the snow; taller ones stand as dry stalks, the big ones with a seed head
    if (s <= 3) return compact(px(-3, -2, 7, 2, T.lip) + px(-3, -3, 7, 2, T.snow) + px(-2, -4, 5, 1, T.snow))
    // a thin dried clump: a kinked main stem, a shorter one beside it and a curled leaf, with no
    // outline, so it reads as a dead plant and not a post; big ones keep a seed head that nods over
    const sh = Math.round(h * 0.7)
    const dir = s % 2 ? 1 : -1
    const low = Math.ceil(sh / 2)
    const sh2 = Math.max(3, Math.round(sh * 0.6))
    const a = new Art()
    a.f(0, -low, 1, low, T.stub).f(dir, -sh, 1, sh - low, T.stub)
    a.f(-dir, -low + 1, 1, 1, T.stub).f(-2 * dir, -low, 1, 1, T.stub)
    a.f(-dir, -2, 1, 2, T.stub)
      .f(-2 * dir, -sh2, 1, sh2 - 2, T.stub)
      .f(-2 * dir, -sh2 - 1, 1, 1, T.snow)
    if (s >= 5) {
      const hx = dir > 0 ? 2 : -3
      a.f(2 * dir, -sh, 1, 1, T.stub)
        .o(hx, -sh + 1, 2, 2, '#5a4630')
        .f(hx, -sh + 1, 2, 1, T.snow)
        .f(2 * dir, -sh - 1, 1, 1, T.snow)
    } else a.f(dir, -sh - 1, 1, 1, T.snow)
    return a.svg()
  }
  const dry = p.thirst >= 2
  const color = dry ? DRY_PETAL : p.gold ? GOLD : 'currentColor'
  if (s <= 2) return seedling(s, color, dry)
  const lean = p.thirst ? Math.min(3, p.thirst) : 0
  const stem = dry ? DRY_STEM : STEM
  const leaf = dry ? DRY_LEAF : LEAF
  const sw = s >= 6 ? 2 : 1
  const a = new Art()
  a.o(0, -Math.ceil(h / 2), sw, Math.ceil(h / 2), stem).o(lean, -h + lean, sw, Math.floor(h / 2), stem)
  for (let k = 1; k <= Math.min(4, s - 1); k++) {
    const y = -Math.round((h * k) / 5)
    a.o(k % 2 ? -3 : 1 + sw - 1, y, 3, 2, leaf).f(k % 2 ? -3 : 2 + sw - 1, y, 2, 1, dry ? leaf : LEAF_HI)
  }
  const hx = lean * 2
  const hy = -h + lean * 2
  const flowerHead = compact(head(p.species, s, hx, hy, r, color, dry))
  let out = a.svg() + (season === 'autumn' && !dry ? `<g fill-opacity=".75">${flowerHead}</g>` : flowerHead)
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
  px(-2, -5, 5, 5, OUTLINE) +
    blob(0, -6, 4, OUTLINE) +
    px(-1, -4, 3, 4, '#e6dccb') +
    blob(0, -6, 3, '#da3633') +
    px(-2, -8, 1, 1, '#fff') +
    px(1, -7, 1, 1, '#fff') +
    px(-1, -6, 1, 1, '#fff'),
)
/** A seed resting on a small mound of fresh soil. */
const SEED = new Art()
  .o(-3, -2, 7, 2, MOUND)
  .o(-2, -3, 5, 1, MOUND_TOP)
  .f(-1, -4, 3, 1, SEED_SKIN)
  .f(0, -5, 1, 1, SEED_SKIN)
  .f(-1, -4, 1, 1, SEED_SHINE)
  .svg()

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
  /** how far it reaches left or right of its origin */
  reach: number
}

const NUMBER_Y = /(?:\sy="|M-?[\d.]+ ?)(-?[\d.]+)/g
/** a rectangle's x and width, as `compact` writes it (`M x y h w`) or as a rect (`x=".." y=".." width=".."`) */
const SPAN_X = /M(-?[\d.]+) ?-?[\d.]+h([\d.]+)|\sx="(-?[\d.]+)" y="-?[\d.]+" width="([\d.]+)"/g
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
    let reach = 0
    for (const m of svg.matchAll(SPAN_X)) {
      const x = Number(m[1] ?? m[3])
      reach = Math.max(reach, -x, x + Number(m[2] ?? m[4]))
    }
    found = { svg, top, reach }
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
