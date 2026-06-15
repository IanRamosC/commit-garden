// Draws a garden as an SVG string: the wooden sign and status line, the raised beds, the plants,
// the season's weather and critters, and a one-time animation for the newest change.
// Pure and deterministic: the same garden and theme always give the same bytes.
import { daysBetween, gridPosition, seasonOf } from '../rules/calendar'
import { rng } from '../rules/random'
import type { Garden, Level, Plant, Season } from '../rules/types'
import { compact } from './compact'
import { HEAD_H, ROBIN, snowman, sprite, spriteKey } from './sprites'
import { THEMES, type Theme, type ThemeName } from './themes'

const W = 760
const H = 225
/** bed size, gap between columns, left edge, top row, rise per soil level, row pitch */
const C = 12
const GAP = 2
/** the grid's left edge; a calendar that starts mid-week spans 54 columns and shifts left to fit */
const X0 = 20
const Y0 = 92
const RISE = 3
const ROW = C + GAP + 2
/** No plant is drawn higher than this, so the sign and the news line stay readable. */
const CEILING = 52
/** The render's own random stream, apart from the rules' streams. */
const RENDER_COUNTER = 2_000_000

const ICON: Record<Season, string> = { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' }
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

/** Every bed with its position, in drawing order: the back row (Sunday) first, then week by week. */
function layout(calendar: Record<string, Level>): Bed[] {
  const dates = Object.keys(calendar).sort()
  const first = dates[0]
  if (first === undefined) return []
  const { weekday: firstWeekday } = gridPosition({ [first]: 0 }, first)
  const span = daysBetween(first, dates[dates.length - 1] as string) + firstWeekday
  const columns = Math.floor(span / 7) + 1
  const x0 = Math.max(0, Math.min(X0, W - (columns * (C + GAP) - GAP)))
  const beds = dates.map((date, i): Bed => {
    const index = daysBetween(first, date) + firstWeekday
    const week = Math.floor(index / 7)
    const weekday = index % 7
    const level = calendar[date] as Level
    return { date, i, week, weekday, level, x: x0 + week * (C + GAP), y: Y0 + weekday * ROW - level * RISE }
  })
  return beds.sort((a, b) => a.weekday - b.weekday || a.week - b.week)
}

/** 1 on the first day of the season. */
function dayOfSeason(g: Garden, season: Season): number {
  let month = Number(g.today.slice(5, 7)) - 1
  let year = Number(g.today.slice(0, 4))
  for (let k = 0; k < 2; k++) {
    const prev = (month + 11) % 12
    if (seasonOf(`2000-${String(prev + 1).padStart(2, '0')}-01`, g.hemisphere) !== season) break
    if (prev === 11) year--
    month = prev
  }
  const start = `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-01`
  return daysBetween(start, g.today) + 1
}

interface Summary {
  plants: number
  giants: number
  status: string
}

function summarise(g: Garden, season: Season): Summary {
  let plants = 0
  let giants = 0
  let thirsty = 0
  for (const p of Object.values(g.plants)) {
    if (p.kind === 'mushroom') continue
    plants++
    if (p.stage >= 5) giants++
    if (p.thirst) thirsty++
  }
  const status =
    season === 'winter'
      ? 'resting under the snow'
      : g.wateredDay === g.today
        ? 'watered today'
        : thirsty
          ? `${thirsty} thirsty`
          : 'needs water today'
  return { plants, giants, status }
}

function sign(season: Season, T: Theme): string {
  let s =
    '<path d="M14 8h170v24h-170z" fill="#8b5a2b"/><path d="M14 30h170v3h-170zM18 12h2v2h-2zM178 12h2v2h-2zM96 33h6v20h-6z" fill="#5c3b1c"/>' +
    '<text x="99" y="25" text-anchor="middle" class="big" style="fill:#fff4dc">tend my garden</text>'
  if (season === 'winter') {
    s += `<path d="M12 5h174v4h-174zM20 4h30v1h-30zM120 4h40v1h-40z" fill="${T.snow}"/>`
    s += `<path d="M30 33h2v3h-2zM58 33h2v5h-2zM61 33h1v2h-1zM140 33h2v4h-2zM166 33h1v3h-1z" fill="${T.ice}"/>`
  }
  return s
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

/** Things drifting down over the whole garden: petals in spring, leaves in autumn, snow in winter. */
function weather(season: Season, T: Theme, r: () => number): string {
  if (season === 'summer') return ''
  const [fill, n, size] =
    season === 'spring' ? ['#ffc0d9', 10, 2] : season === 'autumn' ? ['#db6d28', 18, 2] : [T.snow, 60, 1]
  let g = ''
  for (let k = 0; k < n; k++) {
    const x = Math.round(r() * W)
    const dur = 5 + r() * 6
    const sway = Math.round(8 + r() * 16)
    const begin = r() * dur
    g += `<rect width="${size}" height="${size}" fill="${fill}" opacity=".85"><animateMotion path="M${x} -4q${sway} ${H / 3} 0 ${H / 2}t0 ${H / 2 + 8}" dur="${dur.toFixed(1)}s" begin="-${begin.toFixed(1)}s" repeatCount="indefinite"/></rect>`
  }
  return g
}

export function renderGarden(g: Garden, theme: ThemeName): string {
  const T = THEMES[theme] ?? THEMES.dark
  const season = seasonOf(g.today, g.hemisphere)
  const winter = season === 'winter'
  const r = rng(g.user, g.today, RENDER_COUNTER)
  const all = layout(g.calendar)
  const lastWeek = all.reduce((m, b) => Math.max(m, b.week), 0)
  const { plants, giants, status } = summarise(g, season)
  const last = g.last
  const grew = new Set(last?.kind === 'day' ? last.grew : [])
  const sown = new Set(last?.kind === 'day' ? last.sown : [])
  const popped = last?.kind === 'plant' || last?.kind === 'snowman' ? last.date : null

  let body = sign(season, T)
  body += `<text x="${W - 20}" y="24" text-anchor="end">day ${dayOfSeason(g, season)} · ${ICON[season]} ${season} · ${plants} plants · ${giants} giants · ${escapeXml(status)}</text>`
  if (g.news) body += `<text x="${W - 20}" y="44" text-anchor="end">${escapeXml(g.news)}</text>`
  body += beds(all, g, season, lastWeek, T)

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
    const ox = bed.x + C / 2
    const oy = bed.y + C - 3
    const p = g.plants[bed.date]
    if (p) {
      // the tallest stage that still fits below the header
      let drawn: Plant = p
      let art = sprite(drawn, season, T)
      while (drawn.kind !== 'mushroom' && drawn.stage > 1 && oy + art.top < CEILING) {
        drawn = { ...drawn, stage: drawn.stage - 1 }
        art = sprite(drawn, season, T)
      }
      if (art.svg) {
        const id = define(`k${spriteKey(drawn, season)}`, art.svg)
        const color = art.svg.includes('currentColor') && p.kind !== 'mushroom' ? ` color="${p.color}"` : ''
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
  body += weather(season, T, r)

  // the newest change plays once on load
  if (last?.kind === 'water' && !winter) {
    let drops = ''
    for (let k = 0; k < 70; k++) {
      drops += `<rect x="${Math.round(r() * W)}" y="${30 + Math.round(r() * 170)}" width="1" height="6" fill="#79c0ff"/>`
    }
    body += `<g opacity="0"><animate attributeName="opacity" values="0;.6;0" dur="1.2s" fill="freeze"/>${compact(drops)}</g>`
  }
  const bg = winter ? T.winterBg : T.bg
  if (last?.kind === 'day') {
    body += `<rect width="100%" height="100%" fill="${bg}" opacity="0"><animate attributeName="opacity" values=".8;0" dur="1s" fill="freeze"/></rect>`
  }

  const title = `commit-garden for @${escapeXml(g.user)}`
  const desc = `${SEASON_NAME[season]}. ${plants} plants, ${giants} giants, ${escapeXml(status)}.`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img">` +
    `<title>${title}</title><desc>${desc}</desc>` +
    `<style>text{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;fill:${T.dim}}.big{font-size:14px;fill:${T.text}}</style>` +
    `<defs><clipPath id="edge"><rect width="${W}" height="${H}" rx="6"/></clipPath>${defs}</defs>` +
    `<rect width="100%" height="100%" fill="${bg}" rx="6"/>${body}</svg>`
  )
}
