/**
 * CSV export contract: one table with stable English columns, CRLF rows,
 * RFC-4180 quoting for user text, and spreadsheet-formula protection.
 */
import { describe, expect, it } from 'vitest'
import type { UsageStatsRange } from '../src/wire.ts'
import { CSV_BOM, CSV_COLUMNS, CSV_MIME, buildCsv, csvFileName } from '../src/client/csv.ts'

function fixture(overrides: Partial<UsageStatsRange> = {}): UsageStatsRange {
  return {
    from: '2026-12-01', to: '2026-12-02', granularity: 'day',
    tokens: 1234, requests: 3, turns: 2, cacheHit: 800, cacheMiss: 434,
    activeDays: 2, topModel: 'p/m1', topProvider: 'p',
    daily: [{ day: '2026-12-01', total: 1234, byModel: { 'p/m1': 1234 }, byProvider: { p: 1234 }, requests: 3, turns: 2, cacheHit: 800, cacheMiss: 434 }],
    models: [{ model: 'p/m1', provider: 'p', tokens: 1234, percent: 100, cacheHit: 800, cacheMiss: 434 }],
    providers: [{ provider: 'p', tokens: 1234, percent: 100 }],
    sessionCount: 1,
    sessions: [{
      session: 'session-demo', title: 'Fix the parser, "quoted"', tokens: 1234, requests: 3, turns: 2,
      cacheHit: 800, cacheMiss: 434, firstSeen: 1, lastSeen: 1_766_000_000_000,
      models: [{ model: 'p/m1', provider: 'p', tokens: 1234, percent: 100 }],
    }],
    unknownRequests: 0, previous: null,
    ...overrides,
  }
}

