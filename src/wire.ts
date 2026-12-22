/**
 * Wire contract shared by the host aggregation layer and the browser panel,
 * plus the JSON request/response helpers for the /usage-panel-plus/api route handlers.
 * These types mirror the reasonix stats wire (internal/stats/query.go +
 * desktop/stats_app.go): the aggregate response the panel renders maps 1:1
 * to the panel sections (totals, derived stats, daily trend, per-model
 * split). No Node or DOM types leak into the shared declarations — the HTTP
 * helpers are host-only and import the node faces explicitly.
 */

import type { UsageHttpRequest, UsageHttpResponse } from './context-types.ts'

/** One bucket's token usage and turn count in a trend series. The `day`
 *  field is the bucket key: "YYYY-MM-DD" in day mode, "YYYY-MM-DDTHH" in
 *  hour mode (see {@link UsageStatsRange.granularity}). */
export interface DailyTokenUsage {
  day: string // bucket key; "YYYY-MM-DD" or "YYYY-MM-DDTHH", local calendar
  total: number // provider-inclusive tokens (input+output+cache reads/writes)
  byModel: Record<string, number> // model ref -> tokens
  byProvider: Record<string, number> // provider name -> tokens
  requests: number // usage events (API calls)
  turns: number // completed turns
  cacheHit: number // cached input tokens in the bucket
  cacheMiss: number // uncached input tokens in the bucket
}

/** One model's aggregate within the range. */
export interface ModelTokenUsage {
  model: string
  provider: string
  tokens: number
  percent: number // 0..100
  /** Cached input tokens this model served in the range. Optional: an older
   *  host does not send it, and the row then shows no hit rate rather than a
   *  fabricated 0%. */
  cacheHit?: number
  /** Uncached input tokens (input + cache writes) — the hit rate's
   *  denominator together with `cacheHit`. */
  cacheMiss?: number
}

/** One provider's aggregate within the range (each provider may serve several models). */
export interface ProviderTokenUsage {
  provider: string
  tokens: number
  percent: number
}

/** One session's aggregate within the range (the session dimension).
 *
 *  A session is the DSH conversation the calls were made from; the store's
 *  session table carries the id on every sample. `title` is the session's own
 *  `session/title` value when its log carries one, else ''. The times are
 *  epoch milliseconds of the earliest/latest sample INSIDE the range (0 when
 *  the row carries none). */
export interface SessionTokenUsage {
  session: string
  title: string
  tokens: number
  requests: number
  turns: number
  cacheHit: number
  cacheMiss: number
  firstSeen: number
  lastSeen: number
  /** This session's model split, sorted by tokens desc; percent is relative
   *  to THIS session's tokens (0 when it has no token traffic). */
  models: ModelTokenUsage[]
}

/** Structural shape of one session-table row the aggregation reads. Kept in
 *  the wire layer (not imported from store.ts) so the query engine stays a
 *  pure data transform with no storage import. */
export interface SessionUsageRowLike {
  session: string
  day: string
  provider: string
  model: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  requests: number
  turns: number
  lastSeen: number
  /** Earliest sample folded into the row; absent on rows written before the
   *  field existed (their lastSeen is the fallback). */
  firstSeen?: number
}

/** Totals of the immediately preceding window of the same length — the
 *  comparison baseline the summary cards show as a delta. */
export interface RangeComparison {
  tokens: number
  requests: number
  turns: number
  sessions: number
  activeDays: number
  cacheHit: number
  cacheMiss: number
}

/** The aggregate the shared sample fold produces: totals, derived stats and
 *  the per-bucket series. The session dimension and the comparison window are
 *  composed onto it by the host's range builder (they are not derivable from
 *  the model-keyed bucket rows). */
export interface UsageStatsAggregate {
  from: string // inclusive
  to: string // inclusive
  // Totals
  tokens: number // provider-inclusive (input + output + cache reads/writes)
  requests: number // usage events (API calls)
  turns: number // completed turns
  cacheHit: number
  cacheMiss: number
  // Derived
  activeDays: number
  topModel: string
  topProvider: string
  // Series
  /** Bucket size of `daily`: day presets and custom ranges group per day;
   *  the "today" / "last 3 days" presets group per local hour. */
  granularity: 'day' | 'hour'
  daily: DailyTokenUsage[]
  models: ModelTokenUsage[]
  providers: ProviderTokenUsage[]
}

