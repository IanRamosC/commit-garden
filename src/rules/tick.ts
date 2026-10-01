import { freeBeds, newPlant, water } from './actions'
import { addDays, daysBetween, rollCalendar, seasonOf } from './calendar'
import { RULES, type Rules } from './config'
import { pick, rng } from './random'
import type { Garden, Hemisphere, Level, Plant } from './types'

/**
 * The stage a new garden gives the plant of an active day `age` days old: older and busier days have
 * had more summers, so they are bigger, but never beyond what their soil allows. A day in the current
 * winter is still a seed under the snow.
 */
export function creationStage(level: Level, age: number, r: () => number, rules: Rules = RULES): number {
  const max = rules.maxStage[level] as number
  // about a stage a week at first, slowing down: a few weeks make a flower, a season makes a giant
  const grown = Math.sqrt(age / 7) * rules.creationGrowth + (level >= 3 ? 1 : 0) + r()
  return Math.max(age > 0 ? 1 : 0, Math.min(max, Math.floor(grown)))
}

/**
 * A new garden: one plant per active day of the whole calendar, sized by its age and soil
 * (`creationStage`). Nothing is thirsty, and it counts as watered today outside winter.
 */
export function createGarden(user: string, today: string, calendar: Record<string, Level>, h: Hemisphere): Garden {
  const winter = seasonOf(today, h) === 'winter'
  const g: Garden = {
    user,
    hemisphere: h,
    today,
    calendar,
    plants: {},
    wateredDay: winter ? null : today,
    dryStreak: 0,
    winter: { snowmen: [], built: 0, birdsDay: null },
    news: '',
    last: null,
    counter: 0,
  }
  const r = rng(user, today, 0)
  // the current winter began at most 3 months ago: days since then haven't grown
  const winterStart = winter ? addDays(today, -91) : today
  for (const date of Object.keys(calendar).sort()) {
    const level = calendar[date] ?? 0
    if (level <= 0 || date > today) continue
    const p = newPlant(r)
    const age = daysBetween(date, today)
    const asleep = winter && date > winterStart && seasonOf(date, h) === 'winter'
    if (p.kind !== 'mushroom') p.stage = asleep ? 0 : creationStage(level, winter ? age : age + 1, r)
    g.plants[date] = p
  }
  g.counter = 1
  return g
}