/** Small RFC-4180 reader for asserting the exported cells (not production code). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]]
  let row = rows[0]!
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length;) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue }
        quoted = false; i += 1; continue
      }
      field += ch; i += 1; continue
    }
    if (ch === '"' && field === '') { quoted = true; i += 1; continue }
    if (ch === ',') { row.push(field); field = ''; i += 1; continue }
    if (ch === '\r' && text[i + 1] === '\n') {
      row.push(field); field = ''; rows.push([]); row = rows[rows.length - 1]!; i += 2; continue
    }
    field += ch; i += 1
  }
  row.push(field)
  return rows
}

describe('CSV export', () => {
  it('keeps the stable header, file metadata and CRLF row order across scopes', () => {
    expect(CSV_MIME).toBe('text/csv;charset=utf-8')
    expect(CSV_BOM).toBe('\ufeff')
    expect(csvFileName(fixture())).toBe('dsh-usage-2026-12-01_2026-12-02.csv')
    const text = buildCsv(fixture())
    expect(text.startsWith(CSV_COLUMNS.join(','))).toBe(true)
    expect(text.includes('\ufeff')).toBe(false)
    expect(text.split('\r\n').length).toBe(2 + 1 + 1 + 1 + 1)
    const scopes = text.split('\r\n').slice(1).map((line) => line.split(',')[0])
    expect(scopes).toEqual(['summary', 'day', 'model', 'provider', 'session'])
    const header = CSV_COLUMNS
    const summary = text.split('\r\n')[1]!.split(',')
    expect(summary[header.indexOf('tokens')]).toBe('1234')
    expect(summary[header.indexOf('sessionCount')]).toBe('1')
    // A column outside the scope stays empty instead of leaking from another shape.
    expect(summary[header.indexOf('title')]).toBe('')
    const rows = parseCsv(text)
    const model = rows.find((r) => r[0] === 'model')!
    expect(model[header.indexOf('cacheHit')]).toBe('800')
    expect(model[header.indexOf('cacheMiss')]).toBe('434')
  })

  it('quotes commas, quotes and newlines in user-supplied titles and model names', () => {
    const text = buildCsv(fixture({
      models: [{ model: 'p/a,"b"', provider: 'p', tokens: 1234, percent: 100 }],
      sessions: [{
        session: 'session-x', title: 'line one\nline two, "quoted"', tokens: 1, requests: 1, turns: 0,
        cacheHit: 0, cacheMiss: 1, firstSeen: 0, lastSeen: 0, models: [],
      }],
    }))
    expect(text).toContain('"line one\nline two, ""quoted"""')
    expect(text).toContain('"p/a,""b"""')
    const rows = parseCsv(text)
    const header = rows[0]!
    const sessionRow = rows.find((r) => r[0] === 'session')!
    expect(sessionRow[header.indexOf('title')]).toBe('line one\nline two, "quoted"')
    const modelRow = rows.find((r) => r[0] === 'model')!
    expect(modelRow[header.indexOf('model')]).toBe('p/a,"b"')
  })

  it('neutralizes spreadsheet formula prefixes without touching numeric cells', () => {
    const titles = ['=SUM(1,1)', '+cmd|\' /C calc\'!A0', '-2+3', '@SUM(1,1)', '  =1+1', '\t=1+1', '\r=1+1']
    const sessions = titles.map((title, i) => ({
      session: `session-${i}`, title, tokens: 10, requests: 1, turns: 0,
      cacheHit: 0, cacheMiss: 10, firstSeen: 0, lastSeen: 0, models: [],
    }))
    const text = buildCsv(fixture({
      models: [{ model: '=bad', provider: '+provider', tokens: 10, percent: 100 }],
      sessions,
    }))
    // Every formula-leading text cell carries the text marker before quoting.
    expect(text).toContain(`"'=SUM(1,1)"`)
    expect(text).toContain(`'+cmd|' /C calc'!A0`)
    expect(text).toContain(`'-2+3`)
    expect(text).toContain(`'@SUM(1,1)`)
    expect(text).toContain(`'  =1+1`)
    expect(text).toContain(`'\t=1+1`)
    expect(text).toContain(`'\r=1+1`)
    expect(text).toContain(`,'=bad,`)
    expect(text).toContain(`'+provider`)
    const rows = parseCsv(text)
    const header = rows[0]!
    const summary = rows.find((r) => r[0] === 'summary')!
    expect(summary[header.indexOf('tokens')]).toBe('1234')
    expect(summary[header.indexOf('requests')]).toBe('3')
    expect(summary[header.indexOf('cacheMiss')]).toBe('434')
    const sessionRows = rows.filter((r) => r[0] === 'session')
    for (let i = 0; i < titles.length; i++) {
      const rec = sessionRows.find((r) => r[header.indexOf('session')] === `session-${i}`)!
      expect(rec[header.indexOf('title')]).toBe(`'${titles[i]}`)
    }
    const model = rows.find((r) => r[0] === 'model')!
    expect(model[header.indexOf('model')]).toBe(`'=bad`)
    expect(model[header.indexOf('provider')]).toBe(`'+provider`)
    // Same guards apply in plain cells and quoted cells alike.
    expect(rows.every((r) => !r.some((c) => /^[\s]*[=+\-@]/u.test(c) || /^[\t\r]/u.test(c)))).toBe(true)
  })

  it('exports hourly buckets with explicit granularity, date-only day, hour and full bucket key', () => {
    const text = buildCsv(fixture({
      granularity: 'hour',
      from: '2026-12-01', to: '2026-12-02',
      daily: [
        { day: '2026-12-01T23', total: 100, byModel: { 'p/m1': 100 }, byProvider: { p: 100 }, requests: 1, turns: 0, cacheHit: 0, cacheMiss: 100 },
        { day: '2026-12-02T00', total: 200, byModel: { 'p/m1': 200 }, byProvider: { p: 200 }, requests: 1, turns: 0, cacheHit: 0, cacheMiss: 200 },
      ],
    }))
    const rows = parseCsv(text)
    const header = rows[0]!
    const summary = rows.find((r) => r[0] === 'summary')!
    expect(summary[header.indexOf('granularity')]).toBe('hour')
    const days = rows.filter((r) => r[0] === 'day')
    expect(days).toHaveLength(2)
    expect(days[0]![header.indexOf('granularity')]).toBe('hour')
    expect(days[0]![header.indexOf('day')]).toBe('2026-12-01')
    expect(days[0]![header.indexOf('hour')]).toBe('23')
    expect(days[0]![header.indexOf('bucket')]).toBe('2026-12-01T23')
    expect(days[1]![header.indexOf('day')]).toBe('2026-12-02')
    expect(days[1]![header.indexOf('hour')]).toBe('00')
    expect(days[1]![header.indexOf('bucket')]).toBe('2026-12-02T00')
  })

  it('keeps day mode hour cells empty and bucket equal to the day key', () => {
    const rows = parseCsv(buildCsv(fixture()))
    const header = rows[0]!
    const day = rows.find((r) => r[0] === 'day')!
    expect(day[header.indexOf('granularity')]).toBe('day')
    expect(day[header.indexOf('day')]).toBe('2026-12-01')
    expect(day[header.indexOf('hour')]).toBe('')
    expect(day[header.indexOf('bucket')]).toBe('2026-12-01')
  })

  it('discloses capped session rows in the summary and a notice row instead of silently dropping them', () => {
    const two = Array.from({ length: 2 }, (_, i) => ({
      session: `session-${i}`, title: `t${i}`, tokens: 10 - i, requests: 1, turns: 0,
      cacheHit: 0, cacheMiss: 10 - i, firstSeen: 0, lastSeen: 0, models: [],
    }))
    const text = buildCsv(fixture({ sessionCount: 250, sessions: two }))
    const rows = parseCsv(text)
    const header = rows[0]!
    const summary = rows.find((r) => r[0] === 'summary')!
    expect(summary[header.indexOf('sessionsReturned')]).toBe('2')
    expect(summary[header.indexOf('sessionsTotal')]).toBe('250')
    expect(summary[header.indexOf('sessionsTruncated')]).toBe('true')
    const notice = rows.find((r) => r[0] === 'notice')!
    expect(notice[header.indexOf('note')]).toContain('exported 2 of 250 sessions')
    expect(rows.filter((r) => r[0] === 'session')).toHaveLength(2)
    // Scopes stay ordered: summary and its notice lead the file.
    expect(rows.slice(1, 3).map((r) => r[0])).toEqual(['summary', 'notice'])

    const complete = parseCsv(buildCsv(fixture()))
    expect(complete.some((r) => r[0] === 'notice')).toBe(false)
    expect(complete.find((r) => r[0] === 'summary')![header.indexOf('sessionsTruncated')]).toBe('false')
  })

  it('formats CSV lastSeen in the supplied host timezone', () => {
    const lastSeen = Date.UTC(2026, 11, 1, 20, 30, 0)
    const base = fixture()
    const withSeen = fixture({
      sessions: [{ ...base.sessions[0]!, lastSeen }],
    })
    const shanghai = parseCsv(buildCsv(withSeen, { timeZone: 'Asia/Shanghai' }))
    const losAngeles = parseCsv(buildCsv(withSeen, { timeZone: 'America/Los_Angeles' }))
    const header = shanghai[0]!
    expect(shanghai.find((r) => r[0] === 'session')![header.indexOf('lastSeen')]).toBe('2026-12-02 04:30:00')
    expect(losAngeles.find((r) => r[0] === 'session')![header.indexOf('lastSeen')]).toBe('2026-12-01 12:30:00')
  })
})
