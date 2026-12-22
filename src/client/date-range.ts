/**
 * Pure calendar math for the custom-range picker. No DOM, no side effects:
 * keys are local calendar days (`YYYY-MM-DD`) and arithmetic goes through UTC
 * so a DST transition can never move a cell by one day.
 */
export const MAX_CUSTOM_RANGE_DAYS = 366
const DAY_MS = 86_400_000

export interface YearMonth {
  year: number
  /** 1-12. */
  month: number
}

export interface DateParts extends YearMonth {
  day: number
}

export interface CalendarCell {
  /** Local calendar day key, also the button's accessible name. */
  key: string
  date: number
}

export type CalendarWeek = ReadonlyArray<CalendarCell | null>

/** Parse a strict `YYYY-MM-DD` calendar key; impossible dates return null. */
export function parseDateKey(value: string): DateParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (m === null) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null
  return { year, month, day }
}

/** Format a valid calendar date as its `YYYY-MM-DD` key. */
export function dayKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Month containing a valid day key, or null for anything else. */
export function monthOfDay(day: string): YearMonth | null {
  const parsed = parseDateKey(day)
  return parsed === null ? null : { year: parsed.year, month: parsed.month }
}

/** The month a `Date` falls in, in local wall-clock time. */
export function currentMonth(now: Date = new Date()): YearMonth {
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

/** Month index used only for ordering/arrows (`year * 12 + month - 1`). */
export function monthOrdinal(month: YearMonth): number {
  return month.year * 12 + (month.month - 1)
}

/** Shift a month by whole months, rolling the year in either direction. */
export function addMonths(month: YearMonth, delta: number): YearMonth {
  const total = monthOrdinal(month) + delta
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 + 1 }
}

/** Whole calendar days in the inclusive [from, to] range, or null when the
 *  keys are invalid/reversed. */
export function inclusiveDayCount(from: string, to: string): number | null {
  const a = parseDateKey(from)
  const b = parseDateKey(to)
  if (a === null || b === null) return null
  const diff = Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS) + 1
  return diff >= 1 ? diff : null
}

/** A usable prefilled selection: valid order and within the server's 366-day
 *  cap (the value `resolveRange` enforces for `range: 'custom'`). */
export function validRangeSeed(from: string, to: string, maxDays = MAX_CUSTOM_RANGE_DAYS): { from: string; to: string } | null {
  const count = inclusiveDayCount(from, to)
  if (count === null || count > maxDays) return null
  return { from, to }
}

/** Shift a valid day key by whole calendar days using UTC arithmetic. */
export function shiftDay(day: string, delta: number): string | null {
  const parsed = parseDateKey(day)
  if (parsed === null) return null
  const shifted = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + delta))
  return dayKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate())
}

/** Six Monday-first weeks; leading/trailing cells are null so every month
 *  has the same height and switching months never moves the footer. */
export function monthGrid(year: number, month: number): CalendarWeek[] {
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: Array<CalendarCell | null> = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let day = 1; day <= daysInMonth; day++) cells.push({ key: dayKey(year, month, day), date: day })
  while (cells.length < 42) cells.push(null)
  const weeks: CalendarWeek[] = []
  for (let i = 0; i < 42; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** Localized month heading (e.g. "2026年12月", "December 2026"). */
export function formatMonthTitle(year: number, month: number, localeTag?: string): string {
  try {
    return new Intl.DateTimeFormat(localeTag || undefined, { year: 'numeric', month: 'long' }).format(new Date(year, month - 1, 1))
  } catch {
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
  }
}

/** Monday-first localized weekday abbreviations. */
export function weekdayLabels(localeTag?: string): string[] {
  try {
    const format = new Intl.DateTimeFormat(localeTag || undefined, { weekday: 'short' })
    return Array.from({ length: 7 }, (_, i) => format.format(new Date(2024, 0, 1 + i)))
  } catch {
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  }
}
