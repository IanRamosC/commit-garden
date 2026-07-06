// The one schema (design 5.5). migrations/0001_init.sql is an identical copy for Wrangler; a test keeps
// them in step. The garden itself is one JSON `state` column, so the rules can change shape without a
// migration.
export const SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS gardens (user TEXT PRIMARY KEY, created_at TEXT NOT NULL, last_viewed_day TEXT NOT NULL,
  state TEXT NOT NULL, svg_dark TEXT NOT NULL, svg_light TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS action_limits (day TEXT NOT NULL, garden TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
  count INTEGER NOT NULL, PRIMARY KEY (day, garden, actor, action));
CREATE TABLE IF NOT EXISTS missing_users (user TEXT PRIMARY KEY, until_day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`
