/** Backfill concurrency configuration guard. */
import { describe, expect, it } from 'vitest'
import { normalizeBackfillConcurrency } from '../src/collector.ts'

describe('normalizeBackfillConcurrency', () => {
  it('bounds undefined, non-finite and out-of-range worker counts', () => {
    expect(normalizeBackfillConcurrency(undefined)).toBe(4)
    expect(normalizeBackfillConcurrency(Number.NaN)).toBe(4)
    expect(normalizeBackfillConcurrency(Number.POSITIVE_INFINITY)).toBe(4)
    expect(normalizeBackfillConcurrency(0)).toBe(1)
    expect(normalizeBackfillConcurrency(-3)).toBe(1)
    expect(normalizeBackfillConcurrency(0.5)).toBe(1)
    expect(normalizeBackfillConcurrency(2.9)).toBe(2)
    expect(normalizeBackfillConcurrency(1000)).toBe(32)
    expect(normalizeBackfillConcurrency(4)).toBe(4)
  })
})
