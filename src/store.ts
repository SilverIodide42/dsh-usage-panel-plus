/**
 * The usage-history durable store. Records accumulate into one storage
 * domain (`usage_panel_plus`, single table `days`) keyed
 * `YYYY-MM-DD|provider|model` with the four token buckets plus per-day
 * counters (requests, turns) and the uncached-input cache-miss side. Writes
 * go through `KvTable.update()` (atomic read-modify-write queued per key), so
 * concurrent turns never interleave. The backend persists the domain to
 * `$DSH_HOME/storages/usage_panel_plus.json` (storage-json).
 *
 * The layout mirrors the reasonix daily-JSONL design (one row per day ×
 * model) with the aggregation moved into the storage layer: a query reads
 * the table entries intersecting the range instead of decoding per-day files.
 */

import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { UsageStorageDomain, UsageKvTable, UsageDomain } from './context-types.ts'
import type { UsageSample } from './query.ts'
import { providerOf } from './query.ts'
import { z } from 'zod'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** True when a KvTable.update() failure is the "no record to update" miss
 *  (the storage-domain error for an absent key) — the retry path seeds the
 *  row and re-applies. */
function isMissingRecord(err: unknown): boolean {
  return err instanceof Error && /no record .* to update/.test(err.message)
}

function isJournalRow(row: unknown): row is UsageJournalRow {
  if (row === null || typeof row !== 'object') return false
  const value = row as Partial<UsageJournalRow>
  return typeof value.key === 'string'
    && typeof value.session === 'string'
    && typeof value.target === 'string'
    && typeof value.snapshot === 'string'
}

/** The counters both tables carry: one model's usage over one bucket. */
export interface UsageCounters {
  provider: string
  model: string // canonical "provider/model"; "(unknown)" for unlabelled
  inputTokens: number // uncached input (the cache-miss side)
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  requests: number // usage events (API calls) in the bucket
  turns: number // completed turns attributed to this model in the bucket
  lastSeen: number // epoch ms of the newest sample
  /** Epoch ms of the OLDEST sample folded into this row. Optional: rows
   *  written before the field existed (and seeds) carry none; the loader's
   *  first accumulate backfills it from the sample's own event time. */
  firstSeen?: number
}

/** One row: a model's usage on one local calendar day. */
export interface UsageDayRow extends UsageCounters {
  day: string // "YYYY-MM-DD"
}

/** One row: a model's usage in one local calendar hour. */
export interface UsageHourRow extends UsageCounters {
  hour: string // "YYYY-MM-DDTHH"
}

export const usageDayRowSchema = z.object({
  day: z.string(),
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadTokens: z.number(),
  cacheWriteTokens: z.number(),
  requests: z.number(),
  turns: z.number(),
  lastSeen: z.number(),
  firstSeen: z.number().optional(),
})

export const usageHourRowSchema = z.object({
  hour: z.string(),
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadTokens: z.number(),
  cacheWriteTokens: z.number(),
  requests: z.number(),
  turns: z.number(),
  lastSeen: z.number(),
  firstSeen: z.number().optional(),
})

/** One row: one SESSION's usage of one model on one local calendar day. The
 *  session table is the only place that knows which conversation a call came
 *  from; the day/hour tables stay model-keyed (they predate the dimension and
 *  remain the aggregate source for every existing section). */
export interface UsageSessionRow extends UsageCounters {
  session: string
  day: string // "YYYY-MM-DD"
}

/** One session's metadata row: its display title (from `session/title`) and
 *  when the row last changed. The session id is the key. */
export interface UsageSessionMetaRow {
  session: string
  title: string
  updatedAt: number
}

/** How far one external session log has been folded into the day/hour tables
 *  (and, on a fresh pass, the session table). `count` is the inspected event
 *  array length; `lastSeq` the highest event seq seen. Optional stat fields
 *  let an unchanged quiet log skip a full read on later catch-up ticks. */
export interface FoldedEventFrontier {
  count: number
  lastSeq: number
  mtimeMs?: number
  size?: number
}

/** One write-ahead journal row for an in-flight backfill batch. `snapshot`
 *  is JSON: affected keys with their pre-write row values (or null). */
export const usageJournalRowSchema = z.object({
  key: z.string(),
  session: z.string(),
  target: z.string(),
  snapshot: z.string(),
})

export type UsageJournalRow = z.infer<typeof usageJournalRowSchema>

type BackfillTarget = 'all' | 'hours' | 'sessions'

interface JournalSnapshot {
  target: BackfillTarget
  dayRows?: Array<[string, UsageDayRow | null]>
  hourRows?: Array<[string, UsageHourRow | null]>
  sessionRows?: Array<[string, UsageSessionRow | null]>
  expectedFrontier?: FoldedEventFrontier
}

export const usageSessionRowSchema = z.object({
  session: z.string(),
  day: z.string(),
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadTokens: z.number(),
  cacheWriteTokens: z.number(),
  requests: z.number(),
  turns: z.number(),
  lastSeen: z.number(),
  firstSeen: z.number().optional(),
})

export const usageSessionMetaRowSchema = z.object({
  session: z.string(),
  title: z.string(),
  updatedAt: z.number(),
})

/** The domain's global singleton: the backfill cursor. Session ids already
 *  replayed into the store live here, so a reboot's backfill only folds
 *  sessions it has never seen (a full replay would double every counter —
 *  the fold's replace semantics only dedupe within one pass).
 *
 *  `liveFirstSeq` records, per session, the EXCLUSIVE END of the range a
 *  backfill may replay: [0, value) is backfill-owned, [value, ∞) is
 *  live-path-owned. It is written at two moments — when the live listener
 *  first observes a session (that first event's seq, or -1 when the boundary
 *  was unknown), and by /reset (the session's wipe-time log length, because
 *  the wipe destroyed everything below it and the rebuild must reconstruct
 *  exactly that span from the log). The next boot's backfill replays exactly
 *  the prefix before the boundary. */
