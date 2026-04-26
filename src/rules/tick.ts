import { newPlant, growAll } from './actions'
import { addDays, seasonOf } from './calendar'
import { RULES } from './config'
import { rng } from './random'
import type { Garden, Hemisphere, Level } from './types'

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
