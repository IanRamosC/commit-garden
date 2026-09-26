// The storage interface every adapter implements (design 5.5, 5.9), and the guarded read-modify-write
// that every garden change goes through.
import { addDays } from '../rules/calendar'
import type { Garden } from '../rules/types'

export type Row = { garden: Garden; svgDark: string; svgLight: string; version: number; lastViewedDay: string }

export interface Store {
  getGarden(user: string): Promise<Row | null>
  /** false if the garden already exists; a new garden adds one to the stored count */
  insertGarden(user: string, row: Omit<Row, 'version'>): Promise<boolean>
  /** UPDATE … WHERE version = expectedVersion; false on conflict. last_viewed_day never moves back. */
  saveGarden(user: string, row: Row, expectedVersion: number): Promise<boolean>
  /** writes only if last_viewed_day < day */
  markViewed(user: string, day: string): Promise<void>
  /** the count kept in `meta` under `gardens`; without one, counts the table once and stores it */
  countGardens(): Promise<number>
  /** upsert, returns the new count */
  bumpLimit(day: string, garden: string, actor: string, action: string): Promise<number>
  sumLimits(day: string, garden: string, action: string): Promise<number>
  /** one actor's count, 0 when there is no row */
  getLimit(day: string, garden: string, actor: string, action: string): Promise<number>
  getMissing(user: string): Promise<string | null>
  setMissing(user: string, untilDay: string): Promise<void>
  getMeta(key: string): Promise<string | null>
  setMeta(key: string, value: string): Promise<void>
  incrementMeta(key: string): Promise<number>
  /**
   * deletes gardens unseen for PRUNE_AFTER_DAYS, and limit, missing-user and dated meta rows older than
   * KEEP_ROWS_DAYS, then recounts the gardens into `meta`, all in one transaction
   */
  housekeeping(today: string): Promise<void>
}

export const PRUNE_AFTER_DAYS = 90
export const KEEP_ROWS_DAYS = 2
export const MAX_RETRIES = 5

/** The first day each kind of row is kept on `today`; anything earlier is pruned. */
export function housekeepingCutoffs(today: string): { gardens: string; rows: string } {
  return { gardens: addDays(today, -PRUNE_AFTER_DAYS), rows: addDays(today, -KEEP_ROWS_DAYS) }
}

/**
 * Applies `fn` to the stored garden and saves it with fresh SVGs, guarded by the version column. On a
 * conflict (another change landed between the read and the write) it re-reads and retries, up to
 * MAX_RETRIES times, so two clicks at the same moment never lose a plant.
 */
export async function mutate(
  store: Store,
  user: string,
  fn: (g: Garden) => boolean,
  render: (g: Garden) => [dark: string, light: string],
): Promise<'ok' | 'unchanged' | 'missing'> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const row = await store.getGarden(user)
    if (!row) return 'missing'
    if (!fn(row.garden)) return 'unchanged'
    const [svgDark, svgLight] = render(row.garden)
    if (await store.saveGarden(user, { ...row, svgDark, svgLight }, row.version)) return 'ok'
  }
  throw new Error(`mutate: version conflict on ${user} after ${MAX_RETRIES} retries`)
}
