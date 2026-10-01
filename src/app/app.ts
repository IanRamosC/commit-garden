// The portable HTTP app (design 5.4-5.8): web Request in, Response out, routed by a plain switch.
import { plant, water } from '../rules/actions'
import { buttonSvg, type ButtonName } from '../render/buttons'
import { renderGarden } from '../render/garden'
import { statusSvg, type StatusKind } from '../render/status'
import type { ThemeName } from '../render/themes'
import { addDays } from '../rules/calendar'
import { RULES } from '../rules/config'
import { catchUp, createGarden } from '../rules/tick'
import type { Hemisphere, Level } from '../rules/types'
import { APP, type AppConfig } from './config'
import { GITHUB_GRAPHQL, fetchCalendar } from './github'
import { landingCss, landingJs, landingPage, signSvg } from './landing'
import {
  ANY_GARDEN,
  UNKNOWN_ACTOR,
  allowAction,
  allowedUsers,
  isAllowed,
  isBlocked,
  isPaused,
  maybeHousekeep,
  refererAllowed,
  viaImageProxy,
  visitorHash,
} from './limits'
import type { Platform } from './platform'
import { mayRefresh } from './refresh'
import { parseHemisphere, parseTheme, parseUser, redirectToProfile, svgHeaders } from './security'
import { mutate, type Row } from './store'

const NO_CACHE = 'max-age=0, no-cache, no-store, must-revalidate'

const utcDay = (d: Date): string => d.toISOString().slice(0, 10)

/** The calendar a garden on `today` shows: the dates of `fresh` among the 371 days ending today. */
function windowEnding(fresh: Record<string, Level>, today: string): Record<string, Level> {
  const first = addDays(today, 1 - RULES.calendarDays)
  const window: Record<string, Level> = {}
  for (const date of Object.keys(fresh).sort()) {
    if (date >= first && date <= today) window[date] = fresh[date] as Level
  }
  return window
}

/** An SVG (or a 304 for one, when `body` is null) with the security headers and `cache-control`. */
function svgResponse(body: string | null, init: { status?: number; cache?: string; etag?: string } = {}): Response {
  const headers = svgHeaders()
  headers.set('cache-control', init.cache ?? NO_CACHE)
  if (init.etag) headers.set('etag', init.etag)
  return new Response(body, { status: init.status ?? 200, headers })
}

