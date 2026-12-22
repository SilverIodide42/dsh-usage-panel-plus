/**
 * High-risk consistency regressions:
 *  - a backfill batch interrupted by abort/write failure/crash never double counts;
 *  - reset holds the write barrier so live records cannot fall into the wipe gap;
 *  - quiet external session logs already in `seen` still receive appended tails.
 */
import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UsageCollector } from '../src/collector.ts'
import { UsageStore } from '../src/store.ts'
import type { UsageKvTable, UsageStorageDomain } from '../src/context-types.ts'
import type { UsageSessionEvent, UsageSessionPersistence } from '../src/context-types.ts'
import type { UsageSample } from '../src/query.ts'

const DAY = '2026-11-16'
const HOUR = `${DAY}T12`

function sample(inputTokens: number, over: Partial<UsageSample> = {}): UsageSample {
  return {
    day: DAY,
    hour: HOUR,
    model: 'deepseek/deepseek-chat',
    inputTokens,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    ...over,
  }
}

type Hook = (table: string, op: 'get' | 'put' | 'delete' | 'update' | 'global-set', key?: string) => void | Promise<void>

/** Realistic in-memory domain: every table is distinct, mutations are async
 *  and an optional hook can delay or fail any of them. */
function memoryDomain(initialGlobal?: Record<string, unknown>) {
  const tables: Record<string, Map<string, unknown>> = {
    days: new Map(),
    hours: new Map(),
    sessions: new Map(),
    session_meta: new Map(),
    journal: new Map(),
  }
  let global: Record<string, unknown> = initialGlobal ?? {
    backfilledSessions: [],
    liveFirstSeq: {},
    hoursBackfilledSessions: [],
    hoursLiveFirstSeq: {},
  }
  let hook: Hook | undefined
  const table = <K extends string, V>(name: string): UsageKvTable<K, V> => {
    const rows = tables[name]!
    return {
      get: (key: K) => rows.get(key) as V | undefined,
      entries: () => rows.entries() as IterableIterator<[K, V]>,
      keys: () => rows.keys() as IterableIterator<K>,
      get size() { return rows.size },
      put: async (key: K, value: V) => {
        await hook?.(name, 'put', key)
        rows.set(key, value)
      },
      delete: async (key: K) => {
        await hook?.(name, 'delete', key)
        return rows.delete(key)
      },
      update: async (key: K, fn: (current: V) => V) => {
        const current = rows.get(key) as V | undefined
        if (current === undefined) throw new Error(`domain 'usage_panel_plus' table '${name}' has no record '${key}' to update`)
        await hook?.(name, 'update', key)
        const next = fn(current)
        rows.set(key, next)
        return next
      },
    }
  }
  const domain = {
    table: (name: keyof typeof tables) => table(name),
    global: {
      get: () => global,
      set: async (value: Record<string, unknown>) => {
        await hook?.('global', 'global-set')
        global = value
      },
    },
  }
  const storage: UsageStorageDomain = { open: async () => domain as never }
  return {
    storage,
    tables,
    global: () => global,
    setHook: (next: Hook | undefined) => { hook = next },
  }
}

const dirs: string[] = []
function scratchRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-consistency-'))
  dirs.push(root)
  return root
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeLog(root: string, id: string, ageMs = 10 * 60_000, contents = 'placeholder'): void {
  const dir = join(root, 'ws', id)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'session.v4.jsonl.zstd')
  writeFileSync(file, contents)
  const when = new Date(Date.now() - ageMs)
  utimesSync(file, when, when)
}

