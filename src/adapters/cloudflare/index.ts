// The Cloudflare Workers entry (design 5.9): D1 for storage, CF-Connecting-IP for the visitor, and
// ctx.waitUntil for the work finished after the response. The settings are wrangler.toml's [vars]; the
// two secrets, GITHUB_TOKEN and SALT_SECRET, are Worker secrets (.dev.vars.example lists them).
import { createApp } from '../../app/app'
import type { AppEnv } from '../../app/platform'
import { createD1Store } from './d1-store'

export interface Env extends AppEnv {
  DB: D1Database
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    if (!env.GITHUB_TOKEN || !env.SALT_SECRET) {
      // names only: a secret's value never reaches a log or a response
      console.error('commit-garden: set the GITHUB_TOKEN and SALT_SECRET secrets (see .dev.vars.example)')
      return new Response('commit-garden is not configured yet', { status: 503 })
    }
    const app = createApp({
      store: createD1Store(env.DB),
      env,
      clientIp: (r) => r.headers.get('CF-Connecting-IP'),
      defer: (work) => ctx.waitUntil(work),
      now: () => new Date(),
      // looked up on each call, so the runtime's fetch keeps its `this`
      fetch: (input, init) => fetch(input, init),
    })
    return app(req)
  },
} satisfies ExportedHandler<Env>
