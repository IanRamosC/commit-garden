// Merges plain rectangles into one path per fill, which makes pixel art several times smaller.

const RECT = /<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"\/>/g

/**
 * Replaces every childless `<rect x y width height fill/>` with one `<path>` per fill, in the order
 * the fills first appear, placed before the rest of the markup. Rects with children (animations)
 * and every other element are left as they are.
 */
export function compact(svg: string): string {
  const byFill = new Map<string, string[]>()
  const rest = svg.replace(RECT, (_, x: string, y: string, w: string, h: string, fill: string) => {
    let d = byFill.get(fill)
    if (!d) byFill.set(fill, (d = []))
    // no closing `z`: a fill closes each subpath by itself; a negative y needs no separating space
    d.push(`M${+x}${+y < 0 ? '' : ' '}${+y}h${+w}v${+h}h-${+w}`)
    return ''
  })
  let paths = ''
  for (const [fill, d] of byFill) paths += `<path d="${d.join('')}" fill="${fill}"/>`
  return paths + rest
}
