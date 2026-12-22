/** Host-timezone formatting used by CSV `lastSeen` and session date labels. */
import { describe, expect, it } from 'vitest'
import { dateTimeText, shortDate } from '../src/client/format.ts'

const T = Date.UTC(2026, 11, 1, 20, 30, 0)

describe('host timezone formatting', () => {
  it('formats the same instant in the supplied IANA zone', () => {
    expect(dateTimeText(T, 'Asia/Shanghai')).toBe('2026-12-02 04:30:00')
    expect(dateTimeText(T, 'America/Los_Angeles')).toBe('2026-12-01 12:30:00')
    expect(dateTimeText(T, 'UTC')).toBe('2026-12-01 20:30:00')
  })

  it('uses the zone calendar year for shortDate and keeps the invalid sentinel', () => {
    expect(shortDate(T, new Date(Date.UTC(2026, 11, 2, 12)), 'Asia/Shanghai')).toBe('12-02')
    expect(shortDate(T, new Date(Date.UTC(2026, 11, 2, 12)), 'America/Los_Angeles')).toBe('12-01')
    expect(shortDate(T, new Date(Date.UTC(2025, 0, 1)), 'Asia/Shanghai')).toBe('2026-12-02')
    expect(dateTimeText(0, 'Asia/Shanghai')).toBe('')
    expect(shortDate(Number.NaN, undefined, 'Asia/Shanghai')).toBe('—')
  })

  it('falls back to local formatting for an unknown zone instead of throwing', () => {
    expect(() => dateTimeText(T, 'Not/AZone')).not.toThrow()
    expect(() => shortDate(T, undefined, 'Not/AZone')).not.toThrow()
  })
})