export const usageHistoryDomain = defineDomain({
  name: 'usage_panel_plus',
  version: 1,
  global: {
    schema: z.object({
      backfilledSessions: z.array(z.string()),
      liveFirstSeq: z.record(z.string(), z.number()).optional(),
      // The hour table has its own pair of cursors: the day cursors were
      // already populated when the hour table arrived, so sharing them would
      // make the upgrade pass skip every session. `hoursReady` records that
      // the hour history covers every replayable session.
      hoursBackfilledSessions: z.array(z.string()).optional(),
      hoursLiveFirstSeq: z.record(z.string(), z.number()).optional(),
      hoursReady: z.boolean().optional(),
      // The session table arrived last and keeps its own cursor pair for the
      // same reason (`sessionsReady` = every replayable session was folded
      // into it). An install that predates it upgrades once, writing only the
      // session rows.
      sessionsBackfilledSessions: z.array(z.string()).optional(),
      sessionsLiveFirstSeq: z.record(z.string(), z.number()).optional(),
      sessionsReady: z.boolean().optional(),
      // Bumped whenever the session-dimension coverage RULES change (v2: the
      // day backfill no longer marks the session cursor, live-at-boot
      // sessions replay their whole pre-boot log). A store whose marker is
      // older than the code force-rebuilds the session tables once.
      sessionsCoverage: z.number().optional(),
      // Per-session event-log frontier for quiet sessions owned by another
      // DSH process. Lets catch-up fold only appended events instead of
      // skipping the session forever once it is in `backfilledSessions`.
      foldedEventFrontiers: z.record(z.string(), z.object({
        count: z.number(),
        lastSeq: z.number(),
        mtimeMs: z.number().optional(),
        size: z.number().optional(),
      })).optional(),
      // Set once the legacy `usage_history` domain has been folded into this
      // one. Without a persisted marker the import would repeat on every boot.
      legacyImported: z.boolean().optional(),
    }),
    initial: {
      backfilledSessions: [] as string[],
      liveFirstSeq: {},
      hoursBackfilledSessions: [] as string[],
      hoursLiveFirstSeq: {},
    },
  },
  // Four tables, one domain version: storage-domain builds an empty map for a
  // declared table the medium does not carry yet, so adding `hours` (or the
  // session tables) needs no version bump (and a bump would reject every
  // existing store outright — the domain format has no migration path).
  tables: {
    days: domainTable<string, UsageDayRow>(usageDayRowSchema),
    hours: domainTable<string, UsageHourRow>(usageHourRowSchema),
    sessions: domainTable<string, UsageSessionRow>(usageSessionRowSchema),
    session_meta: domainTable<string, UsageSessionMetaRow>(usageSessionMetaRowSchema),
    // Write-ahead baseline snapshots for backfill batches. A row survives only
    // until the batch's cursor commit lands; open-time recovery rolls back
    // any uncommitted rows and deletes committed journal entries.
    journal: domainTable<string, UsageJournalRow>(usageJournalRowSchema),
  },
})

/** key: `day|provider|model`. */
export function dayRowKey(day: string, provider: string, model: string): string {
  return `${day}|${provider}|${model}`
}

/** key: `hour|provider|model`. */
export function hourRowKey(hour: string, provider: string, model: string): string {
  return `${hour}|${provider}|${model}`
}

/** key: `session|day|provider|model`. */
export function sessionRowKey(session: string, day: string, provider: string, model: string): string {
  return `${session}|${day}|${provider}|${model}`
}

/** The domain global's value: the backfill cursor (see the
 *  `usageHistoryDomain` doc for the field semantics). */
interface UsageCursor {
  backfilledSessions?: string[]
  liveFirstSeq?: Record<string, number>
  hoursBackfilledSessions?: string[]
  hoursLiveFirstSeq?: Record<string, number>
  hoursReady?: boolean
  sessionsBackfilledSessions?: string[]
  sessionsLiveFirstSeq?: Record<string, number>
  sessionsReady?: boolean
  sessionsCoverage?: number
  foldedEventFrontiers?: Record<string, FoldedEventFrontier>
}

/** The session-dimension coverage rule version (see the cursor field). Bump
 *  when the rules for which span a session replay covers change; older
 *  stores then rebuild the session tables once on the next boot. */
export const SESSION_COVERAGE_VERSION = 2

export class UsageStore {
  private table: UsageKvTable<string, UsageDayRow> | null = null
  private hourTable: UsageKvTable<string, UsageHourRow> | null = null
  private sessionTable: UsageKvTable<string, UsageSessionRow> | null = null
  private sessionMetaTable: UsageKvTable<string, UsageSessionMetaRow> | null = null
  private journalTable: UsageKvTable<string, UsageJournalRow> | null = null
  private domainHandle: UsageDomain | null = null
  private ready: Promise<void>
  /** Set when the domain could not be opened (already-open race, corrupted
   *  file, ...). The store then runs DEGRADED: every operation fails
   *  per-call with a clear error and nothing persists, but no rejecting
   *  promise is ever left unobserved — an escaping rejection here used to
   *  be able to take the whole host down. */
  private openError?: unknown
  /** Serializes read-modify-write cycles on the backfill cursor. The domain
   *  only guarantees single-write ordering on its chain — a global.set is a
   *  whole-value overwrite, so two concurrent markSeenSessions calls would
   *  interleave get→set and lose one caller's ids (lost update). Chaining
   *  through this promise makes every get→set pair atomic within the
   *  process, which is the only concurrency that exists here. */
  private markChain: Promise<void> = Promise.resolve()
  /** Per-row write chains. `put`/`update` on a missing key is not atomic across
   *  concurrent callers: two live samples for the same brand-new row could both
   *  see "missing", both `put` the seed (the second overwriting the first's
   *  data), and both `update` — losing one sample forever. Chaining every
   *  mutation of one row makes the read-modify-write atomic within this
   *  process, which is the only concurrency that exists here. */
  private recordChains = new Map<string, Promise<void>>()
  /** Opt-in: fold the legacy `usage_history` domain in once at open. Only the
   *  host entry passes this; unit tests construct bare stores and must never
   *  read the machine's real ~/.dsh files. */
  private readonly importLegacy: boolean
  /** Source file for the one-time legacy import (overridable for tests). */
  private readonly legacyFile: string

  constructor(ctx: UsageStorageDomain, options: { importLegacy?: boolean; legacyFile?: string } = {}) {
    this.importLegacy = options.importLegacy === true
    this.legacyFile = options.legacyFile
      ?? process.env.DSH_USAGE_LEGACY_FILE
      ?? join(homedir(), '.dsh', 'storages', 'usage_history.json')
    // initialize() absorbs EVERY failure (sync throw surfaced through an
    // async boundary included): this.ready must always resolve, so awaiting
    // it can never itself become the unhandled rejection that kills the
    // process. Callers observe degradation per operation via requireTable().
    this.ready = this.initialize(ctx)
      .catch((err) => { this.openError = err })
  }

