// The two README buttons. One image each, no theme: a mid-tone green with light text and a dark
// outline reads on both GitHub's light and dark backgrounds.
import { escapeXml } from './garden'

export type ButtonName = 'plant' | 'water'

const LABEL: Record<ButtonName, string> = { plant: '🌱 plant a seed', water: '💧 water the garden' }
const H = 28

export function buttonSvg(name: ButtonName): string {
  const label = LABEL[name]
  const text = escapeXml(label)
  // about 8px per character, plus padding (an emoji counts as one)
  const w = 20 + [...label].length * 8
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img">` +
    `<title>${text}</title>` +
    `<rect x=".5" y=".5" width="${w - 1}" height="${H - 1}" rx="6" fill="#2e7a39" stroke="#1a4521"/>` +
    `<text x="${w / 2}" y="18" text-anchor="middle" style="font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;fill:#ffffff">${text}</text></svg>`
  )
}
