// The pieces of the Node server (design 5.9): its settings, the visitor's IP, the salt kept on disk,
// and the conversion between node:http and web Request/Response. server.ts puts them together.
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { AppEnv } from '../../app/platform'

/** No route reads a body; anything larger than this is refused before it is buffered. */
export const MAX_BODY_BYTES = 8 * 1024

export interface Settings {
  port: number
  dataDir: string
  trustProxy: boolean
  /** the app's settings, but SALT_SECRET may still be missing: loadSalt fills it in */
  env: Omit<AppEnv, 'SALT_SECRET'> & { SALT_SECRET: string | undefined }
}

const PASSED_THROUGH = [
  'PAUSE_ACTIONS',
  'PAUSE_CREATION',
  'BLOCKED_USERS',
  'ALLOWED_USERS',
  'EXAMPLE_USER',
  'GITHUB_API_URL',
] as const

/** Reads the settings from the environment. Throws with a message meant for the operator. */
export function readSettings(vars: Record<string, string | undefined>): Settings {
  const token = vars.GITHUB_TOKEN
  if (!token) {
    throw new Error(
      'GITHUB_TOKEN is required: a GitHub token with no permissions, used to read public contribution calendars',
    )
  }
  const port = vars.PORT === undefined || vars.PORT === '' ? 8080 : Number(vars.PORT)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a port number between 0 and 65535')
  }
  const env: Settings['env'] = { GITHUB_TOKEN: token, SALT_SECRET: vars.SALT_SECRET || undefined }
  for (const name of PASSED_THROUGH) {
    if (vars[name] !== undefined) env[name] = vars[name]
  }
  return { port, dataDir: vars.DATA_DIR || './data', trustProxy: vars.TRUST_PROXY === '1', env }
}

/**
 * The secret visitors are hashed with: SALT_SECRET when set, otherwise `${dataDir}/salt`, created on the
 * first start (32 random bytes as hex, readable by its owner only) so setup needs only the token.
 */
export function loadSalt(dataDir: string, fromEnv: string | undefined): string {
  if (fromEnv) return fromEnv
  const path = join(dataDir, 'salt')
  try {
    writeFileSync(path, `${randomBytes(32).toString('hex')}\n`, { mode: 0o600, flag: 'wx' })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
  }
  const salt = readFileSync(path, 'utf8').trim()
  if (!salt) throw new Error(`${path} is empty: delete it to generate a new salt, or set SALT_SECRET`)
  return salt
}

/** Creates the data directory, and any missing parents. */
export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true })
}

/**
 * The visitor's IP: the socket's address, or, behind a proxy the operator trusts (TRUST_PROXY=1), the
 * first X-Forwarded-For entry. The app only ever hashes it.
 */
export function clientIp(req: Request, socketAddress: string | undefined, trustProxy: boolean): string | null {
  if (trustProxy) {
    const first = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    if (first) return first
  }
  return socketAddress ?? null
}

/** Thrown while reading a body larger than MAX_BODY_BYTES. */
export class BodyTooLarge extends Error {}

async function readBody(req: IncomingMessage): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (Number(req.headers['content-length'] ?? 0) > MAX_BODY_BYTES) throw new BodyTooLarge()
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new BodyTooLarge()
    chunks.push(chunk)
  }
  return size ? new Uint8Array(Buffer.concat(chunks)) : undefined
}

/**
 * A web Request for a node:http request. Behind a trusted proxy the scheme comes from
 * X-Forwarded-Proto, so the landing page's snippets use the public https address.
 */
export async function toRequest(req: IncomingMessage, trustProxy: boolean): Promise<Request> {
  const forwarded = trustProxy
    ? String(req.headers['x-forwarded-proto'] ?? '')
        .split(',')[0]
        ?.trim()
    : ''
  const scheme = forwarded === 'https' || forwarded === 'http' ? forwarded : 'http'
  const url = new URL(`${scheme}://${req.headers.host ?? 'localhost'}`)
  // only the path and query come from the request line, so neither a protocol-relative path
  // (`GET //evil.example/x`) nor an absolute-form target can change the origin
  const raw = req.url ?? '/'
  const target = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? new URL(raw) : null
  const pathAndQuery = target ? target.pathname + target.search : raw
  const q = pathAndQuery.indexOf('?')
  url.pathname = q < 0 ? pathAndQuery : pathAndQuery.slice(0, q)
  url.search = q < 0 ? '' : pathAndQuery.slice(q)
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue
    for (const v of Array.isArray(value) ? value : [value]) headers.append(name, v)
  }
  const method = req.method ?? 'GET'
  const body = await readBody(req)
  return new Request(url, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body })
}

/** Writes a web Response to node:http, streaming its body. */
export async function sendResponse(res: ServerResponse, response: Response): Promise<void> {
  const headers: Record<string, string> = {}
  response.headers.forEach((value, name) => (headers[name] = value))
  res.writeHead(response.status, headers)
  if (!response.body) {
    res.end()
    return
  }
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      // wait for the socket to drain before reading more, so a slow client doesn't buffer it all
      if (!res.write(value)) {
        await new Promise((resolve) => {
          res.once('drain', resolve)
          res.once('close', resolve)
        })
      }
      if (res.destroyed) {
        await reader.cancel().catch(() => {})
        return
      }
    }
    res.end()
  } finally {
    reader.releaseLock()
  }
}
