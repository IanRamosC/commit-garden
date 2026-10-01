# commit-garden

A garden that grows on your GitHub contribution graph, right in your profile README. Anyone who visits can plant a seed
or water it with one click, no sign-in. Busy days are richer beds where plants grow faster and bigger. The garden lives
on a daily clock and through the seasons: plants droop when nobody waters them, giants drop seeds into their
neighbours, and winter puts everything to rest.

<a href="https://commit-garden.ianr.dev">
  <img alt="An animated pixel-art garden on a GitHub contribution graph" src="https://commit-garden.ianr.dev/u/ianramosc/garden.svg?theme=dark">
</a>

The instance at [commit-garden.ianr.dev](https://commit-garden.ianr.dev) serves only its owner's garden; any other
username gets a `404` there. You get a garden by running your own copy.

## Host your own

Every path needs a GitHub token in `GITHUB_TOKEN`. Set `ALLOWED_USERS` to your own username, so your copy serves only
your garden and strangers can't spend your quota or your token's rate limit.

**The token** only reads public contribution calendars. On GitHub, open **Settings → Developer settings → Personal
access tokens → Fine-grained tokens → Generate new token**, leave **Repository access** on **Public repositories**
(read-only) and add no permissions.

### 1. Cloudflare Workers

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/IanRamosC/commit-garden)

The button copies the repository to your account, creates the D1 database and deploys the Worker. It asks for two
secrets: `GITHUB_TOKEN`, and `SALT_SECRET`, any long random string (`openssl rand -hex 32`). Then set
`ALLOWED_USERS = "your-username"` under `[vars]` in `wrangler.toml`, in the repository the button created, and deploy
again.

### 2. Docker

```sh
git clone https://github.com/IanRamosC/commit-garden.git && cd commit-garden
cp .env.example .env   # fill in GITHUB_TOKEN and ALLOWED_USERS
docker compose up -d
```

The server listens on port 8080 and keeps its data, and a salt generated on the first start, in the `garden` volume.

### 3. From source

Node 22.13 or later is required (the server uses the built-in `node:sqlite`):

```sh
npm install
npm run build:node
GITHUB_TOKEN=… ALLOWED_USERS=your-username npm start
```

`npm start` also reads a `.env` file if there is one. The data lives in `./data`.

## Put it in your README

Paste this into your profile README, with your copy's address in place of `YOUR-HOST` and your username in place of
`USERNAME`:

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

The garden is created the first time the image is viewed. In the southern hemisphere, add `&hemisphere=south` to both
image URLs so the seasons match yours.

## Settings

The Node server and the Docker image read these from the environment (see `.env.example`). On Cloudflare,
`GITHUB_TOKEN` and `SALT_SECRET` are Worker secrets (`wrangler secret put NAME`, or `.dev.vars` for `npm run dev:cf`,
see `.dev.vars.example`) and the rest are `[vars]` in `wrangler.toml`.

| Variable         | Default                          | Meaning                                                                                                      |
| ---------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GITHUB_TOKEN`   | (required)                       | The token above.                                                                                             |
| `ALLOWED_USERS`  | empty                            | Comma-separated usernames this copy serves; others get a `404`. **Recommended: your own username.** Empty serves everyone. |
| `SALT_SECRET`    | generated into `DATA_DIR/salt`   | The secret for the daily visitor hash. Required on Cloudflare.                                               |
| `PORT`           | `8080`                           | Node only.                                                                                                   |
| `DATA_DIR`       | `./data` (`/data` in the image)  | Node only. Where the SQLite database and the salt live.                                                      |
| `TRUST_PROXY`    | unset                            | Node only. `1` takes the visitor's IP from the first `X-Forwarded-For` entry. See below.                     |
| `PAUSE_ACTIONS`  | empty                            | Any value but empty, `0` or `false` pauses plant and water.                                                  |
| `PAUSE_CREATION` | empty                            | The same, for the creation of new gardens.                                                                   |
| `BLOCKED_USERS`  | empty                            | Comma-separated usernames whose gardens are not served.                                                      |
| `EXAMPLE_USER`   | `ianramosc`                      | The landing page's example garden.                                                                           |
| `GITHUB_API_URL` | `https://api.github.com/graphql` | GitHub's GraphQL endpoint; change it for GitHub Enterprise.                                                  |

## Notes for operators

- **Kill switches:** `wrangler deploy` replaces the Worker's variables with those in `wrangler.toml`, so changing a
  `PAUSE_*` variable takes a deploy. For a live switch, set a key in the database's `meta` table, which the app checks
  on every request:

  ```sh
  npx wrangler d1 execute DB --remote --command \
    "INSERT INTO meta (key, value) VALUES ('pause:actions', '1') ON CONFLICT (key) DO UPDATE SET value = excluded.value"
  ```

  Use `pause:creation` to pause new gardens, and `DELETE FROM meta WHERE key = 'pause:actions'` to resume. On the Node
  server, the same SQL works on `DATA_DIR/garden.db` with any SQLite client.
- **`TRUST_PROXY=1`** is safe only behind a proxy that **overwrites** `X-Forwarded-For` (in nginx,
  `proxy_set_header X-Forwarded-For $remote_addr;`, not `$proxy_add_x_forwarded_for`). Otherwise a visitor can send
  their own header and get past the per-visitor limits.
- **Migrations stay additive:** `npm run deploy` runs `wrangler deploy` first and applies the D1 migrations in
  `migrations/` after it, so for a moment the new code runs against the old schema. The Node server creates its tables
  itself on start.
- **Free plan:** a copy kept to one owner costs one request per profile view and one per click, far below Cloudflare's
  free limit of 100,000 requests a day. An open copy holds at most 1,500 gardens (`APP` in `src/app/config.ts`).

## License

[MIT](LICENSE)
