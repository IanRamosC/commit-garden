# commit-garden

A garden that grows on your GitHub contribution graph, right in your profile README. Anyone who visits can plant a seed
or water it with one click, no sign-in. Busy days are raised, richer beds where plants grow faster and bigger. The
garden lives on a daily clock and through the seasons: plants droop when nobody waters them, giants drop seeds into
their neighbours, and winter puts everything to rest.

<a href="https://commit-garden.ianr.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://commit-garden.ianr.dev/u/ianramosc/garden.svg?theme=dark">
    <img alt="An animated pixel-art garden on a GitHub contribution graph" src="https://commit-garden.ianr.dev/u/ianramosc/garden.svg?theme=light">
  </picture>
</a>

## Host your own

The instance at [commit-garden.ianr.dev](https://commit-garden.ianr.dev) runs only the maintainer's garden, as a demo:
any other username gets a `404` there. You get a garden by deploying your own copy, which takes one step plus a GitHub
token in `GITHUB_TOKEN`. Set `ALLOWED_USERS` to your own username, so your copy serves only your garden and strangers
can't spend your quota or your token (see [Costs and capacity](#costs-and-capacity)).

### The token

The token only reads public contribution calendars, so it needs no permissions at all. On GitHub, open **Settings →
Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**, give it a name and an
expiry, leave **Repository access** on **Public repositories** and add no permissions. A classic token with no scopes
works too.

### 1. Cloudflare Workers

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/IanRamosC/commit-garden)

The button copies the repository to your account, creates the D1 database and deploys the Worker. It asks for two
secrets: `GITHUB_TOKEN`, and `SALT_SECRET`, any long random string (`openssl rand -hex 32`). The free plan is enough.
Then set `ALLOWED_USERS = "your-username"` in the `[vars]` of `wrangler.toml`, in the repository the button created,
and deploy again: `wrangler deploy` replaces the Worker's variables with that file's (see the notes below).

### 2. Docker

```sh
docker run -d -e GITHUB_TOKEN=… -e ALLOWED_USERS=your-username -v garden:/data -p 8080:8080 ghcr.io/ianramosc/commit-garden
```

Or, with [`compose.yaml`](compose.yaml) and a `.env` holding `GITHUB_TOKEN` and `ALLOWED_USERS` (copy [`.env.example`](.env.example)):

```sh
docker compose up -d
```

The image holds only the bundled server and runs as a non-root user. The garden lives in the `garden` volume, and a
salt is generated there on the first start. The same image runs on Fly.io, Render, Railway, Coolify, any VPS, a home
server or a Raspberry Pi (it is built for `linux/amd64` and `linux/arm64`).

### 3. From source

Node 22.13 or later is required (the server uses the built-in `node:sqlite`). Any package manager works, since the
scripts are plain commands:

```sh
npm install          # or: pnpm install, yarn install, bun install
npm run build:node   # or: pnpm run build:node, …
GITHUB_TOKEN=… ALLOWED_USERS=your-username npm start
```

The server listens on port 8080 and keeps its data in `./data`.

### Put it in your README

Paste this into your profile README (the repository named after your username), with your copy's address in place of
`YOUR-HOST` and your username in place of `USERNAME`. A copy with `ALLOWED_USERS` unset also generates it on its landing
page, with the address and your name filled in.

```md
<a href="https://YOUR-HOST/u/USERNAME">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://YOUR-HOST/u/USERNAME/garden.svg?theme=dark">
    <img alt="A garden that visitors tend. Click plant or water below." src="https://YOUR-HOST/u/USERNAME/garden.svg?theme=light">
  </picture>
</a>

<a href="https://YOUR-HOST/u/USERNAME/plant"><img alt="Plant a seed" src="https://YOUR-HOST/button/plant.svg"></a>
<a href="https://YOUR-HOST/u/USERNAME/water"><img alt="Water the garden" src="https://YOUR-HOST/button/water.svg"></a>
```

Your garden is created the first time the image is viewed, with a seed for each day you contributed in the last 30
days. A click on "plant" or "water" applies the action and sends the visitor straight back to your profile, where the
newest change animates in. In the southern hemisphere, add `&hemisphere=south` to both image URLs so the seasons match
yours.

### Settings

The Node server and the Docker image read these from the environment; [`.env.example`](.env.example) lists them.
On Cloudflare, the secrets are Worker secrets (`wrangler secret put NAME`) and the rest are `[vars]` in
[`wrangler.toml`](wrangler.toml).

