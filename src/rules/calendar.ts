import type { Garden, Hemisphere, Level, Season } from './types'

const DAY_MS = 86_400_000

function toUtc(iso: string): number {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function addDays(iso: string, n: number): string {
  return new Date(toUtc(iso) + n * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS)
}

const NORTH: Season[] = [
  'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
  'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
] // prettier-ignore

export function seasonOf(iso: string, h: Hemisphere): Season {
  const month = Number(iso.slice(5, 7)) - 1
  return NORTH[h === 'north' ? month : (month + 6) % 12] as Season
}

/** Replaces the calendar and drops plants and snowmen whose date left the grid. */
export function rollCalendar(g: Garden, fresh: Record<string, Level>): void {
  g.calendar = fresh
  for (const date of Object.keys(g.plants)) {
    if (!(date in fresh)) delete g.plants[date]
  }
  g.winter.snowmen = g.winter.snowmen.filter((s) => s.date in fresh)
}

/** Week 0 is the oldest column; weekday 0 is Sunday, as on GitHub. */
export function gridPosition(calendar: Record<string, Level>, date: string): { week: number; weekday: number } {
  const first = Object.keys(calendar).sort()[0] ?? date
  const firstWeekday = new Date(toUtc(first)).getUTCDay()
  const index = daysBetween(first, date) + firstWeekday
  return { week: Math.floor(index / 7), weekday: index % 7 }
}
