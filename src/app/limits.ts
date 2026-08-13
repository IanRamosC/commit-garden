// Abuse limits (design 6, Abuse of the actions and Protecting the service). A visitor is known only by
// a hash of their IP keyed by a secret and the day, so the same visitor is a stranger tomorrow and the
// raw IP is never stored or logged.
import { APP, type AppConfig } from './config'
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
