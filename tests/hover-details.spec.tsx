/**
 * The rewritten hover-detail labels across the panel: all four chart tooltips
 * share one structured title / metric / breakdown anatomy, and the native
 * hover titles on cards and inline rates carry specific, readable copy.
 */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { clearRangeCache } from '../src/client/api.ts'
import { cacheRateText, formatPercent, formatTokens, localDay } from '../src/client/format.ts'
import { UsageStatsSection, type UsageStatsSectionProps } from '../src/client/index.tsx'
import { en } from '../src/client/locales.ts'
import type { DailyTokenUsage, UsageStatsRange } from '../src/wire.ts'

const t = ((key: string, params?: Record<string, unknown>) => {
  let text = (en as Record<string, string>)[key] ?? key
  for (const [name, value] of Object.entries(params ?? {})) text = text.split(`{${name}}`).join(String(value))
  return text
}) as unknown as UsageStatsSectionProps['t']

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const today = localDay(0)
const yesterday = localDay(-1)

const daily: DailyTokenUsage[] = [
  {
    day: yesterday, total: 1000, byModel: { 'p1/m1': 500, 'p1/m2': 300, 'p2/m3': 200 },
    byProvider: { p1: 800, p2: 200 }, requests: 2, turns: 1, cacheHit: 600, cacheMiss: 400,
  },
  {
    day: today, total: 2000, byModel: { 'p1/m1': 700, 'p1/m2': 500, 'p2/m3': 800 },
    byProvider: { p1: 1200, p2: 800 }, requests: 4, turns: 2, cacheHit: 1500, cacheMiss: 500,
  },
]

const range: UsageStatsRange = {
  from: localDay(-29), to: today, tokens: 3000, requests: 6, turns: 3,
  cacheHit: 2100, cacheMiss: 900, activeDays: 2, topModel: 'p1/m1', topProvider: 'p1',
  granularity: 'day', sessionCount: 1,
  sessions: [{
    session: 'session-demo', title: 'Demo conversation', tokens: 3000, requests: 6, turns: 3,
    cacheHit: 2100, cacheMiss: 900, firstSeen: 0, lastSeen: 0,
    models: [{ model: 'p1/m1', provider: 'p1', tokens: 3000, percent: 100 }],
  }],
  unknownRequests: 0,
  previous: { tokens: 2400, requests: 4, turns: 2, sessions: 1, activeDays: 1, cacheHit: 1500, cacheMiss: 500 },
  daily,
  models: [
    { model: 'p1/m1', provider: 'p1', tokens: 1200, percent: 40, cacheHit: 900, cacheMiss: 300 },
    { model: 'p2/m3', provider: 'p2', tokens: 1000, percent: 100 / 3, cacheHit: 700, cacheMiss: 300 },
    { model: 'p1/m2', provider: 'p1', tokens: 800, percent: 80 / 3, cacheHit: 500, cacheMiss: 300 },
  ],
  providers: [
    { provider: 'p1', tokens: 2000, percent: 200 / 3 },
    { provider: 'p2', tokens: 1000, percent: 100 / 3 },
  ],
}

async function renderPanel(): Promise<HTMLElement> {
  const { container } = render(<UsageStatsSection {...({ t } as UsageStatsSectionProps)} />)
  await waitFor(() => {
    expect(container.querySelector('svg[aria-label="Model usage"] [role="img"]')).not.toBeNull()
  })
  return container
}

async function tooltipAfter(element: Element): Promise<HTMLElement> {
  fireEvent.mouseEnter(element)
  return waitFor(() => {
    const tip = document.querySelector('[role="tooltip"]') as HTMLElement | null
    expect(tip).not.toBeNull()
    return tip as HTMLElement
  })
}

function metricsOf(tip: HTMLElement): Array<[string, string]> {
  return [...tip.querySelectorAll('[class*="tipMetrics"] > div')].map((row) => {
    const cells = row.querySelectorAll('span')
    return [cells[0]?.textContent ?? '', cells[1]?.textContent ?? '']
  })
}

