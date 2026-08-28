// Reads a user's public contribution calendar from GitHub's GraphQL API (design 5.5, 5.7). The token
// needs no permissions. Every failure (network, timeout, HTTP status, rate limit, odd shape) comes back
// as { status: 'error' } and never throws, so a slow GitHub can't break an image. The token is only
// ever put in the Authorization header: never logged, never returned.
import type { Level } from '../rules/types'
import { APP } from './config'

export type CalendarResult =
  { status: 'ok'; calendar: Record<string, Level>; today: string } | { status: 'missing' } | { status: 'error' }

/** GitHub's GraphQL API; GITHUB_API_URL replaces it (GitHub Enterprise, or a stub in tests). */
export const GITHUB_GRAPHQL = 'https://api.github.com/graphql'
const QUERY =
  'query($login: String!) { user(login: $login) { contributionsCollection { ' +
  'contributionCalendar { weeks { contributionDays { date contributionLevel } } } } } }'

const LEVELS: Record<string, Level> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
}
const DATE = /^\d{4}-\d{2}-\d{2}$/

type Day = { date?: unknown; contributionLevel?: unknown }
type Body = {
  data?: {
    user?: { contributionsCollection?: { contributionCalendar?: { weeks?: { contributionDays?: Day[] }[] } } } | null
  } | null
  errors?: { type?: string }[]
}

export async function fetchCalendar(
  user: string,
  token: string,
  fetcher: typeof fetch,
  timeoutMs: number = APP.githubTimeoutMs,
  endpoint: string = GITHUB_GRAPHQL,
): Promise<CalendarResult> {
  let body: Body
  try {
    const res = await fetcher(endpoint, {
      method: 'POST',
      headers: {
        authorization: `bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'commit-garden',
      },
      body: JSON.stringify({ query: QUERY, variables: { login: user } }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return { status: 'error' }
    body = (await res.json()) as Body
  } catch {
    return { status: 'error' }
  }
  return parse(body)
}

function parse(body: Body): CalendarResult {
  if (!body || typeof body !== 'object') return { status: 'error' }
  const errors = Array.isArray(body.errors) ? body.errors : []
  // an unknown login is a NOT_FOUND error with `user: null`; anything else (rate limits…) is an error
  if (errors.some((e) => e?.type !== 'NOT_FOUND')) return { status: 'error' }
  if (errors.length || body.data?.user === null) return { status: 'missing' }
  const weeks = body.data?.user?.contributionsCollection?.contributionCalendar?.weeks
  if (!Array.isArray(weeks)) return { status: 'error' }
  const days: [string, Level][] = []
  for (const week of weeks) {
    if (!Array.isArray(week?.contributionDays)) return { status: 'error' }
    for (const day of week.contributionDays) {
      const level = typeof day?.contributionLevel === 'string' ? LEVELS[day.contributionLevel] : undefined
      if (typeof day?.date !== 'string' || !DATE.test(day.date) || level === undefined) return { status: 'error' }
      days.push([day.date, level])
    }
  }
  if (!days.length) return { status: 'error' }
  days.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  return { status: 'ok', calendar: Object.fromEntries(days), today: (days[days.length - 1] as [string, Level])[0] }
}
