/**
 * The usage API client must address its route DOCUMENT-RELATIVE, never
 * root-absolute. dsh serves the shell index with `<base href="./">`
 * (packages/host/frontend-static, from 0.1.7 on; it was `<base href="/">`
 * through 0.1.6), so `usage-panel-plus/api/...` resolves under whatever mount served the
 * page while `/usage-panel-plus/api/...` only works at the origin root and 404s behind a
 * prefix-stripping proxy. The host's own route key stays absolute
 * (`src/routes.ts`), because only the browser half is relative.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RANGE_CACHE_TTL_MS, clearRangeCache, fetchMeta, fetchRange, fetchRangeCached, rebuildStats, UsageApiError } from '../src/client/api.ts'

/** A Response stand-in: the client only ever reads `.json()`. */
function jsonResponse(body: unknown): Response {
  return { json: async () => body } as unknown as Response
}

afterEach(() => {
  clearRangeCache()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('usage api request path', () => {
  it('addresses the route document-relative, never root-absolute', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', (url: string) => {
      urls.push(url)
      return Promise.resolve(jsonResponse({ ok: true, value: {} }))
    })
    await fetchRange({ range: '30' })
    expect(urls).toEqual(['usage-panel-plus/api/range'])
    // A leading slash would escape the document base and the mount.
    expect(urls[0]!.startsWith('/')).toBe(false)
  })

  it('surfaces the wire error code instead of a bare network failure', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(
      jsonResponse({ ok: false, error: { code: 'bad_range', message: 'unsupported range' } }),
    ))
    await expect(fetchRange({ range: '30' })).rejects.toMatchObject({
      code: 'bad_range',
      message: 'unsupported range',
    })
  })

  it('wraps a transport failure as a network error', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('boom')))
    const err = await fetchRange({ range: '30' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(UsageApiError)
    expect((err as UsageApiError).code).toBe('network')
  })

  it('rebuilds through the reset endpoint and returns the scan status', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', (url: string) => {
      urls.push(url)
      return Promise.resolve(jsonResponse({ ok: true, value: { running: false, total: 0, done: 0, scannedSessions: 7 } }))
    })
    await expect(rebuildStats()).resolves.toMatchObject({ scannedSessions: 7 })
    expect(urls).toEqual(['usage-panel-plus/api/reset'])
  })

  it('reads host clock metadata and rejects malformed clock payloads', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', (url: string) => {
      urls.push(url)
      return Promise.resolve(jsonResponse({ ok: true, value: { today: '2026-08-20', timeZone: 'Asia/Shanghai', utcOffsetMinutes: 480, now: 42 } }))
    })
    await expect(fetchMeta()).resolves.toEqual({ today: '2026-08-20', timeZone: 'Asia/Shanghai', utcOffsetMinutes: 480, now: 42 })
    expect(urls).toEqual(['usage-panel-plus/api/meta'])

    vi.stubGlobal('fetch', () => Promise.resolve(jsonResponse({ ok: true, value: { today: 'not-a-day' } })))
    await expect(fetchMeta()).rejects.toMatchObject({ code: 'bad-response' })
  })
})

describe('range response cache', () => {
  type Deferred = { resolve: (body: unknown) => void }
  function deferredFetch(): { calls: Deferred[]; fetchMock: ReturnType<typeof vi.fn> } {
    const calls: Deferred[] = []
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
      calls.push({ resolve: (body) => resolve(jsonResponse(body)) })
    }))
    vi.stubGlobal('fetch', fetchMock)
    return { calls, fetchMock }
  }

  it('does not let an older slow read overwrite a newer uncached refresh', async () => {
    clearRangeCache()
    const { calls, fetchMock } = deferredFetch()
    const older = fetchRangeCached({ range: '7' })
    const refresh = fetchRangeCached({ range: '7' }, { noCache: true })
    expect(calls).toHaveLength(2)
    calls[1]!.resolve({ ok: true, value: { tag: 'fresh-after-refresh' } })
    await expect(refresh).resolves.toEqual({ tag: 'fresh-after-refresh' })
    calls[0]!.resolve({ ok: true, value: { tag: 'stale-before-refresh' } })
    await expect(older).resolves.toEqual({ tag: 'stale-before-refresh' })
    // The cache must hold the newer explicit read, not the late older one.
    await expect(fetchRangeCached({ range: '7' })).resolves.toEqual({ tag: 'fresh-after-refresh' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not let a pre-rebuild in-flight read repopulate the cleared cache', async () => {
    clearRangeCache()
    const { calls, fetchMock } = deferredFetch()
    const beforeRebuild = fetchRangeCached({ range: '30' }, { noCache: true })
    expect(calls).toHaveLength(1)
    clearRangeCache()
    calls[0]!.resolve({ ok: true, value: { tag: 'before-rebuild' } })
    await expect(beforeRebuild).resolves.toEqual({ tag: 'before-rebuild' })
    const afterRebuild = fetchRangeCached({ range: '30' })
    expect(calls).toHaveLength(2)
    calls[1]!.resolve({ ok: true, value: { tag: 'after-rebuild' } })
    await expect(afterRebuild).resolves.toEqual({ tag: 'after-rebuild' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('reuses a fresh entry within the TTL and refetches after it expires', async () => {
    clearRangeCache()
    let clock = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    let round = 0
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true, value: { round: ++round } }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchRangeCached({ range: '14' })).resolves.toEqual({ round: 1 })
    await expect(fetchRangeCached({ range: '14' })).resolves.toEqual({ round: 1 })
    clock += RANGE_CACHE_TTL_MS
    await expect(fetchRangeCached({ range: '14' })).resolves.toEqual({ round: 2 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
