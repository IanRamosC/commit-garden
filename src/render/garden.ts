// Draws a garden as an SVG string: the wooden sign and status line, the month labels, the raised
// beds, the plants, the season's weather and critters, and a one-time animation for the newest change.
// Every label is pixel art (./font): the image uses no font.
// Pure and deterministic: the same garden and theme always give the same bytes.
import { gridPosition, seasonOf } from '../rules/calendar'
import { rng } from '../rules/random'
import type { Garden, Level, Plant, Season } from '../rules/types'
import { compact } from './compact'
import { ICONS, iconRects, iconWidth, pixelText, textPath, textWidth, type Icon } from './font'
import { SIGN_H, SIGN_POST, SIGN_W, sign } from './sign'
import { HEAD_H, ROBIN, snowman, sprite, spriteKey } from './sprites'
import { THEMES, type Theme, type ThemeName } from './themes'

const W = 760
/** bed size, gap between columns, column pitch, top row, rise per soil level, row pitch */
const C = 11
const GAP = 2
const PITCH = C + GAP
const Y0 = 62
const RISE = 3
const ROW = C + GAP + 2
/** the bottom row's front face ends here; the image keeps a margin below it */
const H = Y0 + 6 * ROW + C + 2 + 14
/** The sign and the two header lines; month labels sit just above the beds. */
const SIGN_Y = 8
const LINE1_Y = 11
const LINE2_Y = 27
const MONTH_Y = 44
/** No plant under the sign or the header text is drawn higher than this, so they stay readable. */
const CEILING = LINE2_Y + 10 + 3
/** Elsewhere plants may grow up to here. */
const SKY = 6
/** The render's own random stream, apart from the rules' streams. */
const RENDER_COUNTER = 2_000_000
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** The leading emoji of a news line, drawn as a pixel icon. */
const NEWS_ICON: [string, Icon][] = [
  ['⛄', ICONS.snowman],
  ['✨', ICONS.sparkle],
  ['🐦', ICONS.robin],
  ['🌧', ICONS.rain],
  ['🍄', ICONS.mushroom],
  ['🌸', ICONS.spring],
  ['☀️', ICONS.summer],
  ['🍂', ICONS.autumn],
  ['❄️', ICONS.winter],
]
const SEASON_NAME: Record<Season, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' }

export function escapeXml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  )
}

interface Bed {
  date: string
  /** position in date order */
  i: number
  week: number
  weekday: number
  level: Level
  /** top-left corner of the bed's top face */
  x: number
  y: number
}

interface Grid {
  /** every bed, in drawing order: the back row (Sunday) first, then week by week */
  beds: Bed[]
  /** the grid's left and right edges */
  left: number
  right: number
  /** each month's label and the x of the column where it starts */
  months: [string, number][]
}

const DAY_NUMBERS = new Map<string, number>()

/** Days since the epoch, cached: the same dates are laid out on every render. */
function dayNumber(date: string): number {
  let n = DAY_NUMBERS.get(date)
  if (n === undefined) {
    if (DAY_NUMBERS.size > 4000) DAY_NUMBERS.clear()
    n = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
    DAY_NUMBERS.set(date, n)
  }
  return n
}

/**
 * Lays the calendar out as GitHub does: one column per week, Sunday on top, so the oldest column is
 * partial from the bottom and the newest partial from the top. The grid is centred, whether the
 * calendar spans 53 or 54 columns, so nothing reaches past its edges.
 */
function layout(calendar: Record<string, Level>): Grid {
  const dates = Object.keys(calendar).sort()
  const first = dates[0]
  if (first === undefined) return { beds: [], left: 0, right: W, months: [] }
  const { weekday: firstWeekday } = gridPosition({ [first]: 0 }, first)
  const span = dayNumber(dates[dates.length - 1] as string) - dayNumber(first) + firstWeekday
  const columns = Math.floor(span / 7) + 1
  const width = columns * PITCH - GAP
  const x0 = Math.max(0, Math.floor((W - width) / 2))
  const months: [string, number][] = []
  const day0 = dayNumber(first)
  const beds = dates.map((date, i): Bed => {
    const index = dayNumber(date) - day0 + firstWeekday
    const week = Math.floor(index / 7)
    const weekday = index % 7
    const level = calendar[date] as Level
    const x = x0 + week * PITCH
    // a month is labelled over the first column that holds its 1st (GitHub's convention)
    if (date.endsWith('-01')) months.push([MONTHS[Number(date.slice(5, 7)) - 1] as string, x])
    return { date, i, week, weekday, level, x, y: Y0 + weekday * ROW - level * RISE }
  })
  beds.sort((a, b) => a.weekday - b.weekday || a.week - b.week)
  return { beds, left: x0, right: x0 + width, months }
}

