// What an adapter hands the portable app (design 5.9): storage, the visitor's IP, a way to finish work
// after the response, the configuration, a clock and fetch.
import type { Store } from './store'

export interface AppEnv {
  GITHUB_TOKEN: string
  SALT_SECRET: string
  PAUSE_ACTIONS?: string
  PAUSE_CREATION?: string
  BLOCKED_USERS?: string
  /**
   * comma-separated usernames this copy serves; any other user's routes are a 404. Unset or empty
   * serves everyone
   */
  ALLOWED_USERS?: string
  /** the landing page's example garden; a GitHub username, default ianramosc */
  EXAMPLE_USER?: string
  /** GitHub's GraphQL endpoint, default https://api.github.com/graphql: for GitHub Enterprise and tests */
  GITHUB_API_URL?: string
}

export interface Platform {
  store: Store
  env: AppEnv
  clientIp(req: Request): string | null
  /** Cloudflare: ctx.waitUntil; Node: keep the promise and log rejections */
  defer(work: Promise<unknown>): void
  now(): Date
  fetch: typeof fetch
}
