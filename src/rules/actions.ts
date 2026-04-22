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

function freeBeds(g: Garden): string[] {
  const snowmen = new Set(g.winter.snowmen.map((s) => s.date))
  return Object.keys(g.calendar)
    .sort()
    .filter((date) => !(date in g.plants) && !snowmen.has(date))
}

/** The day's first watering: every living plant grows and loses its thirst. */
export function growAll(g: Garden): void {
  const season = seasonOf(g.today, g.hemisphere)
  const bonus = season === 'summer' ? 1 : season === 'autumn' ? -1 : 0
  for (const [date, p] of Object.entries(g.plants)) {
    if (p.kind === 'mushroom') continue
    const level = g.calendar[date] ?? 0
    const max = p.gold ? 7 : RULES.maxStage[level]
    const step = Math.max(p.thirst ? 1 : 0, (level >= 3 ? 2 : 1) + bonus)
    p.stage = Math.min(max, p.stage + step)
    p.thirst = 0
  }
}