interface Summary {
  plants: number
  status: string
}

function summarise(g: Garden, season: Season): Summary {
  let plants = 0
  for (const p of Object.values(g.plants)) if (p.kind !== 'mushroom') plants++
  const status = season === 'winter' ? 'resting under the snow' : g.wateredDay === g.today ? 'watered today' : 'thirsty'
  return { plants, status }
}

/** The month labels, faint, in one path. Labels too close to the next one are dropped. */
function monthLabels(months: [string, number][], left: number, T: Theme): string {
  const key = `${T.dim}|${months.join(';')}`
  let out = MONTH_MEMO.get(key)
  if (out === undefined) {
    if (MONTH_MEMO.size > 100) MONTH_MEMO.clear()
    out = drawMonths(months, left, T)
    MONTH_MEMO.set(key, out)
  }
  return out
}
const MONTH_MEMO = new Map<string, string>()

function drawMonths(months: [string, number][], left: number, T: Theme): string {
  let d = ''
  months.forEach(([name, x], k) => {
    const next = months[k + 1]
    if (next && next[1] - x < textWidth(name) + 6) return
    if (x < left) return
    d += textPath(name, x, MONTH_Y)
  })
  return d ? `<path d="${d}" fill="none" stroke="${T.dim}" opacity=".7"/>` : ''
}

/** A right-aligned header line: an optional icon, then text parts in their colours. Returns its left edge. */
function headerLine(right: number, y: number, icon: Icon | null, parts: [string, string][]): [string, number] {
  const S = 2
  let x = right
  let out = ''
  for (let k = parts.length - 1; k >= 0; k--) {
    const [text, fill] = parts[k] as [string, string]
    out = pixelText(text, x, y, S, fill, 'end') + out
    x -= textWidth(text) * S
  }
  if (icon) {
    x -= 6 + iconWidth(icon) * S
    out = compact(iconRects(icon, x, y, S)) + out
  }
  return [out, x]
}

/** Splits a news line into its pixel icon (for a known leading emoji) and its words. */
function newsParts(news: string): [Icon | null, string] {
  for (const [emoji, icon] of NEWS_ICON) {
    if (news.startsWith(emoji))
      return [
        icon,
        news
          .slice(emoji.length)
          .replace(/^\uFE0F/, '')
          .trim(),
      ]
  }
  return [null, news]
}

/** The beds as a few merged paths: per soil level the front faces, then the tops; then pebbles or snow. */
function beds(all: Bed[], g: Garden, season: Season, lastWeek: number, T: Theme): string {
  const tops: string[][] = [[], [], [], [], []]
  const sides: string[][] = [[], [], [], [], []]
  const pebbles: string[] = []
  const snow: string[] = []
  const lip: string[] = []
  const ice: string[] = []
  let sparkles = ''
  const winter = season === 'winter'
  for (const { i, x, y, level, week, date } of all) {
    sides[level]?.push(`M${x} ${y + C - 2}h${C}v${4 + level * RISE}h-${C}z`)
    tops[level]?.push(`M${x} ${y}h${C}v${C}h-${C}z`)
    if (!winter) {
      if (i % 5 === 0) pebbles.push(`M${x + 2 + (i % 7)} ${y + 3 + (i % 5)}h1v1h-1z`)
      continue
    }
    // one continuous blanket per row: each bed's snow reaches over the gap to the next week
    const wide = week < lastWeek ? C + GAP : C
    snow.push(`M${x} ${y}h${wide}v${C - 2}h-${wide}z`)
    lip.push(`M${x} ${y + C - 2}h${wide}v${2 + (i % 2)}h-${wide}z`)
    if (i % 3 === 0) snow.push(`M${x + (i % 5)} ${y - 1}h${4 + (i % 4)}v1h-${4 + (i % 4)}z`) // a drift above the bed
    if (!level && !g.plants[date] && i % 6 === 1) ice.push(`M${x + 3} ${y + 4}h6v3h-6z`)
    if (i % 9 === 4) {
      const sx = x + (i % 10)
      const sy = y + 2 + (i % 6)
      sparkles += `<rect x="${sx}" y="${sy}" width="1" height="1" fill="${T.ice}"><animate attributeName="opacity" values="0;1;0" dur="${2 + (sx % 3)}s" begin="${(sy % 4) * 0.5}s" repeatCount="indefinite"/></rect>`
    }
  }
  let b = ''
  // rows are drawn back to front, so each row's front face covers the row behind
  for (let lv = 0; lv < 5; lv++) if (sides[lv]?.length) b += `<path d="${sides[lv]?.join('')}" fill="${T.side[lv]}"/>`
  for (let lv = 0; lv < 5; lv++) if (tops[lv]?.length) b += `<path d="${tops[lv]?.join('')}" fill="${T.soil[lv]}"/>`
  if (pebbles.length) b += `<path d="${pebbles.join('')}" fill="${T.dim}" opacity=".35"/>`
  if (snow.length) {
    // the snow is shaded on the front lip, so raised beds still read as raised
    b += `<path d="${lip.join('')}" fill="${T.lip}"/><path d="${snow.join('')}" fill="${T.snow}"/>`
    if (ice.length) b += `<path d="${ice.join('')}" fill="${T.ice}" opacity=".8"/>`
    b += sparkles
  }
  return b
}

