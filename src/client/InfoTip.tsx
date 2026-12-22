/**
 * InfoTip — the unified hover/focus explanation for top-bar labels.
 *
 * Top-bar actions, metric-card headings and period-over-period badges all
 * share one tooltip recipe: clone the trigger (so the toolbar/card layout
 * keeps no extra wrapper) and render the same ChartTip portal used by the
 * charts. The trigger's own mouse/focus handlers are always preserved —
 * Rebuild's blur-to-disarm, for example, must still run.
 */
import { cloneElement, useCallback, useEffect, useId, useRef, useState, type FocusEvent, type MouseEvent, type ReactElement, type RefObject } from 'react'
import { ChartTip } from './ChartTip.tsx'
import { cancelTipClose, closeOtherTips, registerTipCloser, requestTipClose } from './tip-layer.ts'
import css from './UsageStatsPanel.module.css'

interface TriggerHandlers {
  onMouseEnter?: (e: MouseEvent<HTMLElement>) => void
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void
  onFocus?: (e: FocusEvent<HTMLElement>) => void
  onBlur?: (e: FocusEvent<HTMLElement>) => void
  'aria-describedby'?: string
}

export interface InfoTipProps {
  /** Short heading: the metric label or action name it explains. */
  title: string
  /** Muted context line, e.g. "About this metric" / "About this action". */
  subtitle?: string
  /** The rewritten explanation itself. */
  content: string
  panelRef: RefObject<HTMLDivElement | null>
  /** Single trigger element; it receives the event handlers directly. */
  children: ReactElement
}

export function InfoTip({ title, subtitle, content, panelRef, children }: InfoTipProps) {
  const [anchor, setAnchor] = useState<Element | null>(null)
  const tipId = useId()
  // Hover and focus are separate ways to hold the same tip open. Leaving with
  // the pointer must not hide a still-focused trigger (and vice versa); only
  // when both are gone does the tip close.
  const hoverEl = useRef<Element | null>(null)
  const focusEl = useRef<Element | null>(null)
  const close = useCallback(() => {
    hoverEl.current = null
    focusEl.current = null
    setAnchor(null)
  }, [])
  // Leaving the trigger/scrollable tip clears only the pointer hold; a still
  // focused trigger keeps its tip open (and vice versa).
  const closeHover = useCallback(() => {
    hoverEl.current = null
    setAnchor(focusEl.current)
  }, [])
  useEffect(() => registerTipCloser(close), [close])
  useEffect(() => () => { cancelTipClose(closeHover) }, [closeHover])
  const child = children as ReactElement<TriggerHandlers>
  const handlers = child.props
  const sync = (): void => {
    const next = focusEl.current ?? hoverEl.current
    setAnchor(next)
    if (next !== null) closeOtherTips(close)
  }
  const describedBy = [handlers['aria-describedby'], anchor !== null ? tipId : undefined].filter(Boolean).join(' ') || undefined
  const trigger = cloneElement(child, {
    onMouseEnter: (e: MouseEvent<HTMLElement>) => {
      handlers.onMouseEnter?.(e)
      hoverEl.current = e.currentTarget
      sync()
    },
    onMouseLeave: (e: MouseEvent<HTMLElement>) => {
      handlers.onMouseLeave?.(e)
      requestTipClose(closeHover)
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      handlers.onFocus?.(e)
      focusEl.current = e.currentTarget
      sync()
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      handlers.onBlur?.(e)
      focusEl.current = null
      sync()
    },
    'aria-describedby': describedBy,
  })
  return (
    <>
      {trigger}
      {anchor !== null && (
        <ChartTip anchor={anchor} panelRef={panelRef} gap={10} id={tipId} onRequestClose={closeHover}>
          <div className={css.tipTitle}>{title}</div>
          {subtitle !== undefined && <div className={css.tipSub}>{subtitle}</div>}
          <div className={css.tipText}>{content}</div>
        </ChartTip>
      )}
    </>
  )
}
