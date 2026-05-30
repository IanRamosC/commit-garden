// The two colour themes. They share every shape and swap only the colours (design 4.8).

export type ThemeName = 'dark' | 'light'

export interface Theme {
  bg: string
  winterBg: string
  dim: string
  text: string
  /** bed tops by soil level 0 to 4 */
  soil: readonly string[]
  /** bed front faces by soil level 0 to 4 */
  side: readonly string[]
  snow: string
  lip: string
  ice: string
  stub: string
  bark: string
}

export const THEMES: Record<ThemeName, Theme> = {
  dark: {
    bg: '#0d1117',
    winterBg: '#0b1320',
    dim: '#7d8590',
    text: '#e6edf3',
    soil: ['#2b2118', '#1f3a1f', '#22502a', '#2a6a33', '#348a3f'],
    side: ['#1a140e', '#132613', '#153419', '#1a4521', '#205a28'],
    snow: '#dfe6ee',
    lip: '#9fb3c8',
    ice: '#a5d6ff',
    stub: '#6e5a3a',
    bark: '#8b5a2b',
  },
  light: {
    bg: '#ffffff',
    winterBg: '#e6edf5',
    dim: '#59636e',
    text: '#1f2328',
    soil: ['#d9c3a5', '#b7dfae', '#8fd18a', '#5fb865', '#3f9a4b'],
    side: ['#b89c78', '#93bf8a', '#6aaa66', '#46924d', '#2e7a39'],
    snow: '#ffffff',
    lip: '#c3d3e4',
    ice: '#9ecbf0',
    stub: '#9c7b4f',
    bark: '#8b5a2b',
  },
}
