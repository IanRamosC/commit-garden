// The app's tunables (design 5.5, 5.7.1 and 6). The game rules' numbers live in src/rules/config.ts.
export const APP = {
  newGardensPerDay: 1000,
  lookupsPerDay: 5000,
  missesPerVisitorPerDay: 20,
  activeGardensCeiling: 1500,
  missingUserDays: 1,
  pruneAfterDays: 90,
  limitRowsKeepDays: 2,
  perVisitorPerAction: 3,
  perGardenPlantsPerDay: 40,
  githubTimeoutMs: 3000,
  refreshAttemptsPerDay: 2,
} as const

/** The shape of `APP` with its numbers widened, so tests can lower a cap. */
export type AppConfig = { [K in keyof typeof APP]: number }