/** The full aggregate the panel renders for one time range. */
export interface UsageStatsRange extends UsageStatsAggregate {
  /** Distinct sessions with any usage (tokens, requests or turns) in range. */
  sessionCount: number
  /** Per-session aggregates, sorted by tokens desc. Capped at
   *  {@link MAX_SESSIONS_IN_RESPONSE}; `sessionCount` stays exact. */
  sessions: SessionTokenUsage[]
  /** Requests whose model attribution could not be resolved (the
   *  first-request-of-a-session case). They are inside `requests` already;
   *  this is the honest accounting of that share. */
  unknownRequests: number
  /** Same-length window immediately before `from` (all-zero when there is no
   *  history there). `null` when a host predates the comparison: the cards then
   *  render without badges rather than lying about a change. */
  previous: RangeComparison | null
}

/** Response cap for the per-session list. The session dimension is a
 *  drill-down, not a bulk export; the count stays exact. */
export const MAX_SESSIONS_IN_RESPONSE = 200

/** The host's clock/timezone contract for the browser panel. Every persisted
 *  day/hour key is a HOST-local calendar key, so calendar "today", the
 *  heatmap window, CSV timestamps and session date labels all follow this
 *  clock instead of the browser's own timezone. */
export interface UsageClock {
  /** Host-local calendar day key, "YYYY-MM-DD". */
  today: string
  /** IANA zone name when the runtime resolves one (e.g. Asia/Shanghai). */
  timeZone: string
  /** Host UTC offset in minutes at `now` (east of UTC positive); fallback
   *  when an IANA zone is unavailable. */
  utcOffsetMinutes: number
  /** Host epoch milliseconds when the clock was sampled. */
  now: number
}

/** The usage statistics panel aggregate request. */
export interface UsageStatsRequest {
  /** "today" | "3" | "7" | "14" | "30" | "90" | "all" | "custom".
   *  `all` runs from the store's earliest day up to today (see resolveRange). */
  range: string
  from?: string // "YYYY-MM-DD", custom only
  to?: string // "YYYY-MM-DD", custom only
}

/** The backfill (historical session scan) progress state. */
export interface BackfillStatus {
  running: boolean
  total: number
  done: number
  scannedSessions: number
  lastSessionId?: string
  error?: string
  /** Sessions deferred because another DSH process is still writing their log;
   *  a later catch-up pass folds them. */
  pendingSessions?: number
  /** Durable writes this generation refused (degraded domain, I/O failure). */
  recordFailures?: number
}

// ── HTTP helpers (host half only) ─────────────────────────────────────────

/** Default cap for a JSON request body. The panel posts tiny objects
 *  ({ range, from?, to? }); the cap only bounds a misbehaving trusted
 *  client, so 64 KiB is generous. */
const MAX_JSON_BODY_BYTES = 64 * 1024

/** One line of an async-iterable request body read as UTF-8 text. */
export async function readJsonBody(req: UsageHttpRequest, maxBytes: number = MAX_JSON_BODY_BYTES): Promise<unknown> {
  // Collect raw bytes and decode once: a multi-byte UTF-8 character split
  // across two network chunks must not turn into U+FFFD.
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk as Uint8Array)
    bytes += buf.byteLength
    if (bytes > maxBytes) {
      throw new UsageError(413, `request body exceeds ${maxBytes} bytes`)
    }
    chunks.push(buf)
  }
  if (bytes === 0) return undefined
  const body = Buffer.concat(chunks).toString('utf8')
  if (body === '') return undefined
  try {
    return JSON.parse(body)
  } catch {
    throw new UsageError(400, 'invalid json body')
  }
}

/** A user-visible error carrying its HTTP status. */
export class UsageError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export function writeJson(res: UsageHttpResponse, value: unknown, status = 200): void {
  res.statusCode = status
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

export function writeError(res: UsageHttpResponse, err: unknown): void {
  const status = err instanceof UsageError ? err.status : 500
  // Deliberate 4xx carries its user-facing message; an unexpected 500 must
  // not echo internal error text (paths, driver messages) to the client —
  // the route handler logs the real error server-side.
  const message = err instanceof UsageError ? err.message : 'internal error'
  writeJson(res, { ok: false, error: { code: 'usage_api_error', message } }, status)
}