/** The plain-text 404 of every unknown route, and of a user this copy doesn't serve. */
function notFound(): Response {
  return new Response('not found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  })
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

  /** The owner's calendar, from GITHUB_API_URL when it is set (an empty value means unset). */
  const github = (user: string) =>
    fetchCalendar(user, p.env.GITHUB_TOKEN, p.fetch, config.githubTimeoutMs, p.env.GITHUB_API_URL || GITHUB_GRAPHQL)

  const status = (kind: StatusKind, theme: ThemeName) => svgResponse(statusSvg(kind, theme))

  /**
   * Work finished after the response. A failure is logged, never left as an unhandled rejection; the
   * log names the job and the error, never the visitor.
   */
  function later(job: string, work: Promise<unknown>): void {
    p.defer(
      work.catch((e: unknown) => {
        console.error(`commit-garden: ${job} failed:`, e instanceof Error ? e.message : String(e))
      }),
    )
  }

  /** Who is asking, as the limits know them: the day's hash of their IP, or "unknown" without one. */
  async function actorOf(req: Request, today: string): Promise<string> {
    const ip = p.clientIp(req)
    return ip ? visitorHash(ip, today, p.env.SALT_SECRET) : UNKNOWN_ACTOR
  }

  /**
   * The garden in one theme, or a 304. A theme not rendered since the last change ('') is rendered
   * here, served, and cached in the deferred work for this version (R17): writes render nothing, so a
   * view draws only the one theme it asks for. A render that throws serves the status SVG.
   */
  function gardenResponse(req: Request, user: string, row: Row, theme: ThemeName): Response {
    const etag = `"${row.version}-${theme}"`
    if (matches(req.headers.get('if-none-match'), etag)) {
      return svgResponse(null, { status: 304, etag })
    }
    let svg = theme === 'dark' ? row.svgDark : row.svgLight
    if (svg === '') {
      try {
        svg = renderGarden(row.garden, theme)
      } catch (e) {
        console.error('commit-garden: render failed:', e instanceof Error ? e.message : String(e))
        return status('sprouting', theme)
      }
      later('saveSvg', store.saveSvg(user, theme, row.version, svg))
    }
    return svgResponse(svg, { etag })
  }

  /**
   * Catches a stale garden up to `today` and applies a hemisphere change, then saves: deferred after a
   * view, awaited before an action. A GitHub failure leaves the garden as it is (a later request tries
   * again, within the daily attempt gate); a save conflict is retried once.
   */
  async function refresh(user: string, first: Row, today: string, hemisphere: Hemisphere | null): Promise<void> {
    let fresh: Record<string, Level> | null = null
    if (first.garden.today < today) {
      if (!(await mayRefresh(store, user, today, config))) return
      const r = await github(user)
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
      if (await store.saveGarden(user, { garden: g, lastViewedDay: row.lastViewedDay }, row.version)) return
      row = await store.getGarden(user)
    }
  }

  /**
   * The stored garden, or a new one made from the owner's calendar on first sight (design 5.5). The
   * garden image and the actions both go through this. A status kind means there is no garden to
   * show or act on: the user doesn't exist, or creation is paused, capped or waiting on GitHub.
   *
   * Lookups of unknown names are bounded three ways, so names that don't exist can't use up the day's
   * creations (R13): only a successful creation counts toward `newGardensPerDay`; all lookups share a
   * daily budget, which a GitHub failure spends too; and a visitor whose lookups keep finding no user
   * gets no more of them today. That last limit is skipped for GitHub's image proxy (`viaProxy`), whose
   * one IP stands for every README viewer; a failed lookup never counts toward it, so an outage can't
   * lock anyone out. The cheaper checks come first, and a refused lookup writes nothing.
   *
   * A new garden is stored with only the `theme` being viewed rendered (none for an action); the other
   * waits for its first view. A render that fails here is left to the view, which serves the status SVG.
   */
  async function findOrCreate(
    user: string,
    today: string,
    hemisphere: Hemisphere | null,
    theme: ThemeName | null,
    visitor: { viaProxy: boolean; actor: () => Promise<string> },
  ): Promise<Row | StatusKind> {
    const found = await store.getGarden(user)
    if (found) return found

    const missingUntil = await store.getMissing(user)
    if (missingUntil && today < missingUntil) return 'no-such-user'
    if (await isPaused(p.env, store, 'creation')) return 'sprouting'
    if (Number((await store.getMeta(`created:${today}`)) ?? 0) >= config.newGardensPerDay) return 'sprouting'
    const actor = visitor.viaProxy ? null : await visitor.actor()
    if (actor && (await store.getLimit(today, ANY_GARDEN, actor, 'miss')) >= config.missesPerVisitorPerDay) {
      return 'sprouting'
    }
    if (Number((await store.getMeta(`lookups:${today}`)) ?? 0) >= config.lookupsPerDay) return 'sprouting'
    if ((await store.countGardens()) >= config.activeGardensCeiling) return 'sprouting'
    if ((await store.incrementMeta(`lookups:${today}`)) > config.lookupsPerDay) return 'sprouting'

    const r = await github(user)
    if (r.status === 'error') return 'sprouting'
    if (r.status === 'missing') {
      if (actor) await store.bumpLimit(today, ANY_GARDEN, actor, 'miss')
      await store.setMissing(user, addDays(today, config.missingUserDays))
      return 'no-such-user'
    }

    const garden = createGarden(user, today, windowEnding(r.calendar, today), hemisphere ?? 'north')
    let svg = ''
    if (theme) {
      try {
        svg = renderGarden(garden, theme)
      } catch {
        // stored unrendered; gardenResponse tries again and reports the failure
      }
    }
    const row = {
      garden,
      svgDark: theme === 'dark' ? svg : '',
      svgLight: theme === 'light' ? svg : '',
      lastViewedDay: today,
    }
    if (await store.insertGarden(user, row)) {
      await store.incrementMeta(`created:${today}`)
      return { ...row, version: 0 }
    }
    // someone else created it between our read and our insert: serve theirs
    return (await store.getGarden(user)) ?? 'sprouting'
  }

  async function garden(req: Request, url: URL, user: string): Promise<Response> {
    const theme = parseTheme(url.searchParams.get('theme'))
    const hemisphere = parseHemisphere(url.searchParams.get('hemisphere'))
    if (isBlocked(p.env, user)) return status('paused', theme)
    try {
      const today = utcDay(p.now())
      const row = await findOrCreate(user, today, hemisphere, theme, {
        viaProxy: viaImageProxy(req),
        actor: () => actorOf(req, today),
      })
      if (typeof row === 'string') return status(row, theme)
      const res = gardenResponse(req, user, row, theme)
      if (row.lastViewedDay < today) later('markViewed', store.markViewed(user, today))
      if (row.garden.today < today || (hemisphere && hemisphere !== row.garden.hemisphere)) {
        later('refresh', refresh(user, row, today, hemisphere))
      }
      return res
    } catch {
      // storage trouble: an image is still better than a broken one
      return status('sprouting', theme)
    }
  }

  /**
   * A click on plant or water (design 5.4, 5.7). A stale garden is caught up first, while the visitor
   * waits; if the refresh gate is closed or GitHub fails, the action applies to the garden as it is, one
   * day behind. A click on a blocked garden, from another site, while actions are paused or over the
   * visitor's or the garden's daily limit changes nothing, and those checks come first, so a rejected
   * click never reaches GitHub or creates a garden. Whatever happens, even a storage error, the
   * visitor is sent back to the profile.
   */
  async function act(req: Request, user: string, name: 'plant' | 'water'): Promise<Response> {
    try {
      if (isBlocked(p.env, user) || !refererAllowed(req)) return redirectToProfile(user)
      if (await isPaused(p.env, store, 'actions')) return redirectToProfile(user)
      const today = utcDay(p.now())
      const actor = await actorOf(req, today)
      if (!(await allowAction(store, today, user, actor, name, config))) return redirectToProfile(user)
      const row = await findOrCreate(user, today, null, null, {
        viaProxy: viaImageProxy(req),
        actor: async () => actor,
      })
      if (typeof row !== 'string') {
        if (row.garden.today < today) await refresh(user, row, today, null)
        await mutate(store, user, name === 'plant' ? plant : water)
      }
    } catch {
      // storage trouble or a save that kept conflicting: the click is lost, the redirect is not
    }
    return redirectToProfile(user)
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const parts = url.pathname.split('/').slice(1)
    // a user this copy doesn't serve (ALLOWED_USERS) is unknown: no store, GitHub or limit is touched
    if (parts[0] === 'u') {
      const user = parseUser(parts[1] ?? '')
      if (user && !isAllowed(p.env, user)) return notFound()
    }
    later('housekeeping', maybeHousekeep(store, utcDay(p.now())))
    if (req.method !== 'GET') return new Response('method not allowed', { status: 405, headers: { allow: 'GET' } })
    switch (parts[0]) {
      case '':
        if (parts.length === 1) {
          return landingPage(url.origin, p.env.EXAMPLE_USER, allowedUsers(p.env.ALLOWED_USERS))
        }
        break
      case 'landing.css':
        if (parts.length === 1) return landingCss()
        break
      case 'landing.js':
        if (parts.length === 1) return landingJs()
        break
      case 'sign.svg':
        if (parts.length === 1) return svgResponse(signSvg(), { cache: 'public, max-age=86400' })
        break
      case 'health':
        if (parts.length === 1) return new Response('ok')
        break
      case 'u': {
        const user = parseUser(parts[1] ?? '')
        if (!user) break
        if (parts.length === 2) return redirectToProfile(user, 302)
        if (parts.length === 3 && parts[2] === 'garden.svg') return garden(req, url, user)
        if (parts.length === 3 && parts[2] === 'plant') return act(req, user, 'plant')
        if (parts.length === 3 && parts[2] === 'water') return act(req, user, 'water')
        break
      }
      case 'button': {
        const name = parts.length === 2 ? /^(plant|water)\.svg$/.exec(parts[1] ?? '')?.[1] : undefined
        if (name) {
          return svgResponse(buttonSvg(name as ButtonName), { cache: 'public, max-age=86400' })
        }
        break
      }
    }
    return notFound()
  }
}
