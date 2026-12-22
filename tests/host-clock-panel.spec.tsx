/**
 * Browser timezone differs from the host: the panel's calendar limit and
 * heatmap window must follow /meta's host-local today, not the browser clock.
 */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { clearRangeCache } from '../src/client/api.ts'
import { UsageStatsSection, type UsageStatsSectionProps } from '../src/client/index.tsx'

const t = ((key: string) => (key === 'tokensUnit' ? 'tokens' : key)) as unknown as UsageStatsSectionProps['t']

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const HOST_TODAY = '2026-08-20'
const CLOCK = { today: HOST_TODAY, timeZone: 'Asia/Shanghai', utcOffsetMinutes: 480, now: Date.UTC(2026, 7, 20, 4) }
const RANGE = {
  from: '2026-08-01', to: HOST_TODAY, granularity: 'day', tokens: 100, requests: 1, turns: 0,
  cacheHit: 50, cacheMiss: 50, activeDays: 1, topModel: 'p/m', topProvider: 'p',
  daily: [], models: [], providers: [], sessions: [], sessionCount: 0, unknownRequests: 0, previous: null,
}
const ok = (value: unknown): Response => ({ ok: true, json: async () => ({ ok: true, value }) } as unknown as Response)

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  clearRangeCache()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('panel follows the host clock', () => {
  it('opens the calendar on host today and requests the heat window ending at host today', async () => {
    const rangeBodies: Array<{ range?: string; from?: string; to?: string }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url === 'usage-panel-plus/api/meta') return ok(CLOCK)
      const body = init?.body ? JSON.parse(init.body as string) : {}
      rangeBodies.push(body)
      return ok(RANGE)
    }))
    render(<UsageStatsSection {...({ t } as UsageStatsSectionProps)} />)
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })

    const heat = rangeBodies.filter((body) => body.range === 'custom')
    expect(heat.some((body) => body.to === HOST_TODAY)).toBe(true)
    expect(heat[heat.length - 1]?.to).toBe(HOST_TODAY)

    fireEvent.click(screen.getByRole('button', { name: 'rangeCustom' }))
    const dialog = screen.getByRole('dialog', { name: 'rangeCustom' })
    const hostToday = dialog.querySelector('button[data-day-key="2026-08-20"]')!
    expect(hostToday.getAttribute('aria-current')).toBe('date')
    expect(hostToday.hasAttribute('disabled')).toBe(false)
    expect(dialog.querySelector('button[data-day-key="2026-08-21"]')!.hasAttribute('disabled')).toBe(true)
  })
})
