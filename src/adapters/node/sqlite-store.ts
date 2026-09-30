// The Node store: node:sqlite (Node 22.13+), no dependencies. The calls are synchronous; the Store
// methods wrap them in promises so the app sees the same interface as D1.
import { DatabaseSync } from 'node:sqlite'
import { SCHEMA_SQL } from '../../app/schema'
import { GARDEN_COUNT_KEY, SQL, toRow, type GardenColumns } from '../../app/sql'
import { housekeepingCutoffs, type Store } from '../../app/store'

export function createSqliteStore(path: string): Store {
  const db = new DatabaseSync(path)
  db.exec(SCHEMA_SQL)
  const q = Object.fromEntries(Object.entries(SQL).map(([k, sql]) => [k, db.prepare(sql)])) as Record<
    keyof typeof SQL,
    ReturnType<DatabaseSync['prepare']>
  >
  const num = (v: unknown) => Number((v as { n: number }).n)

  return {
    async getGarden(user) {
      const c = q.getGarden.get(user) as GardenColumns | undefined
      return c ? toRow(c) : null
    },
    async insertGarden(user, row) {
      const r = q.insertGarden.run(
        user,
        new Date().toISOString(),
        row.lastViewedDay,
        JSON.stringify(row.garden),
        row.svgDark,
        row.svgLight,
      )
      // synchronous, straight after the insert, so changes() still refers to it
      q.bumpGardenCount.run(GARDEN_COUNT_KEY)
      return Number(r.changes) === 1
    },
    async saveGarden(user, row, expectedVersion) {
      const r = q.saveGarden.run(JSON.stringify(row.garden), row.lastViewedDay, user, expectedVersion)
      return Number(r.changes) === 1
    },
    async saveSvg(user, theme, version, svg) {
      const r = (theme === 'dark' ? q.saveSvgDark : q.saveSvgLight).run(svg, user, version)
      return Number(r.changes) === 1
    },
    async markViewed(user, day) {
      q.markViewed.run(day, user, day)
    },
    async countGardens() {
      const stored = (q.getMeta.get(GARDEN_COUNT_KEY) as { value: string } | undefined)?.value
      if (stored !== undefined) return Number(stored)
      q.storeGardenCount.run(GARDEN_COUNT_KEY)
      return num(q.countGardens.get())
    },
    async bumpLimit(day, garden, actor, action) {
      return Number((q.bumpLimit.get(day, garden, actor, action) as { count: number }).count)
    },
    async sumLimits(day, garden, action) {
      return num(q.sumLimits.get(day, garden, action))
    },
    async getLimit(day, garden, actor, action) {
      return num(q.getLimit.get(day, garden, actor, action))
    },
    async getMissing(user) {
      return (q.getMissing.get(user) as { until_day: string } | undefined)?.until_day ?? null
    },
    async setMissing(user, untilDay) {
      q.setMissing.run(user, untilDay)
    },
    async getMeta(key) {
      return (q.getMeta.get(key) as { value: string } | undefined)?.value ?? null
    },
    async setMeta(key, value) {
      q.setMeta.run(key, value)
    },
    async incrementMeta(key) {
      return Number((q.incrementMeta.get(key) as { value: string }).value)
    },
    async housekeeping(today) {
      const cut = housekeepingCutoffs(today)
      db.exec('BEGIN')
      try {
        q.pruneGardens.run(cut.gardens)
        q.pruneLimits.run(cut.rows)
        q.pruneMissing.run(cut.rows)
        q.pruneMeta.run(cut.rows)
        q.storeGardenCount.run(GARDEN_COUNT_KEY)
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
