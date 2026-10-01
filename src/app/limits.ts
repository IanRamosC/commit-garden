// Abuse limits, the referrer check, kill switches and the daily housekeeping (design 5.2 and 6). A
// visitor is known only by a hash of their IP keyed by a secret and the day, so the same visitor is a
// stranger tomorrow and the raw IP is never stored or logged.
import { APP, type AppConfig } from './config'
import type { AppEnv } from './platform'
import { parseUser } from './security'
import type { Store } from './store'

/** The actor for a request without an IP: all such visitors share one allowance. */
export const UNKNOWN_ACTOR = 'unknown'

/** The `action_limits` garden for counters that belong to no garden, such as a visitor's misses. */
export const ANY_GARDEN = '*'

/** The `action_limits` actor that holds a garden's own count of accepted plants. */
const GARDEN_TOTAL = '*'

const encoder = new TextEncoder()

/** Hex HMAC-SHA-256 of `day|ip`, keyed by `secret`. */
export async function visitorHash(ip: string, day: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`${day}|${ip}`))
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Counts one click and says whether it may change the garden: at most `perVisitorPerAction` of each
 * action per visitor per garden a day, then at most `perGardenPlantsPerDay` plants per garden. Only
 * clicks within a visitor's allowance count toward the garden cap, so one visitor clicking over and
 * over can't use it up for everyone.
 */
export async function allowAction(
  store: Store,
  day: string,
  garden: string,
  actor: string,
  action: 'plant' | 'water',
  config: AppConfig = APP,
): Promise<boolean> {
  if ((await store.bumpLimit(day, garden, actor, action)) > config.perVisitorPerAction) return false
  if (action !== 'plant') return true
  return (await store.bumpLimit(day, garden, GARDEN_TOTAL, 'planted')) <= config.perGardenPlantsPerDay
}

/** The one site whose links may plant and water: the profile README the buttons live on. */
const GITHUB_ORIGIN = 'https://github.com'

/**
 * Whether a click came from GitHub: the `Referer` is missing (privacy tools strip it) or its origin is
 * exactly https://github.com. An extra check, not the main defence: the limits are.
 */
export function refererAllowed(req: Request): boolean {
  const referer = req.headers.get('referer')
  if (!referer) return true
  try {
    return new URL(referer).origin === GITHUB_ORIGIN
  } catch {
    return false
  }
}

/**
 * Whether a request comes through GitHub's image proxy, Camo, which fetches README images for every
 * viewer and doesn't forward their IP: its egress IP is many visitors, not one. The header is easy to
 * spoof, so it only lifts the per-visitor miss limit; the daily lookup budget and the missing-name
 * cache still bound what it can cost.
 */
export function viaImageProxy(req: Request): boolean {
  return (req.headers.get('user-agent') ?? '').toLowerCase().startsWith('github-camo')
}

/** A switch is on for any value but empty, "0" or "false". */
export const isOn = (v: string | null | undefined): boolean => !!v && v !== '0' && v.toLowerCase() !== 'false'

const PAUSE_ENV = { actions: 'PAUSE_ACTIONS', creation: 'PAUSE_CREATION' } as const

/** A kill switch: the environment variable (PAUSE_ACTIONS, PAUSE_CREATION), then `meta` (pause:actions, pause:creation). */
export async function isPaused(env: AppEnv, store: Store, what: 'actions' | 'creation'): Promise<boolean> {
  return isOn(env[PAUSE_ENV[what]]) || isOn(await store.getMeta(`pause:${what}`))
}

/** Whether `user` (already lower-cased) is in the comma-separated BLOCKED_USERS. */
export function isBlocked(env: AppEnv, user: string): boolean {
  return (env.BLOCKED_USERS ?? '').split(',').some((u) => u.trim().toLowerCase() === user)
}

/**
 * The ALLOWED_USERS list, each name through `parseUser` (so lower-cased) and the invalid ones dropped,
 * or null when the setting names no one: unset, empty or only commas, which lets everyone in. A list
 * whose every entry is invalid is empty, and lets no one in: a typo doesn't open the copy to all.
 */
export function allowedUsers(setting: string | undefined): string[] | null {
  const entries = (setting ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => u !== '')
  if (entries.length === 0) return null
  return entries.flatMap((u) => parseUser(u) ?? [])
}

/** Whether this copy serves `user` (already through `parseUser`): everyone, unless ALLOWED_USERS lists names. */
export function isAllowed(env: AppEnv, user: string): boolean {
  const allowed = allowedUsers(env.ALLOWED_USERS)
  return allowed === null || allowed.includes(user)
}

/**
 * Runs `store.housekeeping` once per UTC day, from the first request that sees the day (design 5.2).
 * Two requests racing at midnight may both prune, which is harmless.
 */
export async function maybeHousekeep(store: Store, today: string): Promise<void> {
  if ((await store.getMeta('housekept')) === today) return
  await store.setMeta('housekept', today)
  await store.housekeeping(today)
}
