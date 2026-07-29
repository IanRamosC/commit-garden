// Input checks and response headers (design 6, Input and Responses). Every value a visitor sends goes
// through one of the parsers below; nothing else from the request is used, and none of it is written
// into an SVG or a page.
import type { ThemeName } from '../render/themes'
import type { Hemisphere } from '../rules/types'

/** GitHub's username rules: letters, digits and single hyphens, not at either end, at most 39 long. */
const USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/

/** The lower-cased username, or null when `raw` can't be a GitHub username. */
export function parseUser(raw: string): string | null {
  const user = raw.toLowerCase()
  return USERNAME.test(user) ? user : null
}

export function parseTheme(v: string | null): ThemeName {
  return v === 'light' ? 'light' : 'dark'
}

export function parseHemisphere(v: string | null): Hemisphere | null {
  return v === 'north' || v === 'south' ? v : null
}

/** For every SVG response, the 304 included. A new, mutable set on each call. */
export function svgHeaders(): Headers {
  return new Headers({
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  })
}

/** For the landing page: no inline script, no framing, no referrer, HTTPS only. */
export function pageHeaders(): Headers {
  return new Headers({
    'Content-Security-Policy':
      "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  })
}

/**
 * The only redirect the service makes: to the profile of a user `parseUser` accepted. A 303 after an
 * action; `GET /u/:user` uses 302. Built with `new Response` (not `Response.redirect`, whose headers are
 * immutable) so a caller can add headers.
 */
export function redirectToProfile(user: string, status: 302 | 303 = 303): Response {
  return new Response(null, {
    status,
    headers: { Location: `https://github.com/${user}`, 'Cache-Control': 'no-store' },
  })
}