function message(seq: number, turn: number, inputTokens: number): UsageSessionEvent {
  return {
    type: 'assistant/message',
    seq,
    time: new Date(2026, 10, 16, 12).getTime(),
    data: {
      turn,
      step: 1,
      usage: { inputTokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
      message: { source: { provider: 'deepseek', model: 'deepseek-chat' } },
    },
  } as UsageSessionEvent
}

function chunk(seq: number, turn: number, inputTokens: number): UsageSessionEvent {
  return {
    type: 'assistant/chunk',
    seq,
    time: new Date(2026, 10, 16, 12).getTime(),
    data: {
      turn,
      step: 1,
      chunk: { type: 'usage', usage: { inputTokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } },
    },
  } as UsageSessionEvent
}

function persistence(events: () => UsageSessionEvent[], options: { eventCounts?: boolean } = {}): UsageSessionPersistence {
  return {
    list: async () => [options.eventCounts === true ? { header: { id: 'ext-1', }, eventCount: events().length } : { id: 'ext-1' }],
    open: async () => ({
      id: 'ext-1',
      header: { id: 'ext-1' },
      access: 'read',
      inheritedEventCount: 0,
      read: async (offset: number) => ({ events: offset === 0 ? events() : [] }),
      close: async () => {},
    }),
    inspect: async () => ({ meta: { id: 'ext-1' }, events: events(), inheritedEventCount: 0 }),
  } as UsageSessionPersistence
}

const noLive = { list: () => [] } as never
const ctx = { on: () => {} } as never

async function dayTotal(store: UsageStore): Promise<number> {
  const rows = await store.rangeRows(DAY, DAY)
  return rows.reduce((sum, row) => sum + row.inputTokens, 0)
}
async function hourTotal(store: UsageStore): Promise<number> {
  const rows = await store.rangeHourRows(DAY, DAY)
  return rows.reduce((sum, row) => sum + row.inputTokens, 0)
}
async function sessionTotal(store: UsageStore): Promise<number> {
  const rows = await store.rangeSessionRows(DAY, DAY)
  return rows.reduce((sum, row) => sum + row.inputTokens, 0)
}

describe('backfill batch idempotence (write failure, abort, crash journal)', () => {
  it('rolls back a mid-batch write failure across day/hour/session rows and retries exactly once', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    const collector = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const events = [message(1, 1, 100), message(2, 2, 100), message(3, 3, 100)]
    let failing = true
    let dayWrites = 0
    h.setHook((table, op) => {
      if (!failing || table !== 'days' || (op !== 'put' && op !== 'update')) return
      dayWrites++
      if (dayWrites >= 2) throw new Error('disk full on second sample')
    })

    await collector.backfill(persistence(() => events), noLive)

    expect(collector.status.error).toContain('disk full on second sample')
    expect((await store.seenSessions()).has('ext-1')).toBe(false)
    expect(h.tables.journal!.size).toBe(0)
    expect(await dayTotal(store)).toBe(0)
    expect(await hourTotal(store)).toBe(0)
    expect(await sessionTotal(store)).toBe(0)

    failing = false
    await collector.backfill(persistence(() => events), noLive)

    expect(collector.status.error).toBeUndefined()
    expect((await store.seenSessions()).has('ext-1')).toBe(true)
    expect(await dayTotal(store)).toBe(300)
    expect(await hourTotal(store)).toBe(300)
    expect(await sessionTotal(store)).toBe(300)

    // Another pass must not add the same three samples again.
    await collector.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(300)
    expect(await hourTotal(store)).toBe(300)
  })

  it('finishes the bounded commit and records the session seen when abort fires mid-batch', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    const collector = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const events = [message(1, 1, 100), message(2, 2, 100), message(3, 3, 100)]
    const controller = new AbortController()
    let dayWrites = 0
    h.setHook((table, op) => {
      if (table === 'days' && (op === 'put' || op === 'update')) {
        dayWrites++
        if (dayWrites === 1) controller.abort()
      }
    })

    await collector.backfill(persistence(() => events), noLive, controller.signal)

    expect(collector.status.error).toBeUndefined()
    expect((await store.seenSessions()).has('ext-1')).toBe(true)
    expect(h.tables.journal!.size).toBe(0)
    expect(await dayTotal(store)).toBe(300)
    expect(await hourTotal(store)).toBe(300)

    await collector.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(300)
  })

  it('rolls back a prior failed rollback before taking a new baseline on retry', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    const collector = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const events = [message(1, 1, 100), message(2, 2, 100), message(3, 3, 100)]
    let dayWrites = 0
    let rollbackFails = false
    h.setHook((table, op) => {
      if (table === 'days' && (op === 'put' || op === 'update')) {
        dayWrites++
        if (dayWrites === 2) {
          rollbackFails = true
          throw new Error('disk full')
        }
      }
      if (rollbackFails && op === 'delete') throw new Error('rollback write failed')
    })

    await collector.backfill(persistence(() => events), noLive)
    expect(collector.status.error).toContain('disk full')
    expect((await store.seenSessions()).has('ext-1')).toBe(false)
    expect(h.tables.journal!.size).toBe(1)
    expect(await dayTotal(store)).toBe(100) // partial rows left by the failed rollback

    h.setHook(undefined)
    await collector.backfill(persistence(() => events), noLive)
    expect(collector.status.error).toBeUndefined()
    expect(h.tables.journal!.size).toBe(0)
    expect(await dayTotal(store)).toBe(300) // not 100 + 300
    expect(await hourTotal(store)).toBe(300)
    expect(await sessionTotal(store)).toBe(300)
    expect((await store.seenSessions()).has('ext-1')).toBe(true)
  })

  it('leaves no partial rows when aborted before the commit phase starts', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    const collector = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const events = [message(1, 1, 100), message(2, 2, 100)]
    const controller = new AbortController()
    const paging = {
      list: async () => [{ id: 'ext-1' }],
      open: async () => ({
        id: 'ext-1',
        header: { id: 'ext-1' },
        access: 'read',
        inheritedEventCount: 0,
        read: async (offset: number) => {
          if (offset === 0) controller.abort()
          return { events: offset === 0 ? events : [] }
        },
        close: async () => {},
      }),
    } as unknown as UsageSessionPersistence
    await collector.backfill(paging, noLive, controller.signal)
    expect(await dayTotal(store)).toBe(0)
    expect(await hourTotal(store)).toBe(0)
    expect(await sessionTotal(store)).toBe(0)
    expect((await store.seenSessions()).has('ext-1')).toBe(false)
    expect(h.tables.journal!.size).toBe(0)
  })

  it('open-time journal recovery rolls back an uncommitted batch, and keeps rows when the cursor committed', async () => {
    const h = memoryDomain()
    const first = new UsageStore(h.storage)
    await first.applySessionSamples('crash-1', [sample(300, { session: 'crash-1' })], 'all')
    expect(await dayTotal(first)).toBe(300)
    expect(h.tables.journal!.size).toBe(1)

    // Crash before markSeenSessions: the next open restores the baseline.
    const reopened = new UsageStore(h.storage)
    await reopened.readyPromise()
    expect(await dayTotal(reopened)).toBe(0)
    expect(await hourTotal(reopened)).toBe(0)
    expect(await sessionTotal(reopened)).toBe(0)
    expect(h.tables.journal!.size).toBe(0)
    expect((await reopened.seenSessions()).size).toBe(0)

    // Commit cursor first, then simulate a crash before the journal cleanup.
    await reopened.applySessionSamples('ok-1', [sample(200, { session: 'ok-1' })], 'all')
    const stale = h.tables.journal!.get('all|ok-1') as Record<string, unknown>
    await reopened.markSeenSessions(['ok-1'], undefined, { hours: true, sessions: true })
    expect(h.tables.journal!.size).toBe(0)
    expect((await reopened.hoursSeenSessions()).has('ok-1')).toBe(true)
    expect((await reopened.sessionsSeenSessions()).has('ok-1')).toBe(true)
    h.tables.journal!.set(String(stale.key), stale)
    const afterCommit = new UsageStore(h.storage)
    await afterCommit.readyPromise()
    expect(await dayTotal(afterCommit)).toBe(200)
    expect(await sessionTotal(afterCommit)).toBe(200)
    expect((await afterCommit.seenSessions()).has('ok-1')).toBe(true)
    expect(h.tables.journal!.size).toBe(0)
  })

  it('tail journal recovery uses the expected frontier as commit marker', async () => {
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    await store.applySessionSamples('s1', [sample(200, { session: 's1' })], 'all')
    await store.markSeenSessions(['s1'], [['s1', { count: 2, lastSeq: 2 }]])

    const expected = { count: 3, lastSeq: 3 }
    await store.applySessionSamples('s1', [sample(100)], 'all', expected)
    expect(await dayTotal(store)).toBe(300)
    const pending = h.tables.journal!.get('all|s1') as Record<string, unknown>
    expect(h.tables.journal!.size).toBe(1)

    // Crash before markFoldedEventFrontiers: restore the 200 baseline.
    const reopened = new UsageStore(h.storage)
    await reopened.readyPromise()
    expect(await dayTotal(reopened)).toBe(200)
    expect(h.tables.journal!.size).toBe(0)

    await reopened.applySessionSamples('s1', [sample(100)], 'all', expected)
    const stale = h.tables.journal!.get('all|s1') as Record<string, unknown>
    await reopened.markFoldedEventFrontiers([['s1', expected]])
    h.tables.journal!.set(String(stale.key), stale)
    const afterCommit = new UsageStore(h.storage)
    await afterCommit.readyPromise()
    expect(await dayTotal(afterCommit)).toBe(300)
    expect((await afterCommit.foldedEventFrontiers()).get('s1')).toEqual(expected)
    expect(h.tables.journal!.size).toBe(0)
    expect(pending.key).toBe('all|s1')
  })

  it('fails closed on a corrupt pending journal instead of overwriting its baseline', async () => {
    const h = memoryDomain({ backfilledSessions: ['x'], liveFirstSeq: {}, hoursBackfilledSessions: [], hoursLiveFirstSeq: {} })
    const store = new UsageStore(h.storage)
    await store.readyPromise()
    h.tables.journal!.set('all|x', { key: 'all|x', session: 'x', target: 'all', snapshot: '{torn' })
    await expect(store.applySessionSamples('x', [sample(50, { session: 'x' })], 'all')).rejects.toThrow(/corrupt pending journal/)
    expect(h.tables.journal!.size).toBe(1)
    expect(h.tables.days!.size).toBe(0)

    const reopened = new UsageStore(h.storage)
    await reopened.readyPromise()
    await expect(reopened.sessionRowsForSession('x')).rejects.toThrow(/degraded/)
    expect(h.tables.journal!.size).toBe(1)
  })

  it('resetSessionsForRebuild clears only sessions-target journals', async () => {
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    await store.readyPromise()
    h.tables.journal!.set('all|x', { key: 'all|x', session: 'x', target: 'all', snapshot: '{}' })
    h.tables.journal!.set('sessions|y', { key: 'sessions|y', session: 'y', target: 'sessions', snapshot: '{}' })
    await store.resetSessionsForRebuild()
    expect(h.tables.journal!.has('all|x')).toBe(true)
    expect(h.tables.journal!.has('sessions|y')).toBe(false)
  })
})

