// Small static images shown instead of a garden: still sprouting, unknown user, service paused.
import { escapeXml } from './garden'
import { sign } from './sign'
import { THEMES, type ThemeName } from './themes'

export type StatusKind = 'sprouting' | 'no-such-user' | 'paused'

const W = 760
const H = 120

const COPY: Record<StatusKind, string> = {
  sprouting: 'this garden is sprouting · check back tomorrow',
  'no-such-user': 'no such GitHub user',
  paused: 'the garden gate is closed for a moment',
}

export function statusSvg(kind: StatusKind, theme: ThemeName): string {
  const T = THEMES[theme] ?? THEMES.dark
  const text = escapeXml(COPY[kind])
  // a bare sprout under the sign; the seed is a single pixel-art stem and two leaves
  const sprout = `<path d="M${W / 2 - 1} 92h2v-14h-2zM${W / 2 - 7} 82h6v-3h-6zM${W / 2 + 1} 78h6v-3h-6z" fill="${T.soil[3]}"/><path d="M${W / 2 - 16} 94h32v4h-32z" fill="${T.soil[0]}"/>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img">` +
    `<title>${text}</title><desc>${text}</desc>` +
    `<style>text{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;fill:${T.dim}}.big{font-size:14px;fill:${T.text}}</style>` +
    `<rect width="100%" height="100%" fill="${T.bg}" rx="6"/>${sign(false, T)}` +
    `<text x="${W - 20}" y="24" text-anchor="end">${text}</text>${sprout}</svg>`
  )
}
