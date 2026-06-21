// The wooden "tend my garden" sign, shared by the garden and the status images.
import type { Theme } from './themes'

/** The sign at the top left, 14..184 wide; in winter it wears snow and icicles. */
export function sign(winter: boolean, T: Theme): string {
  let s =
    '<path d="M14 8h170v24h-170z" fill="#8b5a2b"/><path d="M14 30h170v3h-170zM18 12h2v2h-2zM178 12h2v2h-2zM96 33h6v20h-6z" fill="#5c3b1c"/>' +
    '<text x="99" y="25" text-anchor="middle" class="big" style="fill:#fff4dc">tend my garden</text>'
  if (winter) {
    s += `<path d="M12 5h174v4h-174zM20 4h30v1h-30zM120 4h40v1h-40z" fill="${T.snow}"/>`
    s += `<path d="M30 33h2v3h-2zM58 33h2v5h-2zM61 33h1v2h-1zM140 33h2v4h-2zM166 33h1v3h-1z" fill="${T.ice}"/>`
  }
  return s
}
