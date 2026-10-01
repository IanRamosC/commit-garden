// A tiny bitmap font and pixel icons, so every label is pixel art and no image depends on a font.
// Glyphs are 5 rows tall (small capitals: lowercase text is drawn with capital shapes, as many old
// games did). A string becomes one stroked path: each run of pixels is a 1-unit line, drawn under
// `scale(s)`, so a glyph costs a few bytes per run.

const GLYPHS: Record<string, string> = {
  a: '.#.|#.#|###|#.#|#.#',
  b: '##.|#.#|##.|#.#|##.',
  c: '.##|#..|#..|#..|.##',
  d: '##.|#.#|#.#|#.#|##.',
  e: '###|#..|##.|#..|###',
  f: '###|#..|##.|#..|#..',
  g: '.##|#..|#.#|#.#|.##',
  h: '#.#|#.#|###|#.#|#.#',
  i: '###|.#.|.#.|.#.|###',
  j: '..#|..#|..#|#.#|.#.',
  k: '#.#|#.#|##.|#.#|#.#',
  l: '#..|#..|#..|#..|###',
  m: '#...#|##.##|#.#.#|#...#|#...#',
  n: '#..#|##.#|#.##|#..#|#..#',
  o: '.#.|#.#|#.#|#.#|.#.',
  p: '##.|#.#|##.|#..|#..',
  q: '.#.|#.#|#.#|##.|.##',
  r: '##.|#.#|##.|#.#|#.#',
  s: '.##|#..|.#.|..#|##.',
  t: '###|.#.|.#.|.#.|.#.',
  u: '#.#|#.#|#.#|#.#|###',
  v: '#.#|#.#|#.#|#.#|.#.',
  w: '#...#|#...#|#.#.#|##.##|#...#',
  x: '#.#|#.#|.#.|#.#|#.#',
  y: '#.#|#.#|.#.|.#.|.#.',
  z: '###|..#|.#.|#..|###',
  '0': '###|#.#|#.#|#.#|###',
  '1': '.#.|##.|.#.|.#.|###',
  '2': '##.|..#|.#.|#..|###',
  '3': '##.|..#|.#.|..#|##.',
  '4': '#.#|#.#|###|..#|..#',
  '5': '###|#..|##.|..#|##.',
  '6': '.##|#..|###|#.#|###',
  '7': '###|..#|.#.|.#.|.#.',
  '8': '###|#.#|###|#.#|###',
  '9': '###|#.#|###|..#|##.',
  ' ': '..|..|..|..|..',
  '.': '.|.|.|.|#',
  ',': '..|..|..|.#|#.',
  ':': '.|#|.|#|.',
  '·': '.|.|#|.|.',
  '-': '...|...|###|...|...',
  "'": '#|#|.|.|.',
  '!': '#|#|#|.|#',
  '?': '##.|..#|.#.|...|.#.',
  '(': '.#|#.|#.|#.|.#',
  ')': '#.|.#|.#|.#|#.',
  '/': '..#|..#|.#.|#..|#..',
  '+': '...|.#.|###|.#.|...',
}

/** A run of pixels: horizontal (`h`) or vertical (`v`), at column x and row y, `n` long. */
type Run = [dir: 'h' | 'v', x: number, y: number, n: number]

function runs(rows: string[], dir: 'h' | 'v'): Run[] {
  const out: Run[] = []
  const h = rows.length
  const w = rows[0]?.length ?? 0
  const on = (x: number, y: number): boolean => rows[y]?.[x] === '#'
  const [outer, inner] = dir === 'h' ? [h, w] : [w, h]
  for (let a = 0; a < outer; a++) {
    let start = -1
    for (let b = 0; b <= inner; b++) {
      const lit = b < inner && (dir === 'h' ? on(b, a) : on(a, b))
      if (lit && start < 0) start = b
      if (!lit && start >= 0) {
        out.push(dir === 'h' ? ['h', start, a, b - start] : ['v', a, start, b - start])
        start = -1
      }
    }
  }
  return out
}

interface Glyph {
  w: number
  runs: Run[]
}

const FONT = new Map<string, Glyph>()
for (const [ch, map] of Object.entries(GLYPHS)) {
  const rows = map.split('|')
  const h = runs(rows, 'h')
  const v = runs(rows, 'v')
  FONT.set(ch, { w: rows[0]?.length ?? 0, runs: v.length < h.length ? v : h })
}
const UNKNOWN = FONT.get('?') as Glyph

const glyph = (ch: string): Glyph => FONT.get(ch) ?? FONT.get(ch.toLowerCase()) ?? UNKNOWN

/** Glyph rows are 5 units tall. */
export const FONT_H = 5

/** The width of `text` in units (multiply by the scale for pixels); one unit between glyphs. */
export function textWidth(text: string): number {
  let w = 0
  for (const ch of text) w += glyph(ch).w + 1
  return Math.max(0, w - 1)
}