/** Scales the newest thing in from nothing, with a small overshoot, once. */
const pop = (x: number, y: number, inner: string): string =>
  `<g transform="translate(${x},${y})"><g><animateTransform attributeName="transform" type="scale" values="0;1.4;1" keyTimes="0;.6;1" dur=".6s" fill="freeze"/>${inner}</g></g>`

const bounce = (x: number, y: number, inner: string): string =>
  `<g transform="translate(${x},${y})"><g><animateTransform attributeName="transform" type="scale" values="0.6;1.08;1" keyTimes="0;.7;1" dur=".8s" fill="freeze"/>${inner}</g></g>`

const flap = (attr: string, values: string): string =>
  `<animate attributeName="${attr}" values="${values}" dur=".35s" repeatCount="indefinite"/>`

/** A butterfly (in `kind`'s colour) or a bee, touring flower heads along `path`. */
function critter(path: string, kind: string, dur: number, begin: number): string {
  const body =
    kind === 'bee'
      ? '<path d="M-2 -1h4v3h-4z" fill="#e3b341"/><path d="M-1 -1h1v3h-1z" fill="#0d1117"/><rect x="-1" y="-3" width="3" height="2" fill="#e6edf3aa"><animate attributeName="height" values="2;0;2" dur=".15s" repeatCount="indefinite"/></rect>'
      : `<rect x="-3" y="-2" width="3" height="3" fill="${kind}">${flap('width', '3;1;3')}${flap('x', '-3;-1;-3')}</rect><rect x="1" y="-2" width="3" height="3" fill="${kind}">${flap('width', '3;1;3')}</rect><path d="M0 -2h1v4h-1z" fill="#30363d"/>`
  return `<g>${body}<animateMotion path="${path}" dur="${+dur.toFixed(2)}s" begin="${begin}s" repeatCount="indefinite"/></g>`
}

/** Small leaf shapes for autumn, a few pixels each. */
const LEAVES = ['M0 0h2v1h-2zM1 1h2v1h-2z', 'M1 0h2v1h-2zM0 1h2v1h-2z', 'M0 0h1v1h-1zM1 1h2v1h-2z'] as const
const LEAF_COLORS = ['#db6d28', '#d29922', '#bd561d'] as const

/**
 * Things drifting down over the whole garden: petals in spring, leaves in autumn, snow in winter, or
 * rain on a day it rained. Only one kind plays at once.
 */
