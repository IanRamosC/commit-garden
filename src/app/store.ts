// The storage interface every adapter implements (design 5.5, 5.9), and the guarded read-modify-write
// that every garden change goes through.
import type { ThemeName } from '../render/themes'
import { addDays } from '../rules/calendar'
import type { Garden } from '../rules/types'

/**
 * A stored garden. `svgDark` and `svgLight` cache each theme's image for this `version`; the empty
 * string means that theme hasn't been rendered since the last change (design 5.5, R17).
 */
export type Row = { garden: Garden; svgDark: string; svgLight: string; version: number; lastViewedDay: string }

/** What a save writes: the garden and its view day. The cached SVGs are cleared, never written. */
export type GardenChange = Pick<Row, 'garden' | 'lastViewedDay'>

export interface Store {
  getGarden(user: string): Promise<Row | null>
  /** false if the garden already exists; a new garden adds one to the stored count */
  insertGarden(user: string, row: Omit<Row, 'version'>): Promise<boolean>
  /**
   * UPDATE … WHERE version = expectedVersion; false on conflict. Bumps the version and clears both
   * cached SVGs to ''. last_viewed_day never moves back.
   */
  saveGarden(user: string, row: GardenChange, expectedVersion: number): Promise<boolean>
  /**
   * Caches one theme's SVG, only while the garden is still at `version` and that theme's cache is
   * empty; false otherwise. Doesn't bump the version, so ETags stay valid.
   */
  saveSvg(user: string, theme: ThemeName, version: number, svg: string): Promise<boolean>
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
 * Applies `fn` to the stored garden and saves it, guarded by the version column. Nothing is rendered:
 * the save clears both cached SVGs and each theme is drawn on its next view. On a conflict (another
 * change landed between the read and the write) it re-reads and retries, up to MAX_RETRIES times, so
 * two clicks at the same moment never lose a plant.
 */
export async function mutate(
  store: Store,
  user: string,
  fn: (g: Garden) => boolean,
): Promise<'ok' | 'unchanged' | 'missing'> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const row = await store.getGarden(user)
    if (!row) return 'missing'
    if (!fn(row.garden)) return 'unchanged'
    if (await store.saveGarden(user, row, row.version)) return 'ok'
  }
  throw new Error(`mutate: version conflict on ${user} after ${MAX_RETRIES} retries`)
}
