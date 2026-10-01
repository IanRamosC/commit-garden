// The two README buttons. One image each, no theme: a wooden plank like the garden's sign, with
// pixel lettering and a pixel icon, reads on both GitHub's light and dark backgrounds.
import { compact } from './compact'
import { ICONS, iconRects, iconWidth, pixelText, textWidth, type Icon } from './font'
import { INK, INK_SHADOW, plank } from './sign'

export type ButtonName = 'plant' | 'water'

const LABEL: Record<ButtonName, string> = { plant: 'plant a seed', water: 'water the garden' }
const ICON: Record<ButtonName, Icon> = { plant: ICONS.sprout, water: ICONS.water }
const H = 28
const S = 2

export function buttonSvg(name: ButtonName): string {
  const label = LABEL[name]
  const icon = ICON[name]
  const iw = iconWidth(icon) * S
  const w = 12 + iw + 8 + textWidth(label) * S + 12
  const ty = 8
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" shape-rendering="crispEdges" role="img">` +
    `<title>${label}</title>` +
    plank(0, 0, w, H) +
    compact(iconRects(icon, 12, ty, S)) +
    pixelText(label, 12 + iw + 8, ty + 1, S, INK_SHADOW) +
    pixelText(label, 12 + iw + 8, ty, S, INK) +
    '</svg>'
  )
}
