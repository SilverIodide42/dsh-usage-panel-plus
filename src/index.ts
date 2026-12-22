/**
 * dsh-usage-panel-plus host half: the /usage-panel-plus/api fenced JSON routes
 * (range aggregate + backfill status), the durable usage store, and the
 * collector that folds live session events plus the one-time historical
 * session backfill. Every request passes the same browser-trust fence as the
 * /api gateway (Host-header loopback, a trusted authority, or this listener's
 * own bind address — see trust-fence.ts for which host line publishes which).
 *
 * The panel's data flow mirrors the reasonix usage stats feature: usage is
 * recorded observationally (never alters the event stream; a bad disk state
 * must never interrupt a turn), aggregated per day × model, and served to
 * the browser half over the fenced route.
 */

import type { Context, UsageWebRuntime, UsageWebStartup } from './context-types.ts'
import type { TrustInputs } from './trust-fence.ts'
import { UsageStore, SESSION_COVERAGE_VERSION } from './store.ts'
import { UsageCollector } from './collector.ts'
import { buildUsageRoute } from './routes.ts'

export const name = 'dsh-usage-panel-plus'

/** Services required before mounting: the webserver routes, the session
 *  persistence + live store (backfill + live events), and the storage domain
 *  hub (durable rows). */
export const inject = ['webServer', 'sessionPersistence', 'sessions', 'storageDomain']

export interface UsageStatsConfig {
  /** The source label recorded with every live sample ("" = unlabelled). */
  source?: string
  /** Backfill concurrency (default 4). */
  backfillConcurrency?: number
  /** How long a session log must stay untouched before another DSH process'
   *  session is folded (default 120 s). Below this the file may still be
   *  mid-append and folding it would strand the rest of that session. */
  quietMs?: number
  /** Catch-up scan interval in ms (default 5 min, 0 disables the tick). */
  catchUpIntervalMs?: number
}

/**
 * The store is a PROCESS-level singleton, keyed on globalThis.
 *
 * Why: `storageDomain.open()` allows each domain name to be opened exactly
 * once per process and offers no close. A hot reload (fiber dispose +
 * re-import + fresh `apply()`) therefore constructs a NEW UsageStore whose
 * open('usage_panel_plus') hits "DomainError: domain 'usage_panel_plus' is already
 * open" — which surfaces as a FATAL host load failure and takes the whole
 * backend down (observed twice, 2026-08-22). The module cache is cleared by
 * every reload, so module-level state cannot carry the instance across; the
 * host's globalThis can. Reusing one store across fibers is safe: the domain
 * handle stays valid for the process lifetime, the collector (whose listeners
 * ride ctx.effect disposers) is per-fiber, and every other resource this
 * plugin mounts is effect-managed.
 */
const STORE_KEY = '__dshUsagePanelPlusStore'

/** Reset the process-level store cache (test seam only). */
export function _resetSharedStoreForTests(): void {
  delete (globalThis as unknown as Record<string, unknown>)[STORE_KEY]
}

function sharedStore(storageDomain: Context['storageDomain']): UsageStore {
  const g = globalThis as unknown as { [STORE_KEY]?: UsageStore }
  const existing = g[STORE_KEY]
  if (existing) return existing
  // The constructor never throws on an unavailable domain — it degrades
  // internally (see UsageStore.initialize) — so caching it here is safe.
  // `importLegacy` folds the upstream `usage_history` domain into this plugin's
  // own `usage_panel_plus` domain at first open. It is disabled under vitest:
  // the specs build bare contexts and must never read (or race) the machine's
  // real stores. DSH_USAGE_LEGACY_FILE can point the import at another file.
  const created = new UsageStore(storageDomain, {
    importLegacy: process.env.VITEST === undefined,
  })
  g[STORE_KEY] = created
  return created
}

