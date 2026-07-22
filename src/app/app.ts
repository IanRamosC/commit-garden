// The portable HTTP app (design 5.4-5.8): web Request in, Response out, routed by a plain switch.
import { buttonSvg, type ButtonName } from '../render/buttons'
import { renderGarden } from '../render/garden'
import { statusSvg, type StatusKind } from '../render/status'
import type { ThemeName } from '../render/themes'
import { addDays } from '../rules/calendar'
import { RULES } from '../rules/config'
import { catchUp, createGarden } from '../rules/tick'
import type { Garden, Hemisphere, Level } from '../rules/types'
import { APP, type AppConfig } from './config'
import { fetchCalendar } from './github'
import type { Platform } from './platform'
import { mayRefresh } from './refresh'
import type { Row } from './store'

const NO_CACHE = 'max-age=0, no-cache, no-store, must-revalidate'
const SVG = 'image/svg+xml'

/**
 * TEMPORARY stub, replaced by the real `parseUser` validator (security.ts) in the next step: it only
 * lower-cases the path segment. Every route reads the username through this one function.
 */
function parseUserStub(segment: string | undefined): string | null {
  return segment ? segment.toLowerCase() : null
}

const utcDay = (d: Date): string => d.toISOString().slice(0, 10)

/** A switch such as PAUSE_CREATION is on for any value but empty, "0" or "false". */
const isOn = (v: string | undefined): boolean => !!v && v !== '0' && v.toLowerCase() !== 'false'

const render = (g: Garden): [dark: string, light: string] => [renderGarden(g, 'dark'), renderGarden(g, 'light')]

/** The calendar a garden on `today` shows: the dates of `fresh` among the 371 days ending today. */
function windowEnding(fresh: Record<string, Level>, today: string): Record<string, Level> {
  const first = addDays(today, 1 - RULES.calendarDays)
  const window: Record<string, Level> = {}
  for (const date of Object.keys(fresh).sort()) {
    if (date >= first && date <= today) window[date] = fresh[date] as Level
  }
  return window
}

function svgResponse(body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { headers: { 'content-type': SVG, 'cache-control': NO_CACHE, ...headers } })
}

/** Whether an If-None-Match header lists `etag` (weak validators and `*` match too). */
function matches(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false
  return ifNoneMatch.split(',').some((t) => {
    const tag = t.trim().replace(/^W\//, '')
    return tag === etag || tag === '*'
  })
}

export function createApp(p: Platform, config: AppConfig = APP): (req: Request) => Promise<Response> {
  const { store } = p

  const status = (kind: StatusKind, theme: ThemeName) => svgResponse(statusSvg(kind, theme))

  function gardenResponse(req: Request, row: Row, theme: ThemeName): Response {
    const etag = `"${row.version}-${theme}"`
    if (matches(req.headers.get('if-none-match'), etag)) {
      return new Response(null, { status: 304, headers: { etag, 'cache-control': NO_CACHE } })
    }
    return svgResponse(theme === 'dark' ? row.svgDark : row.svgLight, { etag })
  }

  /**
   * After a view: catch a stale garden up to `today` and apply a hemisphere change, then save. A GitHub
   * failure leaves the garden as it is (a later view tries again, within the daily attempt gate); a save
   * conflict is retried once.
   */
  async function refresh(user: string, first: Row, today: string, hemisphere: Hemisphere | null): Promise<void> {
    let fresh: Record<string, Level> | null = null
    if (first.garden.today < today) {
      if (!(await mayRefresh(store, user, today, config))) return
      const r = await fetchCalendar(user, p.env.GITHUB_TOKEN, p.fetch, config.githubTimeoutMs)
      if (r.status !== 'ok') return
      fresh = r.calendar
    }
    let row: Row | null = first
    for (let attempt = 0; attempt < 2 && row; attempt++) {
      const g = row.garden
      let changed = false
      if (hemisphere && g.hemisphere !== hemisphere) {
        g.hemisphere = hemisphere
        changed = true
      }
      if (fresh && g.today < today) {
        catchUp(g, today, fresh)
        changed = true
      }
      if (!changed) return
      const [svgDark, svgLight] = render(g)
      if (await store.saveGarden(user, { ...row, garden: g, svgDark, svgLight }, row.version)) return
      row = await store.getGarden(user)
    }
  }

  async function create(user: string, today: string, theme: ThemeName, hemisphere: Hemisphere | null) {
    const missingUntil = await store.getMissing(user)
    if (missingUntil && today < missingUntil) return status('no-such-user', theme)
    if (isOn(p.env.PAUSE_CREATION)) return status('sprouting', theme)
    if ((await store.countGardens()) >= config.activeGardensCeiling) return status('sprouting', theme)
    if ((await store.incrementMeta(`created:${today}`)) > config.newGardensPerDay) return status('sprouting', theme)

    const r = await fetchCalendar(user, p.env.GITHUB_TOKEN, p.fetch, config.githubTimeoutMs)
    if (r.status === 'missing') {
      await store.setMissing(user, addDays(today, config.missingUserDays))
      return status('no-such-user', theme)
    }
    if (r.status === 'error') return status('sprouting', theme)

    const garden = createGarden(user, today, windowEnding(r.calendar, today), hemisphere ?? 'north')
    const [svgDark, svgLight] = render(garden)
    const row = { garden, svgDark, svgLight, lastViewedDay: today }
    if (await store.insertGarden(user, row)) return { ...row, version: 0 }
    // someone else created it between our read and our insert: serve theirs
    return (await store.getGarden(user)) ?? status('sprouting', theme)
  }

  async function garden(req: Request, url: URL, user: string): Promise<Response> {
    const theme: ThemeName = url.searchParams.get('theme') === 'light' ? 'light' : 'dark'
    const h = url.searchParams.get('hemisphere')
    const hemisphere: Hemisphere | null = h === 'north' || h === 'south' ? h : null
    try {
      const today = utcDay(p.now())
      const row = await store.getGarden(user)
      if (!row) {
        const made = await create(user, today, theme, hemisphere)
        return made instanceof Response ? made : gardenResponse(req, made, theme)
      }
      const res = gardenResponse(req, row, theme)
      if (row.lastViewedDay < today) p.defer(store.markViewed(user, today))
      if (row.garden.today < today || (hemisphere && hemisphere !== row.garden.hemisphere)) {
        p.defer(refresh(user, row, today, hemisphere))
      }
      return res
    } catch {
      // storage trouble: an image is still better than a broken one
      return status('sprouting', theme)
    }
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== 'GET') return new Response('method not allowed', { status: 405, headers: { allow: 'GET' } })
    const url = new URL(req.url)
    const parts = url.pathname.split('/').slice(1)
    switch (parts[0]) {
      case 'health':
        if (parts.length === 1) return new Response('ok')
        break
      case 'u': {
        const user = parseUserStub(parts[1])
        if (!user) break
        if (parts.length === 2) return Response.redirect(`https://github.com/${user}`, 302)
        if (parts.length === 3 && parts[2] === 'garden.svg') return garden(req, url, user)
        break
      }
      case 'button': {
        const name = parts.length === 2 ? /^(plant|water)\.svg$/.exec(parts[1] ?? '')?.[1] : undefined
        if (name) {
          return new Response(buttonSvg(name as ButtonName), {
            headers: { 'content-type': SVG, 'cache-control': 'public, max-age=86400' },
          })
        }
        break
      }
    }
    return new Response('not found', { status: 404 })
  }
}