function rowsOf(tip: HTMLElement): Array<[string, string]> {
  return [...tip.querySelectorAll('[class*="tipBreakdown"] > div')]
    .filter((row) => row.querySelector('[class*="tipRowName"]') !== null)
    .map((row) => [
      row.querySelector('[class*="tipRowName"]')?.textContent ?? '',
      row.querySelector('[class*="tipRowValue"]')?.textContent ?? '',
    ])
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  clearRangeCache()
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, json: async () => ({ ok: true, value: range }),
  } as unknown as Response)))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('rewritten chart hover details', () => {
  it('heatmap cell: date title and aligned Token / request / cache metrics', async () => {
    const container = await renderPanel()
    const cells = container.querySelectorAll('svg[aria-label="Activity heatmap"] > rect')
    const tip = await tooltipAfter(cells[cells.length - 1]!)
    expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe(today)
    expect(metricsOf(tip)).toEqual([
      ['Token usage', formatTokens(2000)],
      ['Requests', '4'],
      ['Cache hit rate', cacheRateText(1500, 500)],
    ])
    expect(tip.textContent).not.toContain(':')
    expect(tip.textContent).not.toContain('Tokens 用量')
  })

  it('trend bar: total and cache above a labelled model breakdown', async () => {
    const container = await renderPanel()
    const bars = container.querySelectorAll('svg[class*="_chart"] rect[class*="_barHit"]')
    const tip = await tooltipAfter(bars[bars.length - 1]!)
    expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe(today)
    expect(tip.querySelector('[class*="tipSub"]')).toBeNull()
    expect(metricsOf(tip)).toEqual([
      ['Total tokens', formatTokens(2000)],
      ['Cache hit rate', cacheRateText(1500, 500)],
    ])
    expect(tip.querySelector('[class*="tipSectionLabel"]')?.textContent).toBe('Model breakdown')
    expect(rowsOf(tip).sort()).toEqual([
      ['p1/m1', formatTokens(700)],
      ['p1/m2', formatTokens(500)],
      ['p2/m3', formatTokens(800)],
    ].sort())
    expect(tip.textContent).not.toContain('m1:')
  })

  it('model ring: friendly model name, provider context and three labelled metrics', async () => {
    const container = await renderPanel()
    const segments = [...container.querySelectorAll('svg[aria-label="Model usage"] [role="img"]')]
    const first = segments.find((el) => (el.getAttribute('aria-label') ?? '').startsWith('p1/m1:'))!
    const tip = await tooltipAfter(first)
    expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe('m1')
    expect(tip.querySelector('[class*="tipSub"]')?.textContent).toBe('p1 · Model usage')
    expect(metricsOf(tip)).toEqual([
      ['Token usage', formatTokens(1200)],
      ['Share of all tokens', formatPercent(40)],
      ['Cache hit rate', cacheRateText(900, 300)],
    ])
    expect(tip.textContent).not.toContain('total:')
    expect(tip.textContent).not.toContain('percent:')
  })

  it('provider ring: supplier context, metrics and a labelled model breakdown', async () => {
    const container = await renderPanel()
    const segments = [...container.querySelectorAll('svg[aria-label="Provider usage"] [role="img"]')]
    const first = segments.find((el) => (el.getAttribute('aria-label') ?? '').startsWith('p1:'))!
    const tip = await tooltipAfter(first)
    expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe('p1')
    expect(tip.querySelector('[class*="tipSub"]')?.textContent).toBe('Provider usage')
    expect(metricsOf(tip)).toEqual([
      ['Token usage', formatTokens(2000)],
      ['Share of all tokens', formatPercent(200 / 3)],
    ])
    expect(tip.querySelector('[class*="tipSectionLabel"]')?.textContent).toBe('2 models')
    expect(rowsOf(tip).sort()).toEqual([
      ['m1', formatTokens(1200)],
      ['m2', formatTokens(800)],
    ].sort())
    expect(tip.textContent).not.toContain('m3')
    expect(tip.textContent).not.toContain('total:')
  })
})

