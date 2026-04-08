export type Level = 0 | 1 | 2 | 3 | 4
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Hemisphere = 'north' | 'south'
export type FlowerSpecies = 'poppy' | 'daisy' | 'tulip' | 'lavender'
export type TreeSpecies = 'oak' | 'pine'
export type Plant =
  | { kind: 'flower'; species: FlowerSpecies; stage: number; color: string; thirst: 0 | 1 | 2 | 3; gold: boolean }
  | { kind: 'tree'; species: TreeSpecies; stage: number; color: string; thirst: 0 | 1 | 2 | 3; gold: false }
  | { kind: 'mushroom'; age: number }
export type LastChange =
  | { kind: 'plant' | 'snowman'; date: string }
  | { kind: 'water' | 'birds' }
  | { kind: 'day'; grew: string[]; sown: string[] }
export interface Garden {
  user: string
  hemisphere: Hemisphere
  today: string // the current game day (UTC); every earlier day has been ticked
  calendar: Record<string, Level> // 371 dates -> level, oldest first
  plants: Record<string, Plant> // date -> plant
  wateredDay: string | null
  dryStreak: number
  winter: { snowmen: { date: string; n: number }[]; built: number; birdsDay: string | null }
  news: string
  last: LastChange | null
  counter: number // actions applied today (randomness key)
}