  private async initialize(ctx: UsageStorageDomain): Promise<void> {
    const domain = await ctx.open(usageHistoryDomain)
    this.domainHandle = domain
    this.table = domain.table('days') as UsageKvTable<string, UsageDayRow>
    this.hourTable = domain.table('hours') as UsageKvTable<string, UsageHourRow>
    this.sessionTable = domain.table('sessions') as UsageKvTable<string, UsageSessionRow>
    this.sessionMetaTable = domain.table('session_meta') as UsageKvTable<string, UsageSessionMetaRow>
    // Older hand-written test domains may not know the journal table yet;
    // production domains always expose it (declared in usageHistoryDomain).
    try {
      this.journalTable = (domain.table('journal') as UsageKvTable<string, UsageJournalRow> | undefined) ?? null
    } catch {
      this.journalTable = null
    }
    // One-time rebuild of pre-cursor rows (≤0.1.1 wrote the old request
    // semantics and no turns at all): rows paired with a completely empty
    // cursor cannot be told apart from a half-written new-world store, and
    // both recover by dropping the rows and letting the backfill replay
    // from scratch. The same path also heals a reset() torn by a crash
    // mid-wipe: reset() writes its empty cursor first, so leftover rows
    // always meet an empty cursor here. Running inside ready() means every
    // later record, mark, or cursor read — including the live listener's
    // first writes — lands after the decision, so no ordering race exists.
    const value = domain.global?.get() as UsageCursor | undefined
    const cursorEmpty = (value?.backfilledSessions?.length ?? 0) === 0
    const hasAnyRows = [this.table, this.hourTable, this.sessionTable, this.sessionMetaTable, this.journalTable]
      .some((table) => table !== null && table.keys().next().done === false)
    if (cursorEmpty && hasAnyRows) {
      for (const key of [...this.table.keys()]) await this.table.delete(key)
      for (const key of [...(this.hourTable?.keys() ?? [])]) await this.hourTable?.delete(key)
      for (const key of [...(this.sessionTable?.keys() ?? [])]) await this.sessionTable?.delete(key)
      for (const key of [...(this.sessionMetaTable?.keys() ?? [])]) await this.sessionMetaTable?.delete(key)
      await this.clearJournal()
    } else if (!cursorEmpty) {
      // A crash mid-backfill leaves uncommitted rows + a journal entry. Restore
      // the pre-batch rows before any scan, so retry replays from a clean slate.
      await this.recoverPendingJournal(value)
    }
    // Import the legacy `usage_history` domain once. This plugin ships under a
    // NEW domain name, so a fresh install rebuilds only the sessions whose logs
    // are still on disk; older usage (days / hours / cursors) stays behind in
    // the upstream domain file. Editing that JSON directly never sticks: the
    // host keeps the domain open in memory and rewrites the whole file on every
    // KvTable.update(). Going through domain.put()/global.set() instead puts
    // the values INTO the live domain, so every later flush carries them.
    if (this.importLegacy) await this.importLegacyOnce(domain)
  }

  /** Outcome of the one-time legacy import, for diagnostics and tests.
   *  Undefined until {@link importLegacyOnce} has run once. */
  legacyImport?: { days: number; hours: number; skipped: number; failed: number; conflicts: number } | 'skipped'

  /** One-way, one-time import of the upstream usage domain's day/hour rows and
   *  backfill cursors. Missing rows are imported; an EXISTING target row is
   *  never overwritten. The current session tables and their cursors are never
   *  touched.
   *
   *  A same-key collision is not proof that the two rows describe the same
   *  calls. A late import can meet a target row written from a different time
   *  span (or one that already contains the legacy history), so neither
   *  "legacy wins" nor summing is generally correct. Keeping the target row is
   *  the only non-destructive default; fresh installs have an empty target and
   *  therefore import every legacy row exactly as before.
   *
   *  Rows are validated before they are written: this method runs INSIDE
   *  initialize(), so a single malformed legacy row that threw would mark the
   *  whole store degraded and leave the panel permanently empty. Bad rows are
   *  skipped and counted instead. Writes are chunked because a real legacy
   *  domain holds hundreds of rows and one awaited write per row made first
   *  boot noticeably slower. */
  private async importLegacyOnce(domain: UsageDomain): Promise<void> {
    const global = domain.global?.get() as Record<string, unknown> | undefined
    if (global?.legacyImported === true) {
      this.legacyImport = 'skipped'
      return
    }

    const file = this.legacyFile
    if (!existsSync(file)) {
      this.legacyImport = 'skipped'
      return
    }
    let legacy: {
      tables?: { days?: Record<string, unknown>; hours?: Record<string, unknown> }
      global?: Record<string, unknown>
    }
    try {
      legacy = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      this.legacyImport = 'skipped' // a corrupt legacy file must never take the host down
      return
    }

    const rawDays = legacy.tables?.days ?? {}
    const rawHours = legacy.tables?.hours ?? {}
    if (Object.keys(rawDays).length === 0 && Object.keys(rawHours).length === 0) {
      this.legacyImport = 'skipped'
      return
    }

    let skipped = 0
    const dayRows: Array<[string, UsageDayRow]> = []
    const hourRows: Array<[string, UsageHourRow]> = []
    for (const [key, raw] of Object.entries(rawDays)) {
      const parsed = usageDayRowSchema.safeParse(raw)
      if (parsed.success) dayRows.push([key, parsed.data])
      else skipped++
    }
    for (const [key, raw] of Object.entries(rawHours)) {
      const parsed = usageHourRowSchema.safeParse(raw)
      if (parsed.success) hourRows.push([key, parsed.data])
      else skipped++
    }

    let failed = 0
    let conflicts = 0
    const writeChunk = async <T>(
      table: UsageKvTable<string, T> | null,
      rows: Array<[string, T]>,
    ): Promise<number> => {
      if (table === null) return 0
      let written = 0
      const CHUNK = 50
      for (let i = 0; i < rows.length; i += CHUNK) {
        await Promise.all(rows.slice(i, i + CHUNK).map(async ([key, row]) => {
          // A collision is not a duplicate proof (see the method doc): never
          // let a late legacy import erase usage the target already recorded.
          if (table.get(key) !== undefined) {
            conflicts++
            return
          }
          try {
            await table.put(key, row)
            written++
          } catch {
            failed++ // one unwritable row must not abort the import
          }
        }))
      }
      return written
    }
    const importedDays = await writeChunk(this.table, dayRows)
    const importedHours = await writeChunk(this.hourTable, hourRows)
    this.legacyImport = { days: importedDays, hours: importedHours, skipped, failed, conflicts }

    const lg = legacy.global ?? {}
    const mergedGlobal: Record<string, unknown> = { ...(global ?? {}) }
    const unionArray = (a: unknown, b: unknown): string[] =>
      [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].sort()
    for (const key of ['backfilledSessions', 'hoursBackfilledSessions']) {
      mergedGlobal[key] = unionArray(lg[key], mergedGlobal[key])
    }
    const unionMap = (a: unknown, b: unknown): Record<string, unknown> => {
      const out: Record<string, unknown> = { ...((b && typeof b === 'object' ? b : {}) as Record<string, unknown>) }
      if (a && typeof a === 'object') Object.assign(out, a)
      return out
    }
    for (const key of ['liveFirstSeq', 'hoursLiveFirstSeq']) {
      mergedGlobal[key] = unionMap(lg[key], mergedGlobal[key])
    }
    if (lg.hoursReady === true) mergedGlobal.hoursReady = true
    mergedGlobal.legacyImported = true
    // If this write fails the marker is absent, so the next boot re-imports:
    // the import is idempotent (missing rows only), so a retry is harmless.
    await domain.global.set(mergedGlobal)
  }

  /** The open failure when running degraded, else undefined (diagnostics). */
  get degradation(): unknown {
    return this.openError
  }

  /** Session ids already replayed into the store (the backfill cursor).
   *  A medium without a global (pre-cursor rows) yields an empty set, which
   *  would replay everything once — acceptable only for a fresh install, so
   *  callers pairing this with markSeenSessions still converge after one
   *  pass. */
  async seenSessions(): Promise<Set<string>> {
    await this.ready
    const value = this.cursor()
    return new Set(value?.backfilledSessions ?? [])
  }

  /** Per-session seq of the first LIVE-observed event (see the domain's
   *  `liveFirstSeq` doc). -1 = observed with an unknown boundary. */
  async liveSequences(): Promise<Map<string, number>> {
    await this.ready
    const value = this.cursor()
    return new Map(Object.entries(value?.liveFirstSeq ?? {}))
  }