/** The path data for `text` with its top-left corner at (x, y), in units, as 1-unit strokes. */
export function textPath(text: string, x: number, y: number): string {
  let d = ''
  // current point, so most runs are a short relative move
  let cx = Number.NaN
  let cy = 0
  let gx = x
  for (const ch of text) {
    const g = glyph(ch)
    for (const [dir, rx, ry, n] of g.runs) {
      // a horizontal run is stroked along its middle row, a vertical one along its middle column
      const sx = gx + rx + (dir === 'v' ? 0.5 : 0)
      const sy = y + ry + (dir === 'h' ? 0.5 : 0)
      const abs = `M${+sx.toFixed(1)} ${+sy.toFixed(1)}`
      const rel = `m${+(sx - cx).toFixed(1)} ${+(sy - cy).toFixed(1)}`
      d += (Number.isNaN(cx) || abs.length < rel.length ? abs : rel) + dir + n
      cx = sx + (dir === 'h' ? n : 0)
      cy = sy + (dir === 'v' ? n : 0)
    }
    gx += g.w + 1
  }
  return d
}

export type Align = 'start' | 'end' | 'middle'

/**
 * `text` as a pixel-art path. (x, y) is the top-left corner in pixels (or the top-right / top-centre
 * for `end` / `middle`), and every glyph pixel is `scale` pixels square.
 */
export function pixelText(
  text: string,
  x: number,
  y: number,
  scale: number,
  fill: string,
  align: Align = 'start',
  extra = '',
): string {
  const key = `${text}|${x}|${y}|${scale}|${fill}|${align}|${extra}`
  let out = MEMO.get(key)
  if (out === undefined) {
    if (MEMO.size > 2000) MEMO.clear()
    out = drawText(text, x, y, scale, fill, align, extra)
    MEMO.set(key, out)
  }
  return out
}

/** Labels repeat from render to render (the sign, the season line, month names), so they're memoised. */
const MEMO = new Map<string, string>()

function drawText(
  text: string,
  x: number,
  y: number,
  scale: number,
  fill: string,
  align: Align,
  extra: string,
): string {
  const w = textWidth(text) * scale
  const left = align === 'end' ? x - w : align === 'middle' ? x - w / 2 : x
  const d = textPath(text, left / scale, y / scale)
  if (!d) return ''
  const t = scale === 1 ? '' : ` transform="scale(${scale})"`
  return `<path d="${d}" fill="none" stroke="${fill}"${t}${extra}/>`
}

/** A small multi-colour pixel icon: rows of palette keys, '.' for clear. */
export interface Icon {
  rows: string[]
  colors: Record<string, string>
}

/** The icon as plain rectangles (one per run), for `compact`. */
export function iconRects(icon: Icon, x: number, y: number, scale: number): string {
  let out = ''
  icon.rows.forEach((row, ry) => {
    let start = 0
    for (let rx = 1; rx <= row.length; rx++) {
      if (row[rx] === row[start] && rx < row.length) continue
      const key = row[start] as string
      const fill = icon.colors[key]
      if (key !== '.' && fill) {
        out += `<rect x="${x + start * scale}" y="${y + ry * scale}" width="${(rx - start) * scale}" height="${scale}" fill="${fill}"/>`
      }
      start = rx
    }
  })
  return out
}

export const iconWidth = (icon: Icon): number => icon.rows[0]?.length ?? 0

const SKY = '#a5d6ff'
export const ICONS = {
  spring: {
    rows: ['.p.p.', 'ppppp', '.pyp.', 'ppppp', '.p.p.'],
    colors: { p: '#f778ba', y: '#e3b341' },
  },
  summer: {
    rows: ['y.y.y', '.yoy.', 'yoooy', '.yoy.', 'y.y.y'],
    colors: { y: '#e3b341', o: '#f0883e' },
  },
  autumn: {
    rows: ['...oo', '..ooo', '.odo.', 'odo..', 's....'],
    colors: { o: '#db6d28', d: '#9a3f12', s: '#6e4a1f' },
  },
  winter: {
    rows: ['..w..', 'w.w.w', '.www.', 'w.w.w', '..w..'],
    colors: { w: SKY },
  },
  water: {
    rows: ['..b..', '.bbb.', 'bhbbb', 'bbbbd', '.bdd.'],
    colors: { b: '#58a6ff', h: '#cae8ff', d: '#1f6feb' },
  },
  sprout: {
    rows: ['gg.ll', 'ggsll', '..s..', '..s..', 'mmmmm'],
    colors: { g: '#56d364', l: '#2ea043', s: '#2ea043', m: '#6e4a1f' },
  },
  rain: {
    rows: ['.gg..', 'gggg.', 'ggggg', '.b.b.', 'b.b..'],
    colors: { g: '#8b949e', b: '#58a6ff' },
  },
  mushroom: {
    rows: ['.rrr.', 'rwrwr', 'rrrrr', '..w..', '.ww..'],
    colors: { r: '#da3633', w: '#f0e6d6' },
  },
  sparkle: {
    rows: ['..y..', '.yyy.', 'yyyyy', '.yyy.', '..y..'],
    colors: { y: '#ffd33d' },
  },
  robin: {
    rows: ['..bb.', '.bbbk', 'rrbb.', 'rrbb.', '.s.s.'],
    colors: { b: '#8b5a2b', k: '#e3b341', r: '#f0883e', s: '#57606a' },
  },
  snowman: {
    rows: ['.kk.', '.ww.', 'wrrw', 'wwww', '.ww.'],
    colors: { k: '#30363d', w: '#dfe6ee', r: '#ff7b72' },
  },
} satisfies Record<string, Icon>

export type IconName = keyof typeof ICONS