describe('reset vs live record write barrier', () => {
  it('holds live records arriving during a wipe until the reset finishes, so they survive', async () => {
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    await store.record(sample(77, { session: 'old', at: 1 }))
    await store.markLiveSequences([['old-live', 5]])

    let releaseWipe!: () => void
    const wipeGate = new Promise<void>((resolve) => { releaseWipe = resolve })
    let wipeStarted!: () => void
    const started = new Promise<void>((resolve) => { wipeStarted = resolve })
    h.setHook(async (table, op) => {
      if (table === 'days' && op === 'delete') {
        wipeStarted()
        await wipeGate
      }
    })

    let capturedPrevious: number | undefined
    const resetting = store.resetWithBoundaries((previous) => {
      capturedPrevious = previous.get('old-live')
      return new Map([['live-1', 2]])
    })
    await started
    expect(capturedPrevious).toBe(5)
    expect((await store.liveSequences()).get('live-1')).toBe(2)
    let liveDone = false
    const live = store.record(sample(250, { session: 'live-1', at: 2 })).then(() => { liveDone = true })
    await Promise.resolve()
    await Promise.resolve()
    expect(liveDone).toBe(false)

    releaseWipe()
    await resetting
    h.setHook(undefined)
    await live
    expect(liveDone).toBe(true)
    expect(await dayTotal(store)).toBe(250)
    expect(await hourTotal(store)).toBe(250)
    expect(await sessionTotal(store)).toBe(250)
    const rows = await store.rangeRows(DAY, DAY)
    expect(rows).toHaveLength(1)
    expect((await store.liveSequences()).get('live-1')).toBe(2)
  })

  it('finishes records already in flight before capturing reset watermarks and wiping them', async () => {
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve })
    let firstStarted!: () => void
    const started = new Promise<void>((resolve) => { firstStarted = resolve })
    let holding = true
    h.setHook(async (table, op) => {
      if (holding && table === 'days' && (op === 'put' || op === 'update')) {
        firstStarted()
        await firstGate
      }
    })
    const first = store.record(sample(77, { session: 'pre', at: 1 }))
    await started
    holding = false
    let builderRan = false
    const resetting = store.resetWithBoundaries(() => {
      builderRan = true
      return new Map([['live-1', 2]])
    })
    // Boundary capture is synchronous at call time; the wipe still waits for
    // the in-flight record already ahead of it in the FIFO write barrier.
    expect(builderRan).toBe(true)
    releaseFirst()
    await first
    await resetting
    expect(await dayTotal(store)).toBe(0)
    expect(await sessionTotal(store)).toBe(0)
    expect((await store.seenSessions()).size).toBe(0)
    expect((await store.liveSequences()).get('live-1')).toBe(2)
  })
})