  private cursor(): UsageCursor | undefined {
    return this.domainHandle?.global?.get() as UsageCursor | undefined
  }

  /** The cursor value for a read-modify-write cycle. Degraded stores fail
   *  here too: the cursor-writing methods must honor the same per-call
   *  failure contract as record() — silently succeeding while persisting
   *  nothing would make callers believe a replay boundary was durable. */
  private requireCursor(): UsageCursor {
    if (this.openError !== undefined) {
      const detail = this.openError instanceof Error ? this.openError.message : String(this.openError)
      throw new Error(`usage store degraded (domain unavailable: ${detail})`)
    }
    return this.cursor() ?? {}
  }

  /** Persist session ids as replayed (merges into the cursor). Calls are
   *  serialized through {@link markChain} so concurrent workers never lose
   *  each other's ids in a get→set interleaving. */
  async markSeenSessions(
    ids: Iterable<string>,
    frontiers?: Iterable<readonly [string, FoldedEventFrontier]>,
    options?: { hours?: boolean; sessions?: boolean },
  ): Promise<void> {
    const idList = [...ids]
    const frontierList = frontiers === undefined ? [] : [...frontiers]
    return this.serializeWrite(async () => {
      await this.ready
      const value = this.requireCursor()
      const seen = new Set(value.backfilledSessions ?? [])
      const hoursSeen = options?.hours === true ? new Set(value.hoursBackfilledSessions ?? []) : null
      const sessionsSeen = options?.sessions === true ? new Set(value.sessionsBackfilledSessions ?? []) : null
      for (const id of idList) {
        seen.add(id)
        hoursSeen?.add(id)
        sessionsSeen?.add(id)
      }
      const folded = { ...(value.foldedEventFrontiers ?? {}) }
      for (const [id, frontier] of frontierList) folded[id] = frontier
      // Spread the whole cursor: the hour cursors live in the same global, so
      // a day-cursor write that rebuilt the object field-by-field would erase
      // the upgrade pass's progress and rerun it on every boot.
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: [...seen],
        liveFirstSeq: value.liveFirstSeq ?? {},
        ...(hoursSeen === null ? {} : { hoursBackfilledSessions: [...hoursSeen] }),
        ...(sessionsSeen === null ? {} : { sessionsBackfilledSessions: [...sessionsSeen] }),
        ...(frontierList.length > 0 ? { foldedEventFrontiers: folded } : {}),
      })
      await this.deleteJournalEntries('all', idList)
      if (hoursSeen !== null) await this.deleteJournalEntries('hours', idList)
      if (sessionsSeen !== null) await this.deleteJournalEntries('sessions', idList)
    })
  }

  /** Record the first LIVE-observed seq per session (merges; the EARLIEST
   *  boundary wins — it is the safe partition point for prefix replays).
   *  Serialized through {@link markChain} like every other global rewrite. */
  async markLiveSequences(entries: Iterable<readonly [string, number]>): Promise<void> {
    const write = this.markChain.then(async () => {
      await this.ready
      const value = this.requireCursor()
      const merged: Record<string, number> = { ...(value.liveFirstSeq ?? {}) }
      let changed = false
      for (const [id, seq] of entries) {
        const prev = merged[id]
        if (prev === undefined || seq < prev) {
          merged[id] = seq
          changed = true
        }
      }
      if (!changed) return
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        liveFirstSeq: merged,
      })
    })
    this.markChain = write.then(
      () => undefined,
      () => undefined,
    )
    return write
  }

  /** Session ids already replayed into the HOUR table. The hour table
   *  arrived after the day cursors were populated, so it keeps its own seen
   *  set: sharing the day cursor would make the upgrade pass skip every
   *  session and leave the hour table empty forever. */
  async hoursSeenSessions(): Promise<Set<string>> {
    await this.ready
    return new Set(this.cursor()?.hoursBackfilledSessions ?? [])
  }

  /** Per-session seq of the first LIVE-observed event, hour-table share. */
  async hoursLiveSequences(): Promise<Map<string, number>> {
    await this.ready
    return new Map(Object.entries(this.cursor()?.hoursLiveFirstSeq ?? {}))
  }

  /** Persist hour-table replay progress (merges; serialized on the same
   *  chain as every other cursor write). */
  async markHoursSeenSessions(ids: Iterable<string>): Promise<void> {
    const idList = [...ids]
    return this.serializeWrite(async () => {
      await this.ready
      const value = this.requireCursor()
      const seen = new Set(value.hoursBackfilledSessions ?? [])
      for (const id of idList) seen.add(id)
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        hoursBackfilledSessions: [...seen],
      })
      await this.deleteJournalEntries('hours', idList)
    })
  }

  /** Record the hour-table live boundary per session (earliest wins). */
  async markHoursLiveSequences(entries: Iterable<readonly [string, number]>): Promise<void> {
    const write = this.markChain.then(async () => {
      await this.ready
      const value = this.requireCursor()
      const merged: Record<string, number> = { ...(value.hoursLiveFirstSeq ?? {}) }
      let changed = false
      for (const [id, seq] of entries) {
        const prev = merged[id]
        if (prev === undefined || seq < prev) {
          merged[id] = seq
          changed = true
        }
      }
      if (!changed) return
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        hoursLiveFirstSeq: merged,
      })
    })
    this.markChain = write.then(
      () => undefined,
      () => undefined,
    )
    return write
  }

  /** Whether the hour table covers every replayable session (initial install,
   *  upgrade pass, or a rebuild). */
  async hoursReady(): Promise<boolean> {
    await this.ready
    return this.cursor()?.hoursReady === true
  }

  /** Mark the hour history complete; the upgrade pass then never reruns. */
  async markHoursReady(): Promise<void> {
    const write = this.markChain.then(async () => {
      await this.ready
      const value = this.requireCursor()
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        hoursReady: true,
      })
    })
    this.markChain = write.then(
      () => undefined,
      () => undefined,
    )
    return write
  }

  /** Session ids already replayed into the SESSION table (its own cursor
   *  pair — same reason as the hour table: the older cursors were already
   *  populated when the dimension arrived). */
  async sessionsSeenSessions(): Promise<Set<string>> {
    await this.ready
    return new Set(this.cursor()?.sessionsBackfilledSessions ?? [])
  }

  /** Per-session seq of the first LIVE-observed event, session-table share. */
  async sessionsLiveSequences(): Promise<Map<string, number>> {
    await this.ready
    return new Map(Object.entries(this.cursor()?.sessionsLiveFirstSeq ?? {}))
  }

  /** Persist session-table replay progress (merges; serialized on the same
   *  chain as every other cursor write). */
  async markSessionsSeenSessions(ids: Iterable<string>): Promise<void> {
    const idList = [...ids]
    return this.serializeWrite(async () => {
      await this.ready
      const value = this.requireCursor()
      const seen = new Set(value.sessionsBackfilledSessions ?? [])
      for (const id of idList) seen.add(id)
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        sessionsBackfilledSessions: [...seen],
      })
      await this.deleteJournalEntries('sessions', idList)
    })
  }

  /** Record the session-table live boundary per session (earliest wins). */
  async markSessionsLiveSequences(entries: Iterable<readonly [string, number]>): Promise<void> {
    const write = this.markChain.then(async () => {
      await this.ready
      const value = this.requireCursor()
      const merged: Record<string, number> = { ...(value.sessionsLiveFirstSeq ?? {}) }
      let changed = false
      for (const [id, seq] of entries) {
        const prev = merged[id]
        if (prev === undefined || seq < prev) {
          merged[id] = seq
          changed = true
        }
      }
      if (!changed) return
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        sessionsLiveFirstSeq: merged,
      })
    })
    this.markChain = write.then(
      () => undefined,
      () => undefined,
    )
    return write
  }

  /** Whether the session table covers every replayable session. */
  async sessionsReady(): Promise<boolean> {
    await this.ready
    return this.cursor()?.sessionsReady === true
  }

  /** Mark the session dimension complete under the CURRENT coverage rules;
   *  the upgrade pass then never reruns. */
  async markSessionsReady(): Promise<void> {
    const write = this.markChain.then(async () => {
      await this.ready
      const value = this.requireCursor()
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        sessionsReady: true,
        sessionsCoverage: SESSION_COVERAGE_VERSION,
      })
    })
    this.markChain = write.then(
      () => undefined,
      () => undefined,
    )
    return write
  }

  /** The coverage-rule version the session tables were built under (0 for a
   *  store predating the marker). */
  async sessionsCoverage(): Promise<number> {
    await this.ready
    return this.cursor()?.sessionsCoverage ?? 0
  }

  /** Last cleanly folded event-log frontier per external session. */
  async foldedEventFrontiers(): Promise<Map<string, FoldedEventFrontier>> {
    await this.ready
    return new Map(Object.entries(this.cursor()?.foldedEventFrontiers ?? {}))
  }

  /** Commit a tail fold's new frontier (and release its write-ahead journal). */
  async markFoldedEventFrontiers(entries: Iterable<readonly [string, FoldedEventFrontier]>): Promise<void> {
    const list = [...entries]
    if (list.length === 0) return
    return this.serializeWrite(async () => {
      await this.ready
      const value = this.requireCursor()
      const merged = { ...(value.foldedEventFrontiers ?? {}) }
      for (const [id, frontier] of list) merged[id] = frontier
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        foldedEventFrontiers: merged,
      })
      await this.deleteJournalEntries('all', list.map(([id]) => id))
    })
  }

  /** Drop the session dimension's rows and cursors so the next sessions pass
   *  replays every persisted log from scratch under the current rules.
   *
   *  Deliberately leaves the day/hour tables and the session TITLES alone:
   *  only the session-keyed counters are being rebuilt, and a title is
   *  independent of any replay boundary. The live-boundary map is cleared
   *  too — a stale prefix boundary from an older boot would otherwise cap a
   *  live session's replay and re-create the very gap this rebuild heals. */
  async resetSessionsForRebuild(): Promise<void> {
    return this.serializeWrite(async () => {
      await this.ready
      const table = this.requireSessionTable()
      const value = this.requireCursor()
      // Cursor first (crash-safe ordering, same as reset()): a crash mid-wipe
      // leaves rows behind an empty cursor and the next boot wipes them again.
      await this.domainHandle?.global?.set({
        ...value,
        backfilledSessions: value.backfilledSessions ?? [],
        sessionsBackfilledSessions: [],
        sessionsLiveFirstSeq: {},
        sessionsReady: false,
        sessionsCoverage: 0,
      })
      for (const key of [...table.keys()]) await table.delete(key)
      await this.clearJournal('sessions')
    })
  }

  /** Drop every row and the whole cursor, re-bounding each named session at
   *  its WIPE-TIME WATERMARK (the store-rebuild escape hatch for corrupted
   *  history or attribution-logic upgrades).
   *
   *  The watermark matters because the wipe destroys the live path's already-
   *  recorded samples too: a still-open session's post-attach usage exists in
   *  no log-replay-free zone — it MUST be reconstructed from the persisted
   *  log like everything else. Bounding that session at its old attach
   *  boundary would make the follow-up backfill replay only the pre-attach
   *  prefix and strand the live-recorded span forever; bounding it at the
   *  log length captured at wipe time makes the backfill rebuild exactly the
   *  destroyed range [0, watermark) once, while events from the watermark on
   *  stay exclusive to the still-running live path. Sessions without a
   *  usable watermark carry the -1 sentinel (replay nothing — never risk a
   *  duplicate). */
  async reset(boundaries?: ReadonlyMap<string, number>): Promise<void> {
    return this.serializeWrite(() => this.resetLocked(boundaries))
  }

  /** Like reset(), but capture the live-session watermarks SYNCHRONOUSLY at
   *  call time (the caller awaits readyPromise first), before this reset is
   *  enqueued on the write barrier. Records already in flight are ahead of the
   *  reset in the FIFO barrier and below these watermarks → wiped and rebuilt
   *  by the rescan. Records for events arriving after this synchronous capture
   *  are enqueued BEHIND the reset and at/above the watermarks → they apply
   *  after the wipe and stay live-owned. This is why the callback must be
   *  synchronous: any await here would let an event commit its seq into the
   *  handle before capture while its record queues after the reset (double
   *  count). */
  resetWithBoundaries(
    buildBoundaries: (previous: ReadonlyMap<string, number>) => ReadonlyMap<string, number>,
  ): Promise<void> {
    const previous = new Map(Object.entries(this.cursor()?.liveFirstSeq ?? {}))
    const boundaries = buildBoundaries(previous)
    return this.serializeWrite(() => this.resetLocked(boundaries))
  }

  private async resetLocked(boundaries?: ReadonlyMap<string, number>): Promise<void> {
      await this.ready
      const table = this.requireTable()
      const hourTable = this.requireHourTable()
      const sessionTable = this.requireSessionTable()
      const sessionMetaTable = this.requireSessionMetaTable()
      const liveFirstSeq: Record<string, number> = {}
      if (boundaries) {
        for (const [id, seq] of boundaries) liveFirstSeq[id] = seq
      }
      // Crash-safe order: the cursor lands BEFORE the row wipe. A crash in
      // between then leaves rows behind an EMPTY cursor, which the
      // open-time rebuild drops before any replay; the reverse order would
      // leave an empty store behind an old "already seen" cursor, so the
      // next boot's backfill would skip every session (silent loss).
      //
      // All four tables and all three cursor pairs reset together: the rebuild
      // that follows replays every session through `record()`, which writes
      // the day, hour and session rows in one pass, so the derived tables
      // must start empty and their boundaries must equal the day boundary.
      await this.domainHandle?.global?.set({
        backfilledSessions: [],
        liveFirstSeq,
        hoursBackfilledSessions: [],
        hoursLiveFirstSeq: { ...liveFirstSeq },
        hoursReady: false,
        sessionsBackfilledSessions: [],
        sessionsLiveFirstSeq: { ...liveFirstSeq },
        sessionsReady: false,
        sessionsCoverage: 0,
        foldedEventFrontiers: {},
      })
      for (const key of [...table.keys()]) await table.delete(key)
      for (const key of [...hourTable.keys()]) await hourTable.delete(key)
      for (const key of [...sessionTable.keys()]) await sessionTable.delete(key)
      for (const key of [...sessionMetaTable.keys()]) await sessionMetaTable.delete(key)
      await this.clearJournal()
  }

  /** Opens the domain (lazily awaited by every operation). */
  async readyPromise(): Promise<void> {
    await this.ready
  }

  private requireTable(): UsageKvTable<string, UsageDayRow> {
    if (this.openError !== undefined) {
      const detail = this.openError instanceof Error ? this.openError.message : String(this.openError)
      throw new Error(`usage store degraded (domain unavailable: ${detail})`)
    }
    if (!this.table) throw new Error('usage store not ready')
    return this.table
  }

  private requireHourTable(): UsageKvTable<string, UsageHourRow> {
    if (this.openError !== undefined) {
      const detail = this.openError instanceof Error ? this.openError.message : String(this.openError)
      throw new Error(`usage store degraded (domain unavailable: ${detail})`)
    }
    if (!this.hourTable) throw new Error('usage store not ready')
    return this.hourTable
  }

  private requireSessionTable(): UsageKvTable<string, UsageSessionRow> {
    if (this.openError !== undefined) {
      const detail = this.openError instanceof Error ? this.openError.message : String(this.openError)
      throw new Error(`usage store degraded (domain unavailable: ${detail})`)
    }
    if (!this.sessionTable) throw new Error('usage store not ready')
    return this.sessionTable
  }

  private requireSessionMetaTable(): UsageKvTable<string, UsageSessionMetaRow> {
    if (this.openError !== undefined) {
      const detail = this.openError instanceof Error ? this.openError.message : String(this.openError)
      throw new Error(`usage store degraded (domain unavailable: ${detail})`)
    }
    if (!this.sessionMetaTable) throw new Error('usage store not ready')
    return this.sessionMetaTable
  }

  /** Remove the journal rows whose batch a committed cursor mark just made
   *  durable. A failure here leaves them for open-time cleanup. */
  private async deleteJournalEntries(target: BackfillTarget, ids: readonly string[]): Promise<void> {
    const journal = this.journalTable
    if (journal === null) return
    for (const id of ids) {
      const key = `${target}|${id}`
      if (isJournalRow(journal.get(key))) await journal.delete(key)
    }
  }

  /** Delete every journal-shaped row (test harnesses sometimes alias every
   *  table name onto the day table; ordinary day rows must be left alone). */
  private async clearJournal(target?: BackfillTarget): Promise<void> {
    const journal = this.journalTable
    if (journal === null) return
    for (const [key, row] of [...journal.entries()]) {
      if (isJournalRow(row) && (target === undefined || row.target === target)) await journal.delete(key)
    }
  }

  /** Whether a journal row's batch is already committed according to the
   *  cursor that survived a crash. New sessions commit via their seen set; a
   *  tail fold commits via the expected per-session event frontier. */
  private journalCommitted(value: UsageCursor | undefined, row: UsageJournalRow, snapshot: JournalSnapshot): boolean {
    if (snapshot.expectedFrontier !== undefined) {
      const current = value?.foldedEventFrontiers?.[row.session]
      return current !== undefined
        && current.count >= snapshot.expectedFrontier.count
        && current.lastSeq >= snapshot.expectedFrontier.lastSeq
    }
    const seen = row.target === 'all'
      ? value?.backfilledSessions
      : row.target === 'hours'
        ? value?.hoursBackfilledSessions
        : value?.sessionsBackfilledSessions
    return (seen ?? []).includes(row.session)
  }

  /** Corrupt/torn journal snapshots are fail-closed: without the baseline we
   *  cannot safely roll back or take a new baseline over partial rows. */
  private parseJournalSnapshot(key: string, row: UsageJournalRow): JournalSnapshot {
    let parsed: unknown
    try {
      parsed = JSON.parse(row.snapshot)
    } catch {
      throw new Error(`usage store: corrupt pending journal '${key}'`)
    }
    const snapshot = parsed as Partial<JournalSnapshot> | null
    if (snapshot === null || typeof snapshot !== 'object'
      || snapshot.target !== row.target
      || !Array.isArray(snapshot.dayRows)
      || !Array.isArray(snapshot.hourRows)
      || !Array.isArray(snapshot.sessionRows)) {
      throw new Error(`usage store: corrupt pending journal '${key}'`)
    }
    return snapshot as JournalSnapshot
  }

  /** Put/delete exactly the rows a pending batch touched back to its baseline. */
  private async restoreSnapshot(snapshot: JournalSnapshot): Promise<void> {
    const day = this.requireTable()
    const hour = this.requireHourTable()
    const session = this.requireSessionTable()
    for (const [key, row] of snapshot.dayRows ?? []) {
      if (row === null) await day.delete(key)
      else await day.put(key, row)
    }
    for (const [key, row] of snapshot.hourRows ?? []) {
      if (row === null) await hour.delete(key)
      else await hour.put(key, row)
    }
    for (const [key, row] of snapshot.sessionRows ?? []) {
      if (row === null) await session.delete(key)
      else await session.put(key, row)
    }
  }

  /** Startup recovery: roll back every uncommitted backfill batch and drop
   *  journal rows for batches whose cursor commit already landed. */
  private async recoverPendingJournal(value: UsageCursor | undefined): Promise<void> {
    const journal = this.journalTable
    if (journal === null) return
    for (const [key, row] of [...journal.entries()]) {
      if (!isJournalRow(row)) continue
      const snapshot = this.parseJournalSnapshot(key, row)
      if (!this.journalCommitted(value, row, snapshot)) await this.restoreSnapshot(snapshot)
      await journal.delete(key)
    }
  }

  /** Fold one atomic usage sample (a completed call or a turn marker) into
   *  the day's row, and into the matching hour row when the sample carries an
   *  hour key. Turn markers carry no model attribution (reasonix records them
   *  per source, not per model).
   *
   *  KvTable.update() requires an existing key ("no record to update"
   *  otherwise), so a miss is retried once after seeding the row with put().
   *  The put/update pair is not atomic against a concurrent writer for the
   *  same key, but the collector's fold dedupes by (turn, step) and the live
   *  listener + backfill never write the same key twice concurrently; the
   *  retry covers the first-writer race. The two writes are NOT transactional:
   *  a day row that lands while its hour row fails only shortens the hourly
   *  view, which is derived data. */
  async record(sample: UsageSample): Promise<void> {
    return this.serializeWrite(async () => {
      await this.recordDayUnlocked(sample)
      if (sample.hour !== undefined) await this.recordHourUnlocked(sample)
      // The session row is the only place the conversation dimension is kept.
      // A sample without a session id (title calls stay session-less by design,
      // exactly like reasonix) contributes to the day/hour aggregate only.
      if (sample.session !== undefined && sample.session !== '') await this.recordSessionUnlocked(sample)
    })
  }

  private async recordDayUnlocked(sample: UsageSample): Promise<void> {
    await this.ready
    const target = this.targetsOf(sample)
    await this.recordInto(
      this.requireTable(),
      dayRowKey(sample.day, target.provider, target.model),
      emptyDayRow(sample.day, target.provider, target.model),
      sample,
    )
  }

  /** Fold a sample into the HOUR table only. The upgrade pass uses this: the
   *  day cursors are already advanced, so replaying through `record()` would
   *  double every day row. */
  async recordHours(sample: UsageSample): Promise<void> {
    return this.serializeWrite(() => this.recordHourUnlocked(sample))
  }

  private async recordHourUnlocked(sample: UsageSample): Promise<void> {
    await this.ready
    const hour = sample.hour
    if (hour === undefined) throw new Error('usage store: recordHours needs sample.hour')
    const target = this.targetsOf(sample)
    await this.recordInto(
      this.requireHourTable(),
      hourRowKey(hour, target.provider, target.model),
      emptyHourRow(hour, target.provider, target.model),
      sample,
    )
  }

  /** Fold a sample into the SESSION table only. The session-dimension upgrade
   *  pass uses this: the older cursors are already advanced, so replaying
   *  through `record()` would double the day and hour rows. */
  async recordSession(sample: UsageSample): Promise<void> {
    return this.serializeWrite(() => this.recordSessionUnlocked(sample))
  }

  private async recordSessionUnlocked(sample: UsageSample): Promise<void> {
    await this.ready
    const session = sample.session
    if (session === undefined || session === '') throw new Error('usage store: recordSession needs sample.session')
    const target = this.targetsOf(sample)
    await this.recordInto(
      this.requireSessionTable(),
      sessionRowKey(session, sample.day, target.provider, target.model),
      emptySessionRow(session, sample.day, target.provider, target.model),
      sample,
    )
  }

  /** Upsert one session's display title (the `session/title` event value).
   *  An unchanged title is a no-op so automatic re-titling does not rewrite
   *  the row on every observation. */
  async recordSessionTitle(session: string, title: string): Promise<void> {
    if (session === '' || title === '') return
    return this.serializeWrite(async () => {
      await this.ready
      const table = this.requireSessionMetaTable()
      const now = Date.now()
      await this.serializeRow(`title:${session}`, async () => {
        const apply = (cur: UsageSessionMetaRow | undefined): UsageSessionMetaRow => {
          if (cur !== undefined && cur.title === title) return cur
          return { session, title, updatedAt: now }
        }
        try {
          await table.update(session, apply)
        } catch (err) {
          if (isMissingRecord(err)) {
            await table.put(session, apply(undefined))
            return
          }
          throw err
        }
      })
    })
  }

  /** Apply one session's staged backfill samples under the process-wide write
   *  barrier with a write-ahead baseline snapshot. If any row write fails the
   *  affected rows are restored to their exact pre-batch values, so a retry
   *  never replays a partial batch. The journal row stays until the caller's
   *  cursor commit lands (markSeenSessions / markFoldedEventFrontiers); a
   *  crash before that commit is rolled back by initialize() on next open. */
  async applySessionSamples(
    session: string,
    samples: readonly UsageSample[],
    target: BackfillTarget,
    expectedFrontier?: FoldedEventFrontier,
  ): Promise<void> {
    if (samples.length === 0) return
    return this.serializeWrite(async () => {
      await this.ready
      const dayTable = this.requireTable()
      const hourTable = this.requireHourTable()
      const sessionTable = this.requireSessionTable()
      const journal = this.journalTable
      if (journal === null) throw new Error('usage store not ready')
      const journalKey = `${target}|${session}`
      // A previous attempt's rollback may itself have failed transiently.
      // Never build a new baseline on top of its partial rows: roll it back
      // (or just drop a committed stale entry) before taking a fresh snapshot.
      const existing = journal.get(journalKey)
      if (isJournalRow(existing)) {
        const previous = this.parseJournalSnapshot(journalKey, existing)
        if (!this.journalCommitted(this.cursor(), existing, previous)) await this.restoreSnapshot(previous)
        await journal.delete(journalKey)
      }
      const dayKeys = new Set<string>()
      const hourKeys = new Set<string>()
      const sessionKeys = new Set<string>()
      for (const sample of samples) {
        const targetRow = this.targetsOf(sample)
        if (target === 'all' || target === 'sessions') {
          if (target === 'all') dayKeys.add(dayRowKey(sample.day, targetRow.provider, targetRow.model))
          if (sample.hour !== undefined && target === 'all') hourKeys.add(hourRowKey(sample.hour, targetRow.provider, targetRow.model))
          if (sample.session !== undefined && sample.session !== '') {
            sessionKeys.add(sessionRowKey(sample.session, sample.day, targetRow.provider, targetRow.model))
          } else if (target === 'sessions') {
            throw new Error('usage store: applySessionSamples(sessions) needs sample.session')
          }
        }
        if (target === 'hours') {
          if (sample.hour === undefined) throw new Error('usage store: applySessionSamples(hours) needs sample.hour')
          hourKeys.add(hourRowKey(sample.hour, targetRow.provider, targetRow.model))
        }
      }
      const snapshot: JournalSnapshot = {
        target,
        dayRows: [...dayKeys].map((key) => [key, dayTable.get(key) ?? null]),
        hourRows: [...hourKeys].map((key) => [key, hourTable.get(key) ?? null]),
        sessionRows: [...sessionKeys].map((key) => [key, sessionTable.get(key) ?? null]),
        ...(expectedFrontier === undefined ? {} : { expectedFrontier }),
      }
      await journal.put(journalKey, {
        key: journalKey,
        session,
        target,
        snapshot: JSON.stringify(snapshot),
      })
      try {
        for (const sample of samples) {
          if (target === 'all') {
            await this.recordDayUnlocked(sample)
            if (sample.hour !== undefined) await this.recordHourUnlocked(sample)
            if (sample.session !== undefined && sample.session !== '') await this.recordSessionUnlocked(sample)
          } else if (target === 'hours') {
            await this.recordHourUnlocked(sample)
          } else {
            await this.recordSessionUnlocked(sample)
          }
        }
      } catch (err) {
        try {
          await this.restoreSnapshot(snapshot)
          await journal.delete(journalKey)
        } catch {
          // Journal remains: next open() retries the idempotent restore.
        }
        throw err
      }
    })
  }

  /** Every known session title, keyed by session id. */
  async sessionTitles(): Promise<Map<string, string>> {
    await this.ready
    const out = new Map<string, string>()
    for (const [, row] of this.requireSessionMetaTable().entries()) {
      if (row.title !== '') out.set(row.session, row.title)
    }
    return out
  }

  /** All current session-table rows for one session (legacy-tail migration
   *  compares their totals with a full-log fold to infer the already folded
   *  prefix when an old store has a seen id but no event frontier). */
  async sessionRowsForSession(session: string): Promise<UsageSessionRow[]> {
    await this.ready
    const out: UsageSessionRow[] = []
    for (const [, row] of this.requireSessionTable().entries()) {
      if (row.session === session) out.push(row)
    }
    return out
  }

  /** The row identity a sample lands on: turn markers use the synthetic
   *  (turns) model, unlabelled calls the (unknown) one. */
  private targetsOf(sample: UsageSample): { provider: string; model: string } {
    return {
      provider: sample.turn ? 'default' : providerOf(sample.model && sample.model !== '' ? sample.model : '(unknown)'),
      model: sample.turn ? '(turns)' : sample.model && sample.model !== '' ? sample.model : '(unknown)',
    }
  }

  /** Run one row mutation after every earlier mutation of the same row. The
   *  returned promise still rejects with the caller's own error; the stored
   *  tail never rejects, so one failed write cannot wedge the chain. */
  private serializeRow<T>(key: string, run: () => Promise<T>): Promise<T> {
    const previous = this.recordChains.get(key) ?? Promise.resolve()
    const next = previous.then(run, run)
    const tail = next.then(() => undefined, () => undefined)
    this.recordChains.set(key, tail)
    void tail.finally(() => {
      if (this.recordChains.get(key) === tail) this.recordChains.delete(key)
    })
    return next
  }

  /** One process-wide FIFO write barrier for row batches, cursor marks and
   *  resets. The storage backend has no multi-row transaction: without this
   *  barrier a reset's wipe could interleave with live record() calls (or two
   *  cursor writers could lose one another's updates). */
  private serializeWrite<T>(run: () => Promise<T>): Promise<T> {
    const next = this.markChain.then(run, run)
    this.markChain = next.then(() => undefined, () => undefined)
    return next
  }

  private async recordInto<T extends UsageCounters>(
    table: UsageKvTable<string, T>,
    key: string,
    seed: T,
    sample: UsageSample,
  ): Promise<void> {
    await this.serializeRow(key, async () => {
      const apply = (cur: T | undefined): T => accumulate(cur ?? seed, sample)
      try {
        await table.update(key, apply)
      } catch (err) {
        if (isMissingRecord(err)) {
          // Create the row already folded: the old put(seed)+update pair left
          // a window where a second writer's put(seed) could overwrite the
          // first writer's sample and drop it.
          await table.put(key, apply(undefined))
          return
        }
        throw err
      }
    })
  }

  /** All rows whose day intersects [from, to] (inclusive). */
  async rangeRows(from: string, to: string): Promise<UsageDayRow[]> {
    await this.ready
    const table = this.requireTable()
    const out: UsageDayRow[] = []
    for (const [, row] of table.entries()) {
      if (row.day >= from && row.day <= to) out.push(row)
    }
    return out
  }

  /** All rows whose hour falls inside the inclusive calendar-day window
   *  [from, to]. Hour keys share one fixed-width shape, so plain string
   *  comparison is chronological. */
  async rangeHourRows(from: string, to: string): Promise<UsageHourRow[]> {
    await this.ready
    const table = this.requireHourTable()
    const lo = `${from}T00`
    const hi = `${to}T23`
    const out: UsageHourRow[] = []
    for (const [, row] of table.entries()) {
      if (row.hour >= lo && row.hour <= hi) out.push(row)
    }
    return out
  }

  /** All session rows whose day intersects [from, to] (inclusive). */
  async rangeSessionRows(from: string, to: string): Promise<UsageSessionRow[]> {
    await this.ready
    const table = this.requireSessionTable()
    const out: UsageSessionRow[] = []
    for (const [, row] of table.entries()) {
      if (row.day >= from && row.day <= to) out.push(row)
    }
    return out
  }

  /** Whether the session table has any row at all (diagnostics/tests). */
  async hasAnySessionRows(): Promise<boolean> {
    await this.ready
    return this.requireSessionTable().keys().next().done === false
  }

  /** Whether the day table has any row at all — the upgrade detector that
   *  separates "existing store" from "fresh install". */
  async hasAnyDayRows(): Promise<boolean> {
    await this.ready
    return this.requireTable().keys().next().done === false
  }

  /** The earliest day key the store holds, or null when it holds nothing.
   *  Backs the "all time" range preset: that window has no fixed length, so its
   *  start has to be read off the data rather than computed from today. */
  async firstDay(): Promise<string | null> {
    await this.ready
    const table = this.requireTable()
    let first: string | null = null
    for (const [, row] of table.entries()) {
      if (first === null || row.day < first) first = row.day
    }
    return first
  }

  /** Total row count (diagnostics / tests). */
  async count(): Promise<number> {
    await this.ready
    const table = this.requireTable()
    let n = 0
    for (const _ of table.entries()) n++
    return n
  }
}