const SEASON_ICON = { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' } as const

const DAY_MS = 86_400_000
const DAY_NUMBERS = new Map<string, number>()

/** Days since the epoch (the epoch was a Thursday), cached: the same dates come up every tick. */
function dayNumber(date: string): number {
  let n = DAY_NUMBERS.get(date)
  if (n === undefined) {
    if (DAY_NUMBERS.size > 4000) DAY_NUMBERS.clear()
    n = Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
    DAY_NUMBERS.set(date, n)
  }
  return n
}

/** Whether two beds touch on the contribution grid (weeks are columns starting on Sunday). */
function adjacent(a: string, b: string): boolean {
  const na = dayNumber(a)
  const nb = dayNumber(b)
  const wa = (na + 4) % 7 // weekday, 0 = Sunday
  const wb = (nb + 4) % 7
  return a !== b && Math.abs(wb - wa) <= 1 && Math.abs((nb - wb) / 7 - (na - wa) / 7) <= 1
}

/** Beds with no plant and no snowman, in calendar order. */
function openBeds(g: Garden): string[] {
  const snowmen = new Set(g.winter.snowmen.map((m) => m.date))
  const open: string[] = []
  for (const date in g.calendar) if (!(date in g.plants) && !snowmen.has(date)) open.push(date)
  return open
}

const stageOf = (p: Plant): number => (p.kind === 'mushroom' ? 0 : p.stage)

/** Runs one day of the rules for `g.today` (growth, rain, thirst, loss, self-sowing), then moves on to the next day. */
export function tickDay(g: Garden, rules: Rules = RULES): void {
  const today = g.today
  const season = seasonOf(today, g.hemisphere)
  const winter = season === 'winter'
  const r = rng(g.user, today, 1_000_000)
  const grew: string[] = []
  const sown: string[] = []
  let mushrooms = 0

  // 1. rain counts as the day's watering, growth included
  let rained = false
  const rainDraw = r()
  if (g.wateredDay !== today && rainDraw < rules.rain[season]) {
    const dates = Object.keys(g.plants)
    const before = dates.map((d) => stageOf(g.plants[d] as Plant))
    water(g)
    rained = true
    dates.forEach((d, i) => {
      if (stageOf(g.plants[d] as Plant) > (before[i] as number)) grew.push(d)
    })
  }

  // 2. dryness
  const dry = g.wateredDay !== today
  g.dryStreak = dry && !winter ? g.dryStreak + 1 : 0
  const parched = dry && g.dryStreak >= 2

  // 3. thirst and loss, 4. self-sowing (no draw is spent where nothing can be sown)
  const sowChance = rules.sow[season]
  // open beds are listed only once a seed is actually about to fall, so a quiet season pays nothing
  // and a full garden (the common neglected case) never searches for a neighbour
  let open: string[] | null = null
  for (const date of Object.keys(g.plants)) {
    const p = g.plants[date] as Plant
    if (p.kind === 'mushroom') {
      p.age++
      if (p.age >= rules.mushroomDays) {
        delete g.plants[date]
        if (open && date in g.calendar) open.push(date)
      }
      continue
    }
    if (winter) continue
    if (parched && p.stage > 0) p.thirst = Math.min(3, p.thirst + 1) as 0 | 1 | 2 | 3
    if (parched && p.thirst >= 3 && r() < rules.lossChance) {
      g.plants[date] = { kind: 'mushroom', age: 0 }
      mushrooms++
      continue
    }
    if (sowChance > 0 && p.stage >= 5 && !p.thirst && r() < sowChance) {
      open ??= openBeds(g)
      const free = open.filter((d) => adjacent(date, d))
      if (free.length) {
        const target = pick(r, free)
        g.plants[target] = newPlant(
          r,
          p.kind === 'tree'
            ? { kind: 'tree', species: p.species, color: p.color }
            : { kind: 'flower', species: p.species, color: p.gold ? undefined : p.color },
        )
        sown.push(target)
        open.splice(open.indexOf(target), 1)
      }
    }
  }

  // 5. the owner's seed for this day
  if (!winter && (g.calendar[today] ?? 0) > 0) {
    const own = today in g.calendar && !(today in g.plants) && !g.winter.snowmen.some((s) => s.date === today)
    const free = own ? [] : freeBeds(g)
    if (own || free.length) {
      const target = own ? today : pick(r, free)
      g.plants[target] = newPlant(r)
      sown.push(target)
    }
  }

  g.today = addDays(today, 1)
  g.counter = 0
  const next = seasonOf(g.today, g.hemisphere)
  if (next === 'spring' && season === 'winter') {
    g.winter.snowmen = []
    g.winter.built = 0
  }

  // 7. news
  g.news =
    next !== season
      ? `${SEASON_ICON[next]} ${next} has arrived`
      : rained
        ? '🌧 it rained overnight: nobody needed to water'
        : mushrooms
          ? `🍄 ${mushrooms} forgotten plant${mushrooms > 1 ? 's' : ''} turned into mushrooms`
          : sown.length
            ? `${sown.length} seed${sown.length > 1 ? 's' : ''} fell and took root`
            : ''
  g.last = { kind: 'day', grew, sown }
}

/**
 * Brings a stored garden up to `today`, exactly as if it had been viewed every day. Each simulated
 * day sees its own calendar window (the 371 days ending on the next day, taken from `fresh`) and the
 * calendar is rolled after the tick. Only the last `catchUpCap` days are simulated; earlier ones are
 * rest (thirst reset), and the winter props are cleared if the jump lands outside winter.
 */
export function catchUp(g: Garden, today: string, fresh: Record<string, Level>): void {
  if (daysBetween(g.today, today) > RULES.catchUpCap) {
    g.today = addDays(today, -RULES.catchUpCap)
    g.dryStreak = 0
    for (const date in g.plants) {
      const p = g.plants[date] as Plant
      if (p.kind !== 'mushroom') p.thirst = 0
    }
    if (seasonOf(g.today, g.hemisphere) !== 'winter') {
      g.winter.snowmen = []
      g.winter.built = 0
    }
  }
  if (g.today >= today) return
  const size = RULES.calendarDays
  // the window ending on `end`: the dates of `fresh` among the `size` days up to it. The right edge is
  // appended and the left dropped as it slides, so the dates stay in order.
  let end = addDays(g.today, 1)
  const window: Record<string, Level> = {}
  for (let d = addDays(end, 1 - size); d <= end; d = addDays(d, 1)) {
    if (d in fresh) window[d] = fresh[d] as Level
  }
  let first = true
  for (;;) {
    g.calendar = window
    tickDay(g)
    if (first) {
      rollCalendar(g, window) // the stored calendar may be older than one day: prune everything off the grid
      first = false
    } else {
      // the window slid by one day: only the date that left the left edge can be dropped
      const gone = addDays(end, -size)
      delete g.plants[gone]
      if (g.winter.snowmen.length) g.winter.snowmen = g.winter.snowmen.filter((m) => m.date !== gone)
    }
    if (g.today >= today) break
    end = addDays(end, 1)
    delete window[addDays(end, -size)]
    if (end in fresh) window[end] = fresh[end] as Level
  }
  rollCalendar(g, window)
}