| Variable         | Default                          | Meaning                                                                                                                                           |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_TOKEN`   | (required)                       | The token above.                                                                                                                                  |
| `SALT_SECRET`    | generated into `DATA_DIR/salt`   | The secret for the visitor hash. Required on Cloudflare.                                                                                          |
| `PORT`           | `8080`                           | Node only.                                                                                                                                        |
| `DATA_DIR`       | `./data` (`/data` in the image)  | Node only. Where the SQLite database and the salt live.                                                                                           |
| `TRUST_PROXY`    | unset                            | Node only. `1` takes the visitor's IP from `X-Forwarded-For`. See below.                                                                          |
| `PAUSE_ACTIONS`  | unset                            | Any value but empty, `0` or `false` pauses plant and water.                                                                                       |
| `PAUSE_CREATION` | unset                            | The same, for the creation of new gardens.                                                                                                        |
| `BLOCKED_USERS`  | unset                            | Comma-separated usernames whose gardens are not served (a "paused" image) and can't be tended.                                                    |
| `ALLOWED_USERS`  | unset                            | Comma-separated usernames this copy serves; anyone else's routes are a `404`. **Recommended: your own username.** Unset or empty serves everyone. |
| `EXAMPLE_USER`   | `ianramosc`                      | The landing page's example garden. With `ALLOWED_USERS` set, it is used only if listed.                                                           |
| `GITHUB_API_URL` | `https://api.github.com/graphql` | GitHub's GraphQL endpoint; change it for GitHub Enterprise.                                                                                       |

### Notes for operators

- **Behind a reverse proxy**, set `TRUST_PROXY=1` so the limits see the visitor's IP rather than the proxy's. The
  server then takes the first `X-Forwarded-For` entry, so the proxy must **overwrite** that header, not append to it.
  Otherwise a visitor can send their own `X-Forwarded-For` and get past the per-visitor limits. In nginx:

  ```nginx
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header Host $host;
  ```

  Not `$proxy_add_x_forwarded_for`, which appends. A rate limit on `/u/*/plant` and `/u/*/water` at the proxy (for
  example 60 requests a minute per IP) adds a coarse outer layer.

- **Visitors without an IP** (no socket address, or no `CF-Connecting-IP` on Cloudflare) share one `"unknown"` visitor
  for the limits.
- **Kill switches on Cloudflare:** `wrangler deploy` replaces the Worker's variables with those in `wrangler.toml`, so
  `PAUSE_ACTIONS`, `PAUSE_CREATION`, `BLOCKED_USERS` and `ALLOWED_USERS` set in the dashboard are overwritten on the next deploy, and
  changing them in `wrangler.toml` takes a deploy. For a live switch, use the two switches in the database's `meta`
  table, which the app checks on every request (any value but empty, `0` or `false` turns them on):

  ```sh
  npx wrangler d1 execute DB --remote --command \
    "INSERT INTO meta (key, value) VALUES ('pause:actions', '1') ON CONFLICT (key) DO UPDATE SET value = excluded.value"
  ```

  Use `pause:creation` to pause new gardens, and `DELETE FROM meta WHERE key = 'pause:actions'` to resume. On the Node
  server, the same SQL works on `DATA_DIR/garden.db` with any SQLite client. Blocking a username has no live switch:
  it is `BLOCKED_USERS` only.

- **Migrations:** `npm run deploy` (which the Deploy button runs) does `wrangler deploy` first and then applies the D1
  migrations in [`migrations/`](migrations), so for a moment the new code runs against the old schema. Keep migrations
  additive. A breaking one has to be applied by hand (`npx wrangler d1 migrations apply DB --remote`) before
  deploying. The Node server creates its tables itself on start.
- **A deployment that already has a database** keeps its `database_id` in an untracked `wrangler.prod.toml` (gitignored)
  rather than in `wrangler.toml`, so the public file keeps working with the Deploy button.

## The rules in brief

- **The beds** are your contribution calendar: the last 53 weeks, exactly as GitHub shows them. The calendar rolls
  forward every day, and a bed's soil is as rich as that day's contribution level (0 to 4).
- **Plant** puts a seed on a random free bed: usually a flower (poppy, daisy, tulip or lavender), sometimes a tree (oak
  or pine), and one time in 25 a golden flower.
- **Water** counts once a day: it makes every plant grow a stage, two on rich soil, and quenches their thirst.
- **Every day** it may rain (more often in spring and autumn). After two dry days in a row plants get thirsty, and a
  plant left wilted for long can turn into a mushroom, which fades after four days. Healthy giants sow seeds into
  neighbouring beds in summer and autumn. Outside winter, each day you contribute plants a seed of your own.
- **Seasons** follow the real date. Summer grows fastest, autumn turns the canopies orange. Winter rests: nothing grows
  or wilts, "plant" builds a snowman and "water" scatters birdseed for the robins.
- Nothing a visitor does can remove what others planted, and nothing a visitor sends ends up in the image.

