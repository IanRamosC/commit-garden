import { seasonOf } from './calendar'
import { RULES } from './config'
import { pick, rng } from './random'
import type { Garden, Plant } from './types'

type Inherit = Partial<Extract<Plant, { kind: 'flower' | 'tree' }>>

/** A fresh seed. `inherit` fixes the kind, species or colour (self-sowing, golden seeds). */
export function newPlant(r: () => number, inherit: Inherit = {}): Plant {
  const kind = inherit.kind ?? (r() < RULES.treeShare ? 'tree' : 'flower')
  const color = inherit.color ?? pick(r, RULES.flowerColors)
  if (kind === 'tree') {
    const species =
      inherit.species === 'oak' || inherit.species === 'pine' ? inherit.species : pick(r, ['pine', 'oak'] as const)
    return { kind: 'tree', species, stage: 0, color, thirst: 0, gold: false }
  }
  const species =
    inherit.species && inherit.species !== 'oak' && inherit.species !== 'pine'
      ? inherit.species
      : pick(r, RULES.flowerSpecies)
  return { kind: 'flower', species, stage: 0, color, thirst: 0, gold: inherit.gold ?? false }
}

/** Beds with neither a plant nor a snowman, oldest first. */
export function freeBeds(g: Garden): string[] {
  const snowmen = new Set(g.winter.snowmen.map((s) => s.date))
  return Object.keys(g.calendar)
    .sort()
    .filter((date) => !(date in g.plants) && !snowmen.has(date))
}

/** The day's first watering: every living plant grows and loses its thirst. */
export function growAll(g: Garden): void {
  const season = seasonOf(g.today, g.hemisphere)
  const bonus = season === 'summer' ? 1 : season === 'autumn' ? -1 : 0
  for (const date in g.plants) {
    const p = g.plants[date] as Plant
    if (p.kind === 'mushroom') continue
    const level = g.calendar[date] ?? 0
    const max = p.gold ? 7 : RULES.maxStage[level]
    const step = Math.max(p.thirst ? 1 : 0, (level >= 3 ? 2 : 1) + bonus)
    // never below the current stage: a plant taller than its soil allows stays as it is
    p.stage = Math.max(p.stage, Math.min(max, p.stage + step))
    p.thirst = 0
  }
}

export function plant(g: Garden): boolean {
  const free = freeBeds(g)
  if (!free.length) return false
  const r = rng(g.user, g.today, g.counter)
  g.counter++
  const date = pick(r, free)
  if (seasonOf(g.today, g.hemisphere) === 'winter') {
    g.winter.built++
    if (g.winter.snowmen.length >= RULES.maxSnowmen) g.winter.snowmen.shift()
    g.winter.snowmen.push({ date, n: g.winter.built })
    g.last = { kind: 'snowman', date }
    g.news = `⛄ someone built a snowman (${g.winter.built} this winter)`
    return true
  }
  const gold = r() < RULES.goldChance
  g.plants[date] = gold ? newPlant(r, { kind: 'flower', species: 'poppy', color: RULES.gold, gold: true }) : newPlant(r)
  g.news = gold ? '✨ someone planted a golden seed' : ''
  g.last = { kind: 'plant', date }
  return true
}

export function water(g: Garden): boolean {
  g.counter++
  g.news = ''
  if (seasonOf(g.today, g.hemisphere) === 'winter') {
    g.winter.birdsDay = g.today
    g.news = '🐦 someone scattered birdseed: the robins came'
    g.last = { kind: 'birds' }
    return true
  }
  if (g.wateredDay !== g.today) {
    g.wateredDay = g.today
    growAll(g)
  }
  g.last = { kind: 'water' }
  return true
}
