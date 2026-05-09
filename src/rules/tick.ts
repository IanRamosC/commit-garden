import { freeBeds, growAll, newPlant, water } from './actions'
import { addDays, daysBetween, rollCalendar, seasonOf } from './calendar'
import { RULES, type Rules } from './config'
import { pick, rng } from './random'
import type { Garden, Hemisphere, Level, Plant } from './types'

/** A new garden: one seed per active day of the last `creationLookback` days, watered once. */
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
  for (let i = RULES.creationLookback - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    if ((calendar[date] ?? 0) > 0) g.plants[date] = newPlant(r)
  }
  if (!winter) growAll(g)
  g.counter = 1
  return g
}

const SEASON_ICON = { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' } as const

/** Beds one step away on the contribution grid (same week or the next/previous, weekday +-1). */
function neighbours(date: string, calendar: Record<string, Level>): string[] {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  const out: string[] = []
  for (let dw = -1; dw <= 1; dw++) {
    for (let dd = -1; dd <= 1; dd++) {
      if ((dw === 0 && dd === 0) || weekday + dd < 0 || weekday + dd > 6) continue
      const other = addDays(date, dw * 7 + dd)
      if (other in calendar) out.push(other)
    }
  }
  return out
}

const stageOf = (p: Plant): number => (p.kind === 'mushroom' ? 0 : p.stage)

/** Applies design 4.4 steps 1-5 and 7 for `g.today`, then moves on to the next day. */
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

  // 3. thirst and loss, 4. self-sowing
  for (const date of Object.keys(g.plants)) {
    const p = g.plants[date] as Plant
    if (p.kind === 'mushroom') {
      p.age++
      if (p.age >= rules.mushroomDays) delete g.plants[date]
      continue
    }
    if (winter) continue
    if (parched && p.stage > 0) p.thirst = Math.min(3, p.thirst + 1) as 0 | 1 | 2 | 3
    if (parched && p.thirst >= 3 && r() < rules.lossChance) {
      g.plants[date] = { kind: 'mushroom', age: 0 }
      mushrooms++
      continue
    }
    if (p.stage >= 5 && !p.thirst && r() < rules.sow[season]) {
      // neighbours are only worked out once the seed is actually dropped (the full-garden hot path)
      const free = neighbours(date, g.calendar).filter((d) => !(d in g.plants))
      if (free.length) {
        const target = pick(r, free)
        g.plants[target] = newPlant(
          r,
          p.kind === 'tree'
            ? { kind: 'tree', species: p.species, color: p.color }
            : { kind: 'flower', species: p.species, color: p.gold ? undefined : p.color },
        )
        sown.push(target)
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
 * Brings a stored garden up to `today`. Only the last `catchUpCap` days are simulated; earlier
 * ones are rest (thirst reset). The fresh calendar is installed first so owner's seeds find their beds.
 */
export function catchUp(g: Garden, today: string, fresh: Record<string, Level>): void {
  const gap = daysBetween(g.today, today)
  if (gap > RULES.catchUpCap) {
    g.today = addDays(today, -RULES.catchUpCap)
    g.dryStreak = 0
    for (const p of Object.values(g.plants)) if (p.kind !== 'mushroom') p.thirst = 0
  }
  g.calendar = fresh
  while (g.today < today) tickDay(g)
  rollCalendar(g, fresh)
}
