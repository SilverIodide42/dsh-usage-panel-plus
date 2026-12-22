/**
 * DateRangePicker — the custom-range calendar that floats under the range
 * picker. Pure presentation of one month at a time: a draft range lives only
 * while this dialog is mounted, and Apply hands the validated pair to the
 * panel. It deliberately uses no native `<input type="date">`, whose locale
 * chrome varies by platform and breaks the panel's visual language.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import clsx from 'clsx'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  MAX_CUSTOM_RANGE_DAYS,
  addMonths,
  dayKey,
  formatMonthTitle,
  inclusiveDayCount,
  monthOfDay,
  monthGrid,
  monthOrdinal,
  parseDateKey,
  shiftDay,
  validRangeSeed,
  weekdayLabels,
  type YearMonth,
} from './date-range.ts'
import type { UsageStatsTranslator } from './index.tsx'
import css from './UsageStatsPanel.module.css'

export interface DateRangePickerProps {
  t: UsageStatsTranslator
  /** Committed custom pair, or the resolved stats range when another preset
   *  is active, used to prefill the draft so the calendar opens on what the
   *  reader is already looking at. */
  initialFrom: string
  initialTo: string
  /** Local today's key; future days are disabled. */
  today: string
  onApply: (from: string, to: string) => void
  /** Cancel/Escape: discard the draft and return focus to the trigger. */
  onCancel: () => void
  /** The panel positions this dialog under the Custom chip after layout. */
  rootRef?: RefObject<HTMLDivElement>
}

/** The document language follows the DSH interface locale; fall back to the
 *  browser language in test/jsdom contexts where no lang attribute is set. */
function interfaceLocale(): string | undefined {
  if (typeof document !== 'undefined' && document.documentElement.lang) return document.documentElement.lang
  if (typeof navigator !== 'undefined' && navigator.language) return navigator.language
  return undefined
}