function emptyDayRow(day: string, provider: string, model: string): UsageDayRow {
  return { ...emptyCounters(provider, model), day }
}

function emptyHourRow(hour: string, provider: string, model: string): UsageHourRow {
  return { ...emptyCounters(provider, model), hour }
}

function emptySessionRow(session: string, day: string, provider: string, model: string): UsageSessionRow {
  return { ...emptyCounters(provider, model), session, day }
}

function emptyCounters(provider: string, model: string): UsageCounters {
  return {
    provider,
    model,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    requests: 0,
    turns: 0,
    // 0 (not `Date.now()`): the first accumulate takes the sample's own event
    // time, so a row's lastSeen never carries the seed's wall clock.
    lastSeen: 0,
    firstSeen: undefined,
  }
}

/** Fold one sample into a row. The request marker and the token buckets are
 *  ORTHOGONAL: a marker counts one provider call whether or not that call
 *  reported tokens. `step/start` and started retries carry none (reasonix
 *  counts failed calls too); a `compaction/summary` reports usage for the very
 *  call it counts, so it sets both. A plain token sample leaves the marker
 *  unset — its call was already counted by its own step/start, and bumping
 *  requests here too would double every successful call.
 *
 *  `lastSeen`/`firstSeen` prefer the sample's own event time: during a
 *  historical replay every write happens "now", so a wall-clock stamp would
 *  collapse a range's ordering and make the session list's activity stamps
 *  meaningless. */
function accumulate<T extends UsageCounters>(base: T, sample: UsageSample): T {
  const at = typeof sample.at === 'number' && Number.isFinite(sample.at) ? sample.at : Date.now()
  const firstSeen = base.firstSeen === undefined ? at : Math.min(base.firstSeen, at)
  if (sample.turn) {
    return { ...base, turns: base.turns + 1, lastSeen: Math.max(base.lastSeen, at), firstSeen }
  }
  // Every bucket passes through `bucket()`: a NaN or negative can never enter a
  // durable row. NaN would be permanent (NaN + x stays NaN) and JSON.stringify
  // would serialize it as null, corrupting the panel's totals for that row
  // forever.
  return {
    ...base,
    requests: base.requests + (sample.request ? 1 : 0),
    inputTokens: base.inputTokens + bucket(sample.inputTokens),
    outputTokens: base.outputTokens + bucket(sample.outputTokens),
    cacheReadTokens: base.cacheReadTokens + bucket(sample.cacheReadTokens),
    cacheWriteTokens: base.cacheWriteTokens + bucket(sample.cacheWriteTokens),
    lastSeen: Math.max(base.lastSeen, at),
    firstSeen,
  }
}

/** A token count as a non-negative finite number; anything else is zero. */
function bucket(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}
