/**
 * Pure calendar math for the custom-range picker. No DOM, no side effects:
 * keys are local calendar days (`YYYY-MM-DD`) and arithmetic goes through UTC
 * so a DST transition can never move a cell by one day.
 */
export declare const MAX_CUSTOM_RANGE_DAYS = 366;
export interface YearMonth {
    year: number;
    /** 1-12. */
    month: number;
}
export interface DateParts extends YearMonth {
    day: number;
}
export interface CalendarCell {
    /** Local calendar day key, also the button's accessible name. */
    key: string;
    date: number;
}
export type CalendarWeek = ReadonlyArray<CalendarCell | null>;
/** Parse a strict `YYYY-MM-DD` calendar key; impossible dates return null. */
export declare function parseDateKey(value: string): DateParts | null;
/** Format a valid calendar date as its `YYYY-MM-DD` key. */
export declare function dayKey(year: number, month: number, day: number): string;
/** Month containing a valid day key, or null for anything else. */
export declare function monthOfDay(day: string): YearMonth | null;
/** The month a `Date` falls in, in local wall-clock time. */
export declare function currentMonth(now?: Date): YearMonth;
/** Month index used only for ordering/arrows (`year * 12 + month - 1`). */
export declare function monthOrdinal(month: YearMonth): number;
/** Shift a month by whole months, rolling the year in either direction. */
export declare function addMonths(month: YearMonth, delta: number): YearMonth;
/** Whole calendar days in the inclusive [from, to] range, or null when the
 *  keys are invalid/reversed. */
export declare function inclusiveDayCount(from: string, to: string): number | null;
/** A usable prefilled selection: valid order and within the server's 366-day
 *  cap (the value `resolveRange` enforces for `range: 'custom'`). */
export declare function validRangeSeed(from: string, to: string, maxDays?: number): {
    from: string;
    to: string;
} | null;
/** Shift a valid day key by whole calendar days using UTC arithmetic. */
export declare function shiftDay(day: string, delta: number): string | null;
/** Six Monday-first weeks; leading/trailing cells are null so every month
 *  has the same height and switching months never moves the footer. */
export declare function monthGrid(year: number, month: number): CalendarWeek[];
/** Localized month heading (e.g. "2026年12月", "December 2026"). */
export declare function formatMonthTitle(year: number, month: number, localeTag?: string): string;
/** Monday-first localized weekday abbreviations. */
export declare function weekdayLabels(localeTag?: string): string[];