The full rules, and the reasoning behind them, are in [docs/design.md](docs/design.md).

## Privacy

- No cookies, no analytics and no tracking of visitors.
- Raw IP addresses are never stored or logged. The per-visitor limits count a keyed hash of the IP that changes every
  day, so the same visitor is a stranger tomorrow.
- The only stored data is public: your contribution levels, the garden itself and its rendered images.
- Gardens nobody has viewed for 90 days are deleted.

See [SECURITY.md](SECURITY.md) for what is stored in detail and how to report a vulnerability.

## Costs and capacity

A copy for one owner runs for nothing on Cloudflare's free plan, or on any small Node host. With `ALLOWED_USERS` set to
your username, the only garden is yours: each profile view is one request and each click one more, far below the free
plan's binding limit of 100,000 requests a day for the whole account. A view serves an image drawn in advance, so the
CPU and database limits don't bind either, and GitHub is asked for your calendar at most `refreshAttemptsPerDay` times a
day. A request for any other username is a `404` before the app touches the database or asks GitHub, so it costs one
request and nothing else.

Left open (`ALLOWED_USERS` unset or empty), your copy serves a garden to anyone who points a README at it, and every
one of those gardens spends your request quota and your token's GitHub rate limit. That is why the instance at
`commit-garden.ianr.dev` is kept to one garden. An open copy on the free plan holds at most 1,500 gardens
(`activeGardensCeiling`): at 50 views a day each, that is 75,000 requests, with room left for the clicks.

Every copy applies these limits, open or not. The numbers are `APP` in [`src/app/config.ts`](src/app/config.ts):

| Setting                  | Default | What it limits                                                                        |
| ------------------------ | ------- | ------------------------------------------------------------------------------------- |
| `activeGardensCeiling`   | 1,500   | Gardens in total. Beyond it, new names get a "sprouting" image instead of a garden.   |
| `newGardensPerDay`       | 1,000   | Gardens created a day. Only successful creations count.                               |
| `lookupsPerDay`          | 5,000   | GitHub lookups a day for names that have no garden yet, across all visitors.          |
| `missesPerVisitorPerDay` | 20      | Lookups a day, per visitor, that found no such user. See below.                       |
| `missingUserDays`        | 1       | How long a name GitHub doesn't know is remembered as missing.                         |
| `refreshAttemptsPerDay`  | 2       | GitHub requests a day per garden for its daily catch-up, so an outage isn't hammered. |
| `perVisitorPerAction`    | 3       | Plants, and waterings, per visitor per garden a day.                                  |
| `perGardenPlantsPerDay`  | 40      | Plants per garden a day, from all visitors together.                                  |
| `pruneAfterDays`         | 90      | Days without a view before a garden is deleted.                                       |

A lookup that fails because GitHub is down doesn't count toward `missesPerVisitorPerDay`, and neither does any request
from GitHub's image proxy, Camo (a `User-Agent` starting with `github-camo`): README images arrive through it without
the viewer's IP, so one of its addresses stands for many viewers. Those lookups are still bounded by `lookupsPerDay` and
by the missing-name cache. On an open copy, the remaining risk is a flood of `lookupsPerDay` distinct names that don't
exist: it spends the budget and pauses new gardens until UTC midnight, while existing gardens keep working. To guard
against it, add a Cloudflare rate-limiting rule (or a proxy rule) on `/u/*`, and set `pause:creation` in `meta` during
an attack. With `ALLOWED_USERS` set, names off the list never reach these lookups, so that flood can't happen.

Over a limit, nothing breaks: an image shows "sprouting, check back tomorrow", and a click still sends the visitor back
to the profile, without changing the garden.

## How it works

A change renders nothing: an action or the day's catch-up saves the new state and clears both cached images. The first
view of each theme after that draws it, serves it and caches it, so later views are little more than one database read,
and no single request pays for the rules and both renders together. There is no scheduler. The first request of a day for a
garden fetches the owner's calendar from GitHub and applies the missed days lazily, with randomness seeded by garden and
date, so catching up three days at once gives the same garden as three daily ticks. Each garden is one row, with its
state in a single JSON `state` column (see [`src/app/schema.ts`](src/app/schema.ts)), so the rules can change shape
without a migration. The rules (`src/rules`) and the renderer (`src/render`) are pure TypeScript with no I/O. The app
(`src/app`) speaks only web-standard `Request` and `Response`, and gets its storage, the visitor's IP, deferred work and
configuration through a `Platform` interface, with two adapters in `src/adapters`: Cloudflare Workers with D1, and a
standalone Node server with `node:sqlite`. The design document, [docs/design.md](docs/design.md), has the full picture.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and please follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
