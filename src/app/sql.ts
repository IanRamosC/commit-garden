import type { Row } from './store'

/**
 * The `meta` key that holds the number of gardens, so the ceiling check reads one row instead of
 * counting the table (D1 bills rows scanned). It has no date, so housekeeping never prunes it.
 */
export const GARDEN_COUNT_KEY = 'gardens'

// The statements both stores prepare. Every value is a bound parameter (`?`); nothing is interpolated.
export const SQL = {
  getGarden: 'SELECT state, svg_dark, svg_light, version, last_viewed_day FROM gardens WHERE user = ?',
  insertGarden:
    'INSERT INTO gardens (user, created_at, last_viewed_day, state, svg_dark, svg_light, version) ' +
    'VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT (user) DO NOTHING',
  // A change clears both cached SVGs ('' = not rendered for this version); each view renders its theme.
  saveGarden:
    "UPDATE gardens SET state = ?, svg_dark = '', svg_light = '', last_viewed_day = max(last_viewed_day, ?), " +
    'version = version + 1 WHERE user = ? AND version = ?',
  // One fixed statement per theme, so no column name ever comes from input. No version bump.
  saveSvgDark: "UPDATE gardens SET svg_dark = ? WHERE user = ? AND version = ? AND svg_dark = ''",
  saveSvgLight: "UPDATE gardens SET svg_light = ? WHERE user = ? AND version = ? AND svg_light = ''",
  markViewed: 'UPDATE gardens SET last_viewed_day = ? WHERE user = ? AND last_viewed_day < ?',
  countGardens: 'SELECT count(*) AS n FROM gardens',
  // Recounts into meta: on the first read with no stored count, and after housekeeping's prune.
  storeGardenCount:
    'INSERT INTO meta (key, value) SELECT ?, CAST(count(*) AS TEXT) FROM gardens WHERE true ' +
    'ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  // Runs right after insertGarden: counts the garden only if the insert added a row, and only once a
  // count is stored (until then the first read counts the table).
  bumpGardenCount: 'UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = ? AND changes() = 1',
  bumpLimit:
    'INSERT INTO action_limits (day, garden, actor, action, count) VALUES (?, ?, ?, ?, 1) ' +
    'ON CONFLICT (day, garden, actor, action) DO UPDATE SET count = count + 1 RETURNING count',
  sumLimits: 'SELECT coalesce(sum(count), 0) AS n FROM action_limits WHERE day = ? AND garden = ? AND action = ?',
  getLimit:
    'SELECT coalesce(sum(count), 0) AS n FROM action_limits WHERE day = ? AND garden = ? AND actor = ? AND action = ?',
  getMissing: 'SELECT until_day FROM missing_users WHERE user = ?',
  setMissing:
    'INSERT INTO missing_users (user, until_day) VALUES (?, ?) ON CONFLICT (user) DO UPDATE SET until_day = excluded.until_day',
  getMeta: 'SELECT value FROM meta WHERE key = ?',
  setMeta: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  incrementMeta:
    "INSERT INTO meta (key, value) VALUES (?, '1') " +
    'ON CONFLICT (key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) RETURNING value',
  pruneGardens: 'DELETE FROM gardens WHERE last_viewed_day < ?',
  pruneLimits: 'DELETE FROM action_limits WHERE day < ?',
  pruneMissing: 'DELETE FROM missing_users WHERE until_day < ?',
  // Only dated keys ("created:2026-07-05") age out; switches without a date stay.
  pruneMeta: "DELETE FROM meta WHERE key GLOB '*:[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(key, -10) < ?",
} as const

/** The stored columns of a garden row, as both drivers return them. */
export type GardenColumns = {
  state: string
  svg_dark: string
  svg_light: string
  version: number
  last_viewed_day: string
}

export function toRow(c: GardenColumns): Row {
  return {
    garden: JSON.parse(c.state),
    svgDark: c.svg_dark,
    svgLight: c.svg_light,
    version: Number(c.version),
    lastViewedDay: c.last_viewed_day,
  }
}