describe('process-wide scan serialization', () => {
  it('queues a hot-reloaded collector behind an older fiber scanning the same store', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    const events = [message(1, 1, 100), message(2, 2, 200)]
    let reads = 0
    let releaseRead!: () => void
    const readGate = new Promise<void>((resolve) => { releaseRead = resolve })
    let readStarted!: () => void
    const started = new Promise<void>((resolve) => { readStarted = resolve })
    const p = {
      list: async () => [{ id: 'ext-1' }],
      open: async () => ({
        id: 'ext-1',
        header: { id: 'ext-1' },
        access: 'read',
        inheritedEventCount: 0,
        read: async (offset: number) => {
          if (offset === 0) {
            reads++
            readStarted()
            await readGate
          }
          return { events: offset === 0 ? events : [] }
        },
        close: async () => {},
      }),
    } as unknown as UsageSessionPersistence

    const oldFiber = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const newCollector = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    const first = oldFiber.backfill(p, noLive)
    await started
    const second = newCollector.backfill(p, noLive)
    await new Promise((resolve) => setTimeout(resolve, 10))
    // The second collector must not read the same log while the first holds
    // the per-store scan lock.
    expect(reads).toBe(1)
    expect(newCollector.status.running).toBe(true)
    releaseRead()
    await Promise.all([first, second])
    expect(reads).toBe(1)
    expect(await dayTotal(store)).toBe(300)
    expect(await hourTotal(store)).toBe(300)
    expect(await sessionTotal(store)).toBe(300)
  })
})