export function DateRangePicker({ t, initialFrom, initialTo, today, onApply, onCancel, rootRef }: DateRangePickerProps): JSX.Element {
  const titleId = useId()
  const localeTag = interfaceLocale()
  const todayMonth = monthOfDay(today) ?? { year: new Date().getFullYear(), month: new Date().getMonth() + 1 }
  const seed = validRangeSeed(initialFrom, initialTo)
  const seededFrom = seed !== null && seed.from <= today ? seed.from : ''
  const seededTo = seed !== null && seed.to <= today ? seed.to : ''
  const [draftFrom, setDraftFrom] = useState(seededFrom)
  const [draftTo, setDraftTo] = useState(seededTo)
  // Open on the month of the later endpoint (usually the current one when a
  // rolling preset seeded the draft), so today and the end of the window are
  // visible immediately; the summary still shows a start in an earlier month.
  const [viewMonth, setViewMonth] = useState<YearMonth>(() => monthOfDay(seededTo) ?? monthOfDay(seededFrom) ?? todayMonth)
  const [focusKey, setFocusKey] = useState(() => seededTo || seededFrom || today)
  const gridRef = useRef<HTMLDivElement>(null)
  const focusPending = useRef(false)

  const monthTitle = formatMonthTitle(viewMonth.year, viewMonth.month, localeTag)
  const weekdays = useMemo(() => weekdayLabels(localeTag), [localeTag])
  const weeks = useMemo(() => monthGrid(viewMonth.year, viewMonth.month), [viewMonth.year, viewMonth.month])
  const canGoNext = monthOrdinal(viewMonth) < monthOrdinal(todayMonth)

  const selectedCount = draftFrom !== '' && draftTo !== '' ? inclusiveDayCount(draftFrom, draftTo) : null
  const tooLong = selectedCount !== null && selectedCount > MAX_CUSTOM_RANGE_DAYS
  const validPair = draftFrom !== '' && draftTo !== '' && selectedCount !== null && !tooLong

  useEffect(() => {
    // Opening the dialog moves focus into the roving day, so Tab never has to
    // walk dozens of days and Escape/Cancel can still return to the trigger.
    gridRef.current?.querySelector<HTMLButtonElement>(`button[data-day-key="${focusKey}"]`)?.focus({ preventScroll: true })
    // Mount only: later focus changes are handled by the arrow-key effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`button[data-day-key="${focusKey}"]`)?.focus({ preventScroll: true })
  }, [focusKey, viewMonth])

  function pickDay(day: string): void {
    if (day > today) return
    if (draftFrom === '' || (draftTo !== '' && selectedCount !== null && selectedCount <= MAX_CUSTOM_RANGE_DAYS)) {
      // Start a fresh range: one click clears the old end.
      setDraftFrom(day)
      setDraftTo('')
      return
    }
    if (day < draftFrom) {
      // A second click before the start swaps the pair instead of producing
      // an invalid range.
      setDraftFrom(day)
      setDraftTo(draftFrom)
      return
    }
    setDraftTo(day)
  }

  function focusDayForMonth(month: YearMonth): string {
    if (month.year === todayMonth.year && month.month === todayMonth.month) return today
    return dayKey(month.year, month.month, 15)
  }

  function goPrevMonth(): void {
    const next = addMonths(viewMonth, -1)
    setViewMonth(next)
    setFocusKey(focusDayForMonth(next))
  }

  function goNextMonth(): void {
    if (!canGoNext) return
    const next = addMonths(viewMonth, 1)
    setViewMonth(next)
    setFocusKey(focusDayForMonth(next))
  }

  function moveFocus(target: string | null): void {
    if (target === null || target > today) return
    const targetMonth = monthOfDay(target)
    if (targetMonth === null) return
    if (targetMonth.year !== viewMonth.year || targetMonth.month !== viewMonth.month) setViewMonth(targetMonth)
    setFocusKey(target)
    focusPending.current = true
  }

  function onDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, key: string): void {
    let target: string | null = null
    switch (event.key) {
      case 'ArrowLeft': target = shiftDay(key, -1); break
      case 'ArrowRight': target = shiftDay(key, 1); break
      case 'ArrowUp': target = shiftDay(key, -7); break
      case 'ArrowDown': target = shiftDay(key, 7); break
      case 'Home': target = `${key.slice(0, 8)}01`; break
      case 'End': {
        const parts = parseDateKey(key)
        if (parts !== null) {
          const last = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate()
          target = dayKey(parts.year, parts.month, last)
        }
        break
      }
      default: return
    }
    event.preventDefault()
    moveFocus(target)
  }

  return (
    <div ref={rootRef} className={css.customPopover} role="dialog" aria-label={t('rangeCustom')}>
      <div className={css.calendarHeader}>
        <button type="button" className={css.calendarNav} aria-label={t('prevMonth')} onClick={goPrevMonth}>
          <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <div id={titleId} className={css.calendarTitle} aria-live="polite">{monthTitle}</div>
        <button
          type="button"
          className={css.calendarNav}
          aria-label={t('nextMonth')}
          onClick={goNextMonth}
          disabled={!canGoNext}
        >
          <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className={css.calendarWeekdays} aria-hidden="true">
        {weekdays.map((label, i) => <span key={`${label}-${i}`}>{label}</span>)}
      </div>
      <div ref={gridRef} className={css.calendarGrid} role="group" aria-labelledby={titleId}>
        {weeks.flatMap((week, wi) => week.map((cell, di) => {
          if (cell === null) return <span key={`blank-${wi}-${di}`} className={css.calendarBlank} aria-hidden="true" />
          const future = cell.key > today
          const isStart = cell.key === draftFrom
          const isEnd = cell.key === draftTo
          const inRange = draftFrom !== '' && draftTo !== '' && cell.key > draftFrom && cell.key < draftTo
          const selected = isStart || isEnd
          return (
            <button
              key={cell.key}
              type="button"
              className={clsx(
                css.calendarDay,
                selected && css.calendarDaySelected,
                inRange && css.calendarDayInRange,
                cell.key === today && css.calendarDayToday,
                future && css.calendarDayFuture,
              )}
              aria-label={cell.key}
              aria-pressed={selected}
              aria-current={cell.key === today ? 'date' : undefined}
              data-range-edge={isStart ? 'start' : isEnd ? 'end' : undefined}
              data-day-key={cell.key}
              tabIndex={cell.key === focusKey ? 0 : -1}
              disabled={future}
              onClick={() => { pickDay(cell.key); setFocusKey(cell.key) }}
              onKeyDown={(event) => { onDayKeyDown(event, cell.key) }}
            >
              {cell.date}
            </button>
          )
        }))}
      </div>
      <div className={css.calendarFooter}>
        <div className={css.pickerSummary}>
          {draftFrom === '' ? (
            <span className={css.pickerHint}>{t('customIncomplete')}</span>
          ) : (
            <>
              <span className={css.pickerDate}>{draftFrom}</span>
              <ArrowRight size={13} strokeWidth={2} className={css.pickerArrow} aria-hidden="true" />
              {draftTo === ''
                ? <span className={css.pickerHint}>{t('customPickEnd')}</span>
                : <span className={css.pickerDate}>{draftTo}</span>}
              {selectedCount !== null && !tooLong && (
                <span className={css.pickerDayCount}>{t('customDays', { days: selectedCount })}</span>
              )}
            </>
          )}
        </div>
        {tooLong && <div className={css.pickerError} role="alert">{t('customTooLong')}</div>}
        <div className={css.pickerActions}>
          <Button size="sm" variant="ghost" onClick={onCancel}>{t('cancel')}</Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!validPair}
            onClick={() => { if (validPair) onApply(draftFrom, draftTo) }}
          >
            {t('apply')}
          </Button>
        </div>
      </div>
    </div>
  )
}
