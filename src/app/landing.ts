// The landing page at GET / (design 3, 4.8, 6): what the garden is, a live example, a snippet
// generator, and the privacy and self-hosting notes. System fonts and no external requests; the
// style and script are served from /landing.css and /landing.js so the CSP needs no inline code.
import { escapeXml } from '../render/garden'
import { sign } from '../render/sign'
import { THEMES } from '../render/themes'
import { LANDING_CSS, LANDING_JS } from './assets'
import { parseUser, pageHeaders } from './security'

const DEFAULT_EXAMPLE = 'ianramosc'
const REPO = 'https://github.com/ianramosc/commit-garden'

/** The example garden's owner: the configured user when valid, else the default. */
export function exampleUser(setting: string | undefined): string {
  return (setting ? parseUser(setting) : null) ?? DEFAULT_EXAMPLE
}

/** The pixel sign as a small image, drawn by the same code as the garden's (served at /sign.svg). */
export function signSvg(): string {
  const T = THEMES.dark
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="182" height="56" viewBox="8 0 182 56" shape-rendering="crispEdges" role="img">' +
    '<title>tend my garden</title>' +
    `<style>text{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;fill:${T.dim}}.big{font-size:14px;fill:${T.text}}</style>` +
    `${sign(false, T)}</svg>`
  )
}

/** The README snippet of design 3, with `user` in place of the name. */
function snippet(origin: string, user: string): string {
  const base = `${origin}/u/${user}`
  return `<a href="${base}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="${base}/garden.svg?theme=dark">
    <img alt="A garden that visitors tend. Click plant or water below." src="${base}/garden.svg?theme=light">
  </picture>
</a>

<a href="${base}/plant"><img alt="Plant a seed" src="${origin}/button/plant.svg"></a>
<a href="${base}/water"><img alt="Water the garden" src="${origin}/button/water.svg"></a>`
}

export function landingHtml(origin: string, exampleSetting: string | undefined): string {
  const example = escapeXml(exampleUser(exampleSetting))
  const code = escapeXml(snippet(origin, 'USERNAME'))
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>commit-garden</title>
<meta name="description" content="A garden that grows on your GitHub contribution graph. Visitors to your profile plant and water it.">
<link rel="stylesheet" href="/landing.css">
</head>
<body>
<main>
<header>
<img src="/sign.svg" alt="tend my garden" width="182" height="56">
<h1>commit-garden</h1>
<p>Your contribution graph, grown into a garden. Put it in your profile README and visitors can plant and water it, one click at a time.</p>
</header>

<section class="garden" aria-label="Example garden">
<picture>
<source id="example-dark" media="(prefers-color-scheme: dark)" srcset="/u/${example}/garden.svg?theme=dark">
<img id="example-img" alt="The example garden of ${example}: raised beds in the shape of a contribution graph, with flowers and trees." src="/u/${example}/garden.svg?theme=light" width="760" height="225">
</picture>
</section>

<section aria-labelledby="get">
<h2 id="get">Get yours</h2>
<p>Paste this into your profile README. Type your GitHub username to fill it in.</p>
<label for="user">GitHub username</label>
<div class="row">
<input id="user" name="user" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="39" placeholder="octocat">
<button id="preview" type="button" class="js-only quiet">Preview</button>
<button id="copy" type="button" class="js-only">Copy snippet</button>
</div>
<p id="status" class="status" role="status" aria-live="polite"></p>
<pre><code id="snippet">${code}</code></pre>
</section>

<section aria-labelledby="how">
<h2 id="how">How it works</h2>
<p>The beds are your last year of contributions, drawn as raised soil: busier days are richer. Visitors click "plant" or "water" and land back on your profile, where the garden has changed. Seasons turn, the weather drifts, and beds that fall off the calendar take their plants with them.</p>
</section>

<section aria-labelledby="privacy">
<h2 id="privacy">Privacy</h2>
<p>No cookies, no analytics on visitors and no stored IP addresses. The only data kept is your public contribution levels and the garden itself. Ask for a garden to be removed and it is.</p>
</section>

<section aria-labelledby="self">
<h2 id="self">Run your own</h2>
<p>commit-garden is open source and runs on Cloudflare or any Node host. See the <a href="${REPO}#readme">README</a> to self-host it.</p>
</section>

<footer><p>Made by <a href="https://github.com/ianramosc">ianramosc</a>.</p></footer>
</main>
<script src="/landing.js" defer></script>
</body>
</html>
`
}

const asset = (body: string, type: string): Response => {
  const headers = pageHeaders()
  headers.set('Content-Type', type)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Cache-Control', 'public, max-age=3600')
  return new Response(body, { headers })
}

export const landingCss = (): Response => asset(LANDING_CSS, 'text/css; charset=utf-8')
export const landingJs = (): Response => asset(LANDING_JS, 'text/javascript; charset=utf-8')

export function landingPage(origin: string, exampleSetting: string | undefined): Response {
  const headers = pageHeaders()
  headers.set('Content-Type', 'text/html; charset=utf-8')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Cache-Control', 'public, max-age=300')
  return new Response(landingHtml(origin, exampleSetting), { headers })
}