describe('multi-process catch-up of appended tails', () => {
  it('folds only newly appended events for an already-seen quiet external session across collectors', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    let events: UsageSessionEvent[] = [message(1, 1, 100), message(2, 2, 200)]

    const collector1 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector1.backfill(persistence(() => events), noLive)
    expect((await store.seenSessions()).has('ext-1')).toBe(true)
    expect(await dayTotal(store)).toBe(300)
    expect(await hourTotal(store)).toBe(300)
    expect((await store.foldedEventFrontiers()).get('ext-1')?.count).toBe(2)

    // Unchanged quiet log: no new rows.
    await collector1.backfill(persistence(() => events, { eventCounts: true }), noLive)
    expect(await dayTotal(store)).toBe(300)

    // Another process appends a streaming chunk and the log goes quiet again.
    events = [...events, chunk(3, 3, 50)]
    makeLog(root, 'ext-1', 9 * 60_000, 'x'.repeat(64))
    const collector2 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector2.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(350)
    expect(await hourTotal(store)).toBe(350)
    expect(await sessionTotal(store)).toBe(350)
    expect((await store.foldedEventFrontiers()).get('ext-1')).toMatchObject({ count: 3, lastSeq: 3 })

    // A later final message for the same (turn, step) is a duplicate of the
    // prefix chunk and must be swallowed by the refold, not counted again.
    events = [...events, message(4, 3, 50)]
    makeLog(root, 'ext-1', 8 * 60_000, 'x'.repeat(96))
    await collector2.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(350)
    expect(await sessionTotal(store)).toBe(350)
    expect((await store.foldedEventFrontiers()).get('ext-1')).toMatchObject({ count: 4, lastSeq: 4 })

    // A genuinely new turn still lands exactly once.
    events = [...events, message(5, 4, 25)]
    makeLog(root, 'ext-1', 8 * 60_000, 'x'.repeat(128))
    await collector2.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(375)
    expect(await hourTotal(store)).toBe(375)
    expect(await sessionTotal(store)).toBe(375)
    expect(h.tables.journal!.size).toBe(0)
  })

  it('rolls back a failed tail commit and retries only the new suffix once', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    let events: UsageSessionEvent[] = [message(1, 1, 100), message(2, 2, 200)]
    const collector1 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector1.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(300)

    events = [...events, chunk(3, 3, 50)]
    makeLog(root, 'ext-1', 9 * 60_000, 'y'.repeat(80))
    let armed = true
    h.setHook((table, op) => {
      if (armed && table === 'days' && (op === 'update' || op === 'put')) {
        armed = false
        throw new Error('tail write failed')
      }
    })
    const collector2 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector2.backfill(persistence(() => events), noLive)
    expect(collector2.status.error).toContain('tail write failed')
    expect(await dayTotal(store)).toBe(300)
    expect(await sessionTotal(store)).toBe(300)
    expect(h.tables.journal!.size).toBe(0)
    expect((await store.foldedEventFrontiers()).get('ext-1')).toMatchObject({ count: 2, lastSeq: 2 })

    h.setHook(undefined)
    const collector3 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector3.backfill(persistence(() => events), noLive)
    expect(collector3.status.error).toBeUndefined()
    expect(await dayTotal(store)).toBe(350)
    expect(await hourTotal(store)).toBe(350)
    expect(await sessionTotal(store)).toBe(350)
    expect(h.tables.journal!.size).toBe(0)
  })

  it('recovers a legacy seen-without-frontier session tail by matching session-table prefix totals', async () => {
    const root = scratchRoot()
    makeLog(root, 'ext-1')
    const h = memoryDomain()
    const store = new UsageStore(h.storage)
    let events: UsageSessionEvent[] = [message(1, 1, 100), message(2, 2, 200)]
    const collector1 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector1.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(300)
    expect(await sessionTotal(store)).toBe(300)

    // Simulate the old cursor shape: seen, but no per-session frontier.
    delete (h.global() as { foldedEventFrontiers?: unknown }).foldedEventFrontiers
    expect((await store.foldedEventFrontiers()).size).toBe(0)

    // Another process had already appended a chunk before this upgrade.
    events = [...events, chunk(3, 3, 50)]
    makeLog(root, 'ext-1', 9 * 60_000, 'z'.repeat(80))
    const collector2 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector2.backfill(persistence(() => events), noLive)
    expect(collector2.status.error).toBeUndefined()
    expect(await dayTotal(store)).toBe(350)
    expect(await hourTotal(store)).toBe(350)
    expect(await sessionTotal(store)).toBe(350)
    expect((await store.foldedEventFrontiers()).get('ext-1')).toMatchObject({ count: 3, lastSeq: 3 })

    // An appended event with a missing seq is still folded as an index suffix.
    const noSeq = { ...message(9, 4, 25), seq: undefined } as unknown as UsageSessionEvent
    events = [...events, noSeq]
    makeLog(root, 'ext-1', 8 * 60_000, 'z'.repeat(112))
    const collector3 = new UsageCollector(ctx, store, { sessionsRoot: root, quietMs: 60_000, backfillConcurrency: 1 })
    await collector3.backfill(persistence(() => events), noLive)
    expect(await dayTotal(store)).toBe(375)
    expect((await store.foldedEventFrontiers()).get('ext-1')).toMatchObject({ count: 4 })
  })
})
