/**
 * Pure calendar helpers behind the custom-range picker: strict day-key
 * parsing, UTC-safe inclusive counts (the server's 366-day cap), month
 * rollover, and a fixed six-week Monday-first grid.
 */
import { describe, expect, it } from 'vitest'
import {
  MAX_CUSTOM_RANGE_DAYS,
  addMonths,
  dayKey,
  formatMonthTitle,
  inclusiveDayCount,
  monthGrid,
  monthOfDay,
  monthOrdinal,
  parseDateKey,
  shiftDay,
  validRangeSeed,
  weekdayLabels,
} from '../src/client/date-range.ts'

describe('calendar day keys', () => {
  it('parses only real calendar dates', () => {
    expect(parseDateKey('2026-12-22')).toEqual({ year: 2026, month: 12, day: 22 })
    expect(parseDateKey('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 })
    expect(parseDateKey('2026-02-29')).toBeNull()
    expect(parseDateKey('2026-02-30')).toBeNull()
    expect(parseDateKey('2026-13-01')).toBeNull()
    expect(parseDateKey('2026-00-10')).toBeNull()
    expect(parseDateKey('2026-1-1')).toBeNull()
    expect(parseDateKey('not-a-date')).toBeNull()
  })

  it('formats and projects valid keys', () => {
    expect(dayKey(2026, 2, 3)).toBe('2026-02-03')
    expect(monthOfDay('2026-12-22')).toEqual({ year: 2026, month: 12 })
    expect(monthOfDay('2026-12-32')).toBeNull()
  })

  it('shifts days across month, year and leap boundaries', () => {
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2024-02-28', 1)).toBe('2024-02-29')
    expect(shiftDay('2024-02-29', 1)).toBe('2024-03-01')
    expect(shiftDay('2026-02-29', 1)).toBeNull()
  })
})

describe('inclusive span limits', () => {
  it('counts both endpoints across months and years', () => {
    expect(inclusiveDayCount('2026-12-22', '2026-12-22')).toBe(1)
    expect(inclusiveDayCount('2026-12-01', '2026-12-31')).toBe(31)
    expect(inclusiveDayCount('2026-12-30', '2027-01-02')).toBe(4)
    expect(inclusiveDayCount('2024-02-28', '2024-03-01')).toBe(3)
  })

  it('rejects invalid or reversed pairs', () => {
    expect(inclusiveDayCount('2026-12-22', '2026-12-21')).toBeNull()
    expect(inclusiveDayCount('2026-02-29', '2026-03-01')).toBeNull()
    expect(inclusiveDayCount('', '2026-12-22')).toBeNull()
  })

  it('enforces the server 366-day cap when seeding a selection', () => {
    const start = parseDateKey('2025-01-01')!
    const end = parseDateKey('2026-01-01')!
    expect(MAX_CUSTOM_RANGE_DAYS).toBe(366)
    expect(inclusiveDayCount(dayKey(start.year, start.month, start.day), dayKey(end.year, end.month, end.day))).toBe(366)
    expect(validRangeSeed('2025-01-01', '2025-12-31')).toEqual({ from: '2025-01-01', to: '2025-12-31' })
    expect(validRangeSeed('2025-01-01', '2026-01-01')).toEqual({ from: '2025-01-01', to: '2026-01-01' })
    expect(validRangeSeed('2025-01-01', '2026-01-02')).toBeNull()
    expect(validRangeSeed('2026-01-01', '2025-12-31')).toBeNull()
  })
})

describe('month navigation and week grid', () => {
  it('rolls the year in both directions', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
    expect(addMonths({ year: 2026, month: 12 }, -13)).toEqual({ year: 2025, month: 11 })
    expect(monthOrdinal({ year: 2026, month: 12 })).toBeGreaterThan(monthOrdinal({ year: 2026, month: 11 }))
  })

  it('lays out six Monday-first weeks with real dates only', () => {
    const weeks = monthGrid(2026, 12)
    expect(weeks).toHaveLength(6)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    const cells = weeks.flat()
    expect(cells).toHaveLength(42)
    const firstOffset = (new Date(Date.UTC(2026, 11, 1)).getUTCDay() + 6) % 7
    for (let i = 0; i < firstOffset; i++) expect(cells[i]).toBeNull()
    expect(cells[firstOffset]).toEqual({ key: '2026-12-01', date: 1 })
    const real = cells.filter((cell) => cell !== null)
    expect(real).toHaveLength(31)
    expect(real.at(-1)).toEqual({ key: '2026-12-31', date: 31 })
    for (const cell of cells.slice(firstOffset + 31)) expect(cell).toBeNull()
  })

  it('keeps February within the same six-row frame', () => {
    const weeks = monthGrid(2026, 2)
    expect(weeks).toHaveLength(6)
    expect(weeks.flat().filter((cell) => cell !== null).map((cell) => cell!.key)).toHaveLength(28)
    expect(weeks.flat().filter((cell) => cell !== null)[0]?.key).toBe('2026-02-01')
  })

  it('formats localized month titles and weekday rows', () => {
    expect(formatMonthTitle(2026, 12, 'en-US')).toBe('December 2026')
    expect(formatMonthTitle(2026, 12, 'zh-CN')).toContain('2026')
    expect(weekdayLabels('en-US')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  })
})