function weather(season: Season, rainy: boolean, T: Theme, r: () => number): string {
  let g = ''
  if (rainy) {
    for (let k = 0; k < 28; k++) {
      const x = Math.round(r() * W)
      const dur = 0.9 + r() * 0.5
      g += `<rect width="1" height="4" fill="#79c0ff" opacity=".45"><animateMotion path="M${x} -6v${H + 12}" dur="${dur.toFixed(1)}s" begin="-${(r() * dur).toFixed(1)}s" repeatCount="indefinite"/></rect>`
    }
    return g
  }
  if (season === 'summer') return ''
  const n = season === 'spring' ? 10 : season === 'autumn' ? 10 : 60
  for (let k = 0; k < n; k++) {
    const x = Math.round(r() * W)
    const dur = 6 + r() * 6
    const sway = Math.round(8 + r() * 16)
    const begin = r() * dur
    const motion = `<animateMotion path="M${x} -4q${sway} ${Math.round(H / 3)} 0 ${Math.round(H / 2)}t0 ${Math.round(H / 2) + 8}" dur="${dur.toFixed(1)}s" begin="-${begin.toFixed(1)}s" repeatCount="indefinite"/>`
    if (season === 'autumn') {
      g += `<path d="${LEAVES[k % 3]}" fill="${LEAF_COLORS[k % 3]}">${motion}</path>`
    } else {
      const [fill, size] = season === 'spring' ? ['#ffc0d9', 2] : [T.snow, 1 + (k % 4 === 0 ? 1 : 0)]
      g += `<rect width="${size}" height="${size}" fill="${fill}" opacity=".85">${motion}</rect>`
    }
  }
  return g
}