describe('unified top-bar info tooltips', () => {
  it('all six metric labels open the same structured InfoTip with rewritten explanations', async () => {
    const container = await renderPanel()
    const heads = [...container.querySelectorAll('[class*="cardHead"]')]
    expect(heads).toHaveLength(6)
    const expected = new Map<string, string>([
      [en.tokens, en.tokensHint],
      [en.sessions, en.sessionsHint],
      [en.requests, en.requestsHint],
      [en.cacheRate, en.cacheRateHint],
      [en.activeDays, en.activeDaysHint],
      [en.topModel, en.topModelHint],
    ])
    const seen = new Map<string, { subtitle: string; content: string }>()
    for (const head of heads) {
      expect(head.closest('[class*="card"]')?.getAttribute('title')).toBeNull()
      expect(head.getAttribute('tabindex')).toBe('0')
      fireEvent.mouseEnter(head)
      const tip = await waitFor(() => {
        const el = document.querySelector('[role="tooltip"]') as HTMLElement | null
        expect(el).not.toBeNull()
        return el as HTMLElement
      })
      const title = tip.querySelector('[class*="tipTitle"]')?.textContent ?? ''
      seen.set(title, {
        subtitle: tip.querySelector('[class*="tipSub"]')?.textContent ?? '',
        content: tip.querySelector('[class*="tipText"]')?.textContent ?? '',
      })
      fireEvent.mouseLeave(head)
      await waitFor(() => { expect(document.querySelector('[role="tooltip"]')).toBeNull() })
    }
    expect([...seen.keys()]).toEqual([...expected.keys()])
    for (const [title, content] of expected) {
      expect(seen.get(title)?.subtitle).toBe(en.tipMetricContext)
      expect(seen.get(title)?.content).toBe(content)
    }
    // The two previously missing explanations exist and read as rewritten copy.
    expect(en.requestsHint).toContain('each API call counts once')
    expect(en.activeDaysHint).toContain('token usage')
    expect(en.activeDaysHint).toContain('Request- or turn-only days are not included')
    // Keyboard users can focus a card heading and get the same described tip.
    const first = heads[0] as HTMLElement
    fireEvent.focus(first)
    const focusedTip = await waitFor(() => {
      const el = document.querySelector('[role="tooltip"]') as HTMLElement | null
      expect(el).not.toBeNull()
      return el as HTMLElement
    })
    expect(focusedTip.id).not.toBe('')
    expect(first.getAttribute('aria-describedby')).toBe(focusedTip.id)
    expect(focusedTip.textContent).toContain(en.tokensHint)
    fireEvent.blur(first)
    await waitFor(() => { expect(document.querySelector('[role="tooltip"]')).toBeNull() })
  })

  it('period-over-period badges explain the comparison through the same InfoTip', async () => {
    const container = await renderPanel()
    const delta = container.querySelector('[class*="cardDelta"]')
    expect(delta).not.toBeNull()
    expect(delta?.getAttribute('title')).toBeNull()
    expect(delta?.getAttribute('tabindex')).toBe('0')
    fireEvent.focus(delta!)
    const tip = await waitFor(() => {
      const el = document.querySelector('[role="tooltip"]') as HTMLElement | null
      expect(el).not.toBeNull()
      return el as HTMLElement
    })
    expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe(en.compareTipTitle)
    expect(tip.querySelector('[class*="tipSub"]')).toBeNull()
    expect(tip.querySelector('[class*="tipText"]')?.textContent).toBe(en.comparePrev)
    expect(tip.textContent).toContain('no percentage is shown when the previous value is zero')
    expect(delta?.getAttribute('aria-describedby')).toBe(tip.id)
    fireEvent.blur(delta!)
    await waitFor(() => { expect(document.querySelector('[role="tooltip"]')).toBeNull() })
  })

  it('all four toolbar actions share InfoTip on hover and focus while preserving their handlers', async () => {
    const container = await renderPanel()
    const actions: Array<[string, string]> = [
      [en.refresh, en.refreshHint],
      [en.export, en.exportHint],
      [en.autoRefresh, en.autoRefreshHint],
      [en.rebuild, en.rebuildHint],
    ]
    for (const [label, content] of actions) {
      const button = screen.getByRole('button', { name: label })
      expect(button.getAttribute('title')).toBeNull()
      fireEvent.mouseEnter(button)
      const tip = await waitFor(() => {
        const el = document.querySelector('[role="tooltip"]') as HTMLElement | null
        expect(el).not.toBeNull()
        return el as HTMLElement
      })
      expect(tip.querySelector('[class*="tipTitle"]')?.textContent).toBe(label)
      expect(tip.querySelector('[class*="tipSub"]')?.textContent).toBe(en.tipActionContext)
      expect(tip.querySelector('[class*="tipText"]')?.textContent).toBe(content)
      fireEvent.mouseLeave(button)
      await waitFor(() => { expect(document.querySelector('[role="tooltip"]')).toBeNull() })
    }
    // Keyboard focus shows the same tooltip; blur hides it and still reaches
    // the child's own handler (auto refresh toggles via click in other tests).
    const exportButton = screen.getByRole('button', { name: en.export })
    fireEvent.focus(exportButton)
    await waitFor(() => {
      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(en.exportHint)
    })
    expect(exportButton.getAttribute('aria-describedby')).toBe(document.querySelector('[role="tooltip"]')?.id)
    fireEvent.blur(exportButton)
    await waitFor(() => { expect(document.querySelector('[role="tooltip"]')).toBeNull() })
    // Rebuild's child onBlur disarm hook is preserved: arming by click and
    // blurring restores the idle label without firing a rebuild request.
    const rebuild = screen.getByRole('button', { name: en.rebuild })
    fireEvent.click(rebuild)
    expect(screen.getByRole('button', { name: en.rebuildConfirm })).toBeTruthy()
    fireEvent.blur(screen.getByRole('button', { name: en.rebuildConfirm }))
    expect(screen.getByRole('button', { name: en.rebuild })).toBeTruthy()
    // No top-bar native title survives to compete with the portal tooltip.
    expect(container.querySelectorAll('[class*="actions"] [title], [class*="card"][title], [class*="cardHead"][title], [class*="cardDelta"][title]')).toHaveLength(0)
  })

  it('keeps only one tooltip visible when a focused action is followed by another hover target', async () => {
    const container = await renderPanel()
    const exportButton = screen.getByRole('button', { name: en.export })
    fireEvent.focus(exportButton)
    await waitFor(() => {
      expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(en.exportHint)
    })
    // Focus stays on the button while the pointer enters a card heading; the
    // card's tooltip must replace the focused action's, not stack over it.
    const cardHead = container.querySelector('[class*="cardHead"]')!
    fireEvent.mouseEnter(cardHead)
    await waitFor(() => {
      expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(en.tokensHint)
    })
    fireEvent.mouseLeave(cardHead)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0) })

    // Same guarantee across layers: a focused action followed by a chart hover.
    fireEvent.blur(exportButton)
    fireEvent.focus(exportButton)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1) })
    const bars = container.querySelectorAll('svg[class*="_chart"] rect[class*="_barHit"]')
    fireEvent.mouseEnter(bars[bars.length - 1]!)
    await waitFor(() => {
      expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
      expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(en.tipTotalTokens)
    })
  })

  it('keeps an InfoTip open while either hover or focus still holds it', async () => {
    const container = await renderPanel()
    const exportButton = screen.getByRole('button', { name: en.export })
    // Focus first, then pass the pointer over and away: still focused → stays open.
    fireEvent.focus(exportButton)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1) })
    fireEvent.mouseEnter(exportButton)
    fireEvent.mouseLeave(exportButton)
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
    // Hover first, focus then blur while the pointer is still on it → stays open.
    fireEvent.blur(exportButton)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0) })
    fireEvent.mouseEnter(exportButton)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1) })
    fireEvent.focus(exportButton)
    fireEvent.blur(exportButton)
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
    fireEvent.mouseLeave(exportButton)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0) })
    // A card heading works the same way on keyboard focus.
    const cardHead = container.querySelector('[class*="cardHead"]') as HTMLElement
    fireEvent.focus(cardHead)
    await waitFor(() => { expect(document.querySelector('[role="tooltip"]')?.textContent).toContain(en.tokensHint) })
    fireEvent.mouseEnter(cardHead)
    fireEvent.mouseLeave(cardHead)
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1)
    fireEvent.blur(cardHead)
    await waitFor(() => { expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0) })
  })

  it('keeps specific native titles only for the remaining inline rate and session details', async () => {
    const container = await renderPanel()
    // Model row: actual hit/miss token counts, not the generic formula.
    const modelRate = container.querySelector('span[class*="modelHitRate"]')
    expect(modelRate?.getAttribute('title')).toBe('Cache hit rate for this model: 75.0% (900 cached tokens, 300 uncached tokens).')
    // Session row: full labelled conversation id and its own hit/miss counts.
    const sessionRate = container.querySelector('span[class*="sessionHitRate"]')
    expect(sessionRate?.getAttribute('title')).toBe('Cache hit rate for this conversation: 70.0% (2,100 cached tokens, 900 uncached tokens).')
    expect(container.querySelector('button[class*="sessionRow"]')?.getAttribute('title')).toBe('Conversation ID: session-demo')
  })
})
