export const RULES = {
  maxStage: [4, 5, 6, 7, 7],
  treeShare: 0.25,
  goldChance: 0.04,
  rain: { spring: 0.5, summer: 0.3, autumn: 0.45, winter: 0 },
  lossChance: 0.05,
  mushroomDays: 4,
  sow: { spring: 0, summer: 0.3, autumn: 0.7, winter: 0 },
  maxSnowmen: 12,
  catchUpCap: 14,
  calendarDays: 371,
  /** creation: stages gained per square root of a plant's age in weeks (design 4.7) */
  creationGrowth: 1.6,
  flowerColors: ['#ff7b72', '#d2a8ff', '#ffa657', '#79c0ff', '#f778ba', '#e3b341'],
  gold: '#ffd33d',
  flowerSpecies: ['poppy', 'poppy', 'daisy', 'tulip', 'lavender'],
} as const

type Widen<T> = T extends number
  ? number
  : T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]: Widen<T[K]> }
      : T

/** The shape of `RULES` with its numbers widened, so tests can override a value. */
export type Rules = Widen<typeof RULES>
