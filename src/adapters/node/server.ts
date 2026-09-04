// The standalone Node server (design 5.9): node:http in front of the portable app, node:sqlite for
// storage, no dependencies. Built into one file, dist/server.mjs, by `build:node`.
//
// It logs one line, `listening on <port>`, and otherwise only failures: nothing per request, no IP
// addresses, no token and no salt.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { createApp } from '../../app/app'
import { BodyTooLarge, clientIp, ensureDir, loadSalt, readSettings, sendResponse, toRequest } from './http'
import { createSqliteStore } from './sqlite-store'

/** How long a request may take, headers included, before the socket is closed. */
const REQUEST_TIMEOUT_MS = 15_000
const HEADERS_TIMEOUT_MS = 10_000
/** How long shutdown waits for open requests before closing their sockets: well under Docker's 10 s stop timeout. */
const SHUTDOWN_GRACE_MS = 5_000

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function main(): void {
  let settings
  let salt
  try {
    settings = readSettings(process.env)
    ensureDir(settings.dataDir)
    salt = loadSalt(settings.dataDir, settings.env.SALT_SECRET)
  } catch (e) {
    console.error(`commit-garden: ${message(e)}`)
    process.exit(1)
  }
  const { port, dataDir, trustProxy } = settings

  const deferred = new Set<Promise<unknown>>()
  const sockets = new WeakMap<Request, string | undefined>()

  const app = createApp({
    store: createSqliteStore(join(dataDir, 'garden.db')),
    env: { ...settings.env, SALT_SECRET: salt },
    clientIp: (req) => clientIp(req, sockets.get(req), trustProxy),
    defer(work) {
      const kept: Promise<unknown> = work
        .catch((e: unknown) => console.error(`commit-garden: deferred work failed: ${message(e)}`))
        .finally(() => deferred.delete(kept))
      deferred.add(kept)
    },
    now: () => new Date(),
    fetch: (input, init) => fetch(input, init),
  })

  const server = createServer(async (nodeReq, nodeRes) => {
    try {
      let req: Request
      try {
        req = await toRequest(nodeReq, trustProxy)
      } catch (e) {
        const tooLarge = e instanceof BodyTooLarge
        nodeRes.writeHead(tooLarge ? 413 : 400, { 'content-type': 'text/plain', connection: 'close' })
        nodeRes.end(tooLarge ? 'request body too large' : 'bad request')
        return
      }
      sockets.set(req, nodeReq.socket.remoteAddress)
      await sendResponse(nodeRes, await app(req))
    } catch (e) {
      console.error(`commit-garden: request failed: ${message(e)}`)
      if (!nodeRes.headersSent) nodeRes.writeHead(500, { 'content-type': 'text/plain' })
      nodeRes.end()
    }
  })
  server.requestTimeout = REQUEST_TIMEOUT_MS
  server.headersTimeout = HEADERS_TIMEOUT_MS

  let stopping = false
  async function shutdown(): Promise<void> {
    if (stopping) return
    stopping = true
    // stop accepting, let open requests finish, then the work they deferred
    const closed = new Promise((resolve) => server.close(resolve))
    server.closeIdleConnections()
    const grace = setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS)
    await closed
    clearTimeout(grace)
    while (deferred.size) await Promise.allSettled([...deferred])
    process.exit(0)
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)

  server.on('error', (e) => {
    console.error(`commit-garden: ${message(e)}`)
    process.exit(1)
  })
  server.listen(port, () => {
    console.log(`listening on ${(server.address() as AddressInfo).port}`)
  })
}

main()
