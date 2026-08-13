// The Cloudflare store: D1, with the same statements as the Node store.
import { SQL, toRow, type GardenColumns } from '../../app/sql'
import { housekeepingCutoffs, type Store } from '../../app/store'

export function createD1Store(db: D1Database): Store {
  const q = (sql: string, ...params: unknown[]) => db.prepare(sql).bind(...params)

  return {
    async getGarden(user) {
      const c = await q(SQL.getGarden, user).first<GardenColumns>()
      return c ? toRow(c) : null
    },
    async insertGarden(user, row) {
      const r = await q(
        SQL.insertGarden,
        user,
        new Date().toISOString(),
        row.lastViewedDay,
        JSON.stringify(row.garden),
        row.svgDark,
        row.svgLight,
      ).run()
      return r.meta.changes === 1
    },
    async saveGarden(user, row, expectedVersion) {
      const r = await q(
        SQL.saveGarden,
        JSON.stringify(row.garden),
        row.svgDark,
        row.svgLight,
        row.lastViewedDay,
        user,
        expectedVersion,
      ).run()
      return r.meta.changes === 1
    },
    async markViewed(user, day) {
      await q(SQL.markViewed, day, user, day).run()
    },
    async countGardens() {
      return Number(await q(SQL.countGardens).first<number>('n'))
    },
    async bumpLimit(day, garden, actor, action) {
      return Number(await q(SQL.bumpLimit, day, garden, actor, action).first<number>('count'))
    },
    async sumLimits(day, garden, action) {
      return Number(await q(SQL.sumLimits, day, garden, action).first<number>('n'))
    },
    async getLimit(day, garden, actor, action) {
      return Number(await q(SQL.getLimit, day, garden, actor, action).first<number>('n'))
    },
    async getMissing(user) {
      return (await q(SQL.getMissing, user).first<string>('until_day')) ?? null
    },
    async setMissing(user, untilDay) {
      await q(SQL.setMissing, user, untilDay).run()
    },
    async getMeta(key) {
      return (await q(SQL.getMeta, key).first<string>('value')) ?? null
    },
    async setMeta(key, value) {
      await q(SQL.setMeta, key, value).run()
    },
    async incrementMeta(key) {
      return Number(await q(SQL.incrementMeta, key).first<string>('value'))
    },
    async housekeeping(today) {
      const cut = housekeepingCutoffs(today)
      await db.batch([
        q(SQL.pruneGardens, cut.gardens),
        q(SQL.pruneLimits, cut.rows),
        q(SQL.pruneMissing, cut.rows),
        q(SQL.pruneMeta, cut.rows),
      ])
    },
  }
}