export function apply(ctx: Context, config: UsageStatsConfig = {}): void {
  const store = sharedStore(ctx.storageDomain)
  const collector = new UsageCollector(ctx, store, {
    source: config.source,
    backfillConcurrency: config.backfillConcurrency,
    quietMs: config.quietMs,
  })

  // The /usage-panel-plus/api trust inputs, resolved live so the fence reads the same sources
  // the /api gateway derives them from. DSH 0.2.1-alpha.2 moved the explicit
  // authorities onto the `webStartup` provider, deleted `webRuntime` (whose list
  // also carried the LAN literals sampled at bind time), and began admitting the
  // listener's own bind address independently of that list; both host lines stay
  // served by reading the two providers in turn and always publishing the bind
  // address the request arrived on.
  //
  // webRuntime comes first because on the lines that publish it, it is the list
  // the official fence is wired to: its `web-runtime` row samples the LAN
  // literals at bind time and appends the invocation's authorities, making it a
  // superset of `webStartup.trustedHosts` (the CLI flags alone).
  //
  // Both providers are probed with ctx.get(): cordis' traced Context throws on a
  // direct property read of a service the host does not register, and this runs
  // inside the route handler's fence call, where a throw escapes to the
  // webserver's bare 400 instead of a fence decision.
  const trust = (): TrustInputs => {
    const runtime = ctx.get('webRuntime') as UsageWebRuntime | undefined
    const startup = ctx.get('webStartup') as UsageWebStartup | undefined
    return {
      trustedHosts: runtime?.trustedHosts ?? startup?.trustedHosts ?? [],
      bindHost: ctx.webServer.host,
      protocol: ctx.webServer.protocol ?? 'http:',
    }
  }

  // One abortable scan at a time: the initial boot backfill and any /reset
  // rescan share this controller slot, so a rebuild cancels the scan before
  // it and fiber teardown aborts whatever is in flight.
  let scanController: AbortController | null = null
  let disposed = false
  const rescan = async (): Promise<void> => {
    scanController?.abort()
    const controller = new AbortController()
    scanController = controller
    await store.readyPromise()
    if (disposed) return
    await collector.backfill(ctx.sessionPersistence, ctx.sessions, controller.signal)
  }

  // The /reset rebuild pipeline. Concurrent callers COALESCE into one
  // in-flight run instead of racing it: two overlapping rebuilds would wipe
  // each other's partial results and could answer ok with a half-scanned
  // store (the second run's backfill call would hit the collector's
  // running guard and no-op). Coalescing keeps exactly one wipe+rebuild in
  // flight; everyone who asked gets its outcome.
  let resetInFlight: Promise<void> | null = null
  const isRebuilding = (): boolean => resetInFlight !== null
  /** The boot or catch-up cycle currently running, if any. /reset waits for
   *  it to finish (and those cycles bail at their next await once isRebuilding
   *  turns true) so a wipe and a periodic scan never interleave their passes. */
  let activeCycle: Promise<void> | null = null
  const resetAndRescan = (): Promise<void> => {
    if (resetInFlight) return resetInFlight
    resetInFlight = (async () => {
      // Watermark every LIVE session at wipe time. The wipe destroys the
      // live path's already-recorded samples too, so each open session must
      // be re-bounded at its CURRENT log length — not at its old attach
      // boundary — or the follow-up backfill would rebuild only the
      // pre-attach prefix and strand everything the live pass recorded
      // since. [0, watermark) is then rebuilt from the log exactly once;
      // events from the watermark on stay exclusive to the running live
      // path. A session whose seq cannot be read keeps its previous cursor
      // boundary, or the -1 sentinel when none exists (replay nothing —
      // never risk a duplicate). Dead sessions get no entry: nothing
      // live-owned is outstanding for them, so a full replay is exact.
      // Wait for the domain once, then capture every watermark synchronously
      // when resetWithBoundaries is called. Records already in flight sit
      // ahead of the reset in the FIFO barrier (their events are below these
      // watermarks → wiped and replayed); events arriving after this atomic
      // capture enqueue behind the reset (at/above the watermarks → applied
      // after the wipe and kept live-owned).
      await store.readyPromise()
      while (activeCycle !== null) await activeCycle.catch(() => {})
      await store.resetWithBoundaries((previous) => {
        const boundaries = new Map<string, number>()
        for (const handle of ctx.sessions.list()) {
          const seq = handle.seq
          if (typeof seq === 'number' && Number.isFinite(seq) && seq >= 0) {
            boundaries.set(handle.id, seq)
            continue
          }
          const old = previous.get(handle.id)
          boundaries.set(handle.id, typeof old === 'number' ? old : -1)
        }
        return boundaries
      })
      await rescan()
    })().finally(() => {
      resetInFlight = null
    })
    return resetInFlight
  }

  // Mount the fenced route. The disposer runs on fiber teardown (HMR-safe).
  ctx.effect(() => {
    const route = buildUsageRoute(ctx, { store, collector, trust, isRebuilding, resetAndRescan })
    const dispose = ctx.webServer.register(route as never)
    return dispose
  }, 'dsh-usage-panel-plus: routes')

  // Start the live event listener and kick off the one-time backfill. The
  // backfill runs after the routes mount so the UI can poll status. The
  // disposer aborts an in-flight scan: without it, a fiber teardown (plugin
  // reload) would leave the scan running fire-and-forget behind the closed
  // domain.
  //
  // The hour table arrived after the day cursors were populated, so an
  // existing install has day rows but no hour history. After every clean day
  // pass, replay any logs the hour cursor has NOT seen. `hoursReady` must not
  // short-circuit this check: a session first attached to the live listener
  // after that flag was set still has a pre-attach prefix to recover. Seen
  // sessions are skipped by the collector, so an already-covered boot is a
  // cheap list-and-return rather than a second replay.
  const ensureHourHistory = async (): Promise<void> => {
    await store.readyPromise()
    if (disposed || isRebuilding()) return
    if (!(await store.hasAnyDayRows())) return
    if (disposed || isRebuilding()) return
    // The upgrade boundary: a session still open right now must replay its
    // pre-upgrade prefix from the log, and the live path owns everything from
    // this seq on. Same sampling rule as resetAndRescan.
    const previous = await store.hoursLiveSequences()
    if (disposed || isRebuilding()) return
    const boundaries = new Map<string, number>()
    for (const handle of ctx.sessions.list()) {
      const seq = handle.seq
      if (typeof seq === 'number' && Number.isFinite(seq) && seq >= 0) {
        boundaries.set(handle.id, seq)
        continue
      }
      const old = previous.get(handle.id)
      boundaries.set(handle.id, typeof old === 'number' ? old : -1)
    }
    await store.markHoursLiveSequences(boundaries)
    if (disposed || isRebuilding()) return
    scanController?.abort()
    const controller = new AbortController()
    scanController = controller
    await collector.backfillHours(ctx.sessionPersistence, ctx.sessions, controller.signal)
  }

  // The session table arrived last: an existing install has day/hour rows but
  // no conversation dimension. After every clean day pass, replay any logs
  // the session cursor has NOT seen. `sessionsReady` is deliberately not an
  // early return: a session attached after that flag was set can have a
  // boundary but no seen marker, and skipping here used to strand its whole
  // pre-attach history forever. The coverage-version rebuild remains a
  // one-time reset; ordinary boots only replay unseen sessions.
  const ensureSessionHistory = async (): Promise<void> => {
    await store.readyPromise()
    if (disposed || isRebuilding()) return
    if (!(await store.hasAnyDayRows())) return
    if (disposed || isRebuilding()) return
    const coverage = await store.sessionsCoverage()
    if (disposed || isRebuilding()) return
    if (coverage < SESSION_COVERAGE_VERSION) await store.resetSessionsForRebuild()
    const previous = await store.sessionsLiveSequences()
    if (disposed || isRebuilding()) return
    const boundaries = new Map<string, number>()
    for (const handle of ctx.sessions.list()) {
      const seq = handle.seq
      if (typeof seq === 'number' && Number.isFinite(seq) && seq >= 0) {
        boundaries.set(handle.id, seq)
        continue
      }
      const old = previous.get(handle.id)
      boundaries.set(handle.id, typeof old === 'number' ? old : -1)
    }
    await store.markSessionsLiveSequences(boundaries)
    if (disposed || isRebuilding()) return
    scanController?.abort()
    const controller = new AbortController()
    scanController = controller
    await collector.backfillSessions(ctx.sessionPersistence, ctx.sessions, controller.signal)
  }

  // One boot pass, then a slow tick. Without the tick, a session created after
  // this process started — a `headless`/`web` profile run, a CLI session, or a
  // second DSH instance — stays invisible until the next restart, which is
  // exactly the traffic the panel used to be missing. Multiple profiles cannot
  // share the domain (the storage backend has no cross-process lock and
  // rewrites the whole document per writer), so ONE instance folds the others'
  // sessions from their logs once those logs go quiet.
  const runHistoryCycle = async (): Promise<void> => {
    if (disposed) return
    await rescan()
    if (disposed) return
    await ensureHourHistory()
    if (disposed) return
    await ensureSessionHistory()
  }
  const CATCH_UP_MS_DEFAULT = 5 * 60_000
  const catchUpMs = config.catchUpIntervalMs ?? CATCH_UP_MS_DEFAULT
  let catchingUp = false
  const runTrackedCycle = (): Promise<void> => {
    const run = runHistoryCycle()
    const tracked = run.finally(() => {
      if (activeCycle === tracked) activeCycle = null
    })
    activeCycle = tracked
    return tracked
  }
  const catchUp = async (): Promise<void> => {
    if (catchingUp || collector.running || isRebuilding() || activeCycle !== null) return
    catchingUp = true
    try {
      await runTrackedCycle()
    } catch {
      // Best-effort: a failed tick must not kill the timer; the next one retries.
    } finally {
      catchingUp = false
    }
  }

  ctx.effect(() => {
    disposed = false
    collector.start()
    // Startup is best-effort like a tick: a degraded/unavailable storage domain
    // must never become an unhandled rejection during host boot.
    void runTrackedCycle().catch((err: unknown) => {
      const logger = (ctx as unknown as { logger?: { warn(message: unknown): void } }).logger
      logger?.warn(err instanceof Error ? err : new Error(String(err)))
    })
    const timer = catchUpMs > 0 ? setInterval(() => { void catchUp() }, catchUpMs) : null
    return () => {
      disposed = true
      if (timer !== null) clearInterval(timer)
      scanController?.abort()
    }
  }, 'dsh-usage-panel-plus: collector')
}

export type { UsageCollector, UsageFold } from './collector.ts'
export type { UsageStore } from './store.ts'
export type {
  UsageStatsRange,
  UsageStatsAggregate,
  UsageStatsRequest,
  SessionTokenUsage,
  RangeComparison,
  DailyTokenUsage,
  ModelTokenUsage,
  ProviderTokenUsage,
  BackfillStatus,
} from './wire.ts'