export function renderGarden(g: Garden, theme: ThemeName): string {
  const T = THEMES[theme] ?? THEMES.dark
  const season = seasonOf(g.today, g.hemisphere)
  const winter = season === 'winter'
  const r = rng(g.user, g.today, RENDER_COUNTER)
  const grid = layout(g.calendar)
  const all = grid.beds
  const lastWeek = all.reduce((m, b) => Math.max(m, b.week), 0)
  const { plants, status } = summarise(g, season)
  const last = g.last
  const grew = new Set(last?.kind === 'day' ? last.grew : [])
  const sown = new Set(last?.kind === 'day' ? last.sown : [])
  const popped = last?.kind === 'plant' || last?.kind === 'snowman' ? last.date : null

  const signX = grid.left
  let body = sign(winter, T, signX, SIGN_Y)
  const [line1, left1] = headerLine(grid.right, LINE1_Y, ICONS[season], [
    [season, T.text],
    [` · ${status}`, T.dim],
  ])
  body += line1
  let headerLeft = left1
  if (g.news) {
    const [icon, words] = newsParts(g.news)
    const [line2, left2] = headerLine(grid.right, LINE2_Y, icon, [[words, T.dim]])
    body += line2
    headerLeft = Math.min(headerLeft, left2)
  }
  body += monthLabels(grid.months, grid.left, T)
  body += beds(all, g, season, lastWeek, T)
  // the highest a plant may reach at x: below the sign and the header text, open sky elsewhere
  const signRight = signX + SIGN_W
  const ceilingAt = (x: number, reach: number): number =>
    x + reach > signX - 2 && x - reach < signRight + 2
      ? SIGN_Y + SIGN_H + SIGN_POST + 3
      : x + reach > headerLeft - 4
        ? CEILING
        : SKY

  // plants: each distinct sprite is defined once and placed with <use>
  const ids = new Map<string, string>()
  let defs = ''
  const define = (key: string, svg: string): string => {
    let id = ids.get(key)
    if (!id) {
      id = key.startsWith('s') || key === 'r' ? key : `p${ids.size}`
      ids.set(key, id)
      defs += `<g id="${id}">${svg}</g>`
    }
    return id
  }
  const snowmen = new Map(g.winter.snowmen.map((s) => [s.date, s.n]))
  const heads: [number, number, number][] = [] // x, y, stage
  let layer = ''
  for (const bed of all) {
    const ox = bed.x + Math.floor(C / 2)
    const oy = bed.y + C - 3
    const p = g.plants[bed.date]
    if (p) {
      // the tallest stage that still fits below the header
      let drawn: Plant = p
      let art = sprite(drawn, season, T)
      while (drawn.kind !== 'mushroom' && drawn.stage > 1 && oy + art.top < ceilingAt(ox, art.reach)) {
        drawn = { ...drawn, stage: drawn.stage - 1 }
        art = sprite(drawn, season, T)
      }
      if (art.svg) {
        const id = define(`k${spriteKey(drawn, season)}`, art.svg)
        const color = art.svg.includes('currentColor') && p.kind !== 'mushroom' ? ` color="${escapeXml(p.color)}"` : ''
        if (popped === bed.date || sown.has(bed.date)) layer += pop(ox, oy, `<use href="#${id}"${color}/>`)
        else if (grew.has(bed.date)) layer += bounce(ox, oy, `<use href="#${id}"${color}/>`)
        else layer += `<use href="#${id}" x="${ox}" y="${oy}"${color}/>`
      }
      if (drawn.kind !== 'mushroom' && drawn.stage >= 4 && drawn.thirst < 2) {
        heads.push([ox, oy - (HEAD_H[drawn.stage] ?? 0) - 4, drawn.stage])
      }
    }
    const n = snowmen.get(bed.date)
    if (n !== undefined) {
      const id = define(`s${n % 5}`, `<g transform="scale(1.4)">${snowman(n, T)}</g>`)
      if (popped === bed.date) layer += pop(ox, bed.y + C - 2, `<use href="#${id}"/>`)
      else layer += `<use href="#${id}" x="${ox}" y="${bed.y + C - 2}"/>`
    }
  }
  body += `<g clip-path="url(#edge)">${layer}</g>`

  // robins hop about on the day someone scattered birdseed
  if (winter && g.winter.birdsDay === g.today && all.length) {
    const id = define('r', `<g transform="scale(1.5)">${ROBIN}</g>`)
    const open = all.filter((b) => !g.plants[b.date] && !snowmen.has(b.date))
    const spots = open.length >= 5 ? open : all
    for (let k = 0; k < 5; k++) {
      const b = spots[Math.floor(r() * spots.length)] as Bed
      body += `<g transform="translate(${b.x + 6},${b.y + 6})"><g><animateTransform attributeName="transform" type="translate" values="0,0;0,-4;0,0;0,0" keyTimes="0;.15;.3;1" dur="${(1.2 + k * 0.3).toFixed(1)}s" repeatCount="indefinite"/><use href="#${id}"/></g></g>`
    }
  }

  // butterflies and bees tour the biggest healthy flower heads
  if (season === 'spring' || season === 'summer') {
    const top = heads
      .sort((a, b) => b[2] - a[2])
      .slice(0, 8)
      .map(([x, y]) => `${x} ${y}`)
    if (top.length >= 2) {
      const tour = (k: number): string => {
        const pts = [...top.slice(k), ...top.slice(0, k)]
        return `M${pts.join('L')}L${pts[0]}`
      }
      body += critter(tour(0), '#f778ba', top.length * 2.2, 0)
      if (top.length >= 4) body += critter(tour(2), '#79c0ff', top.length * 2.6, 1)
      if (top.length >= 6 || season === 'summer')
        body += critter(tour(Math.min(4, top.length - 1)), 'bee', top.length * 1.4, 0.5)
    }
  }
  // the newest change plays once on load; a watering replaces the drifting weather for that view
  const watering = last?.kind === 'water' && !winter
  const rained = !winter && g.news.startsWith('🌧')
  if (!watering) body += weather(season, rained, T, r)
  if (watering) {
    let drops = ''
    for (let k = 0; k < 70; k++) {
      drops += `<rect x="${Math.round(r() * W)}" y="${20 + Math.round(r() * (H - 30))}" width="1" height="6" fill="#79c0ff"/>`
    }
    body += `<g opacity="0"><animate attributeName="opacity" values="0;.6;0" dur="1.2s" fill="freeze"/>${compact(drops)}</g>`
  }
  const bg = winter ? T.winterBg : T.bg
  if (last?.kind === 'day') {
    body += `<rect width="100%" height="100%" fill="${bg}" opacity="0"><animate attributeName="opacity" values=".8;0" dur="1s" fill="freeze"/></rect>`
  }

  const title = `commit-garden for @${escapeXml(g.user)}`
  const desc = `${SEASON_NAME[season]}. ${plants} plants, ${escapeXml(status)}.${g.news ? ` ${escapeXml(newsParts(g.news)[1])}` : ''}`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img">` +
    `<title>${title}</title><desc>${desc}</desc>` +
    `<defs><clipPath id="edge"><rect width="${W}" height="${H}" rx="6"/></clipPath>${defs}</defs>` +
    `<rect width="100%" height="100%" fill="${bg}" rx="6"/>${body}</svg>`
  )
}
