// The per-garden daily gate on GitHub refreshes (design 5.7: each garden catches up at most once a
// day). The lazy catch-up after a view and the catch-up an action needs both pass through it, so a
// GitHub that times out or rate-limits is asked at most `refreshAttemptsPerDay` times a day per garden.
// The meta key ends in `:YYYY-MM-DD`, so housekeeping prunes it.
import type { AppConfig } from './config'
import type { Store } from './store'

export async function mayRefresh(store: Store, user: string, today: string, config: AppConfig): Promise<boolean> {
  const key = `refresh:${user}:${today}`
  // read first, so a closed gate costs a read, not a write, on every later stale view
  if (Number((await store.getMeta(key)) ?? 0) >= config.refreshAttemptsPerDay) return false
  return (await store.incrementMeta(key)) <= config.refreshAttemptsPerDay
}
