/**
 * ChartTip renders a chart hover tooltip as a fixed-position portal on
 * document.body. The charts draw in SVG with no DOM wrapper per cell/bar/
 * segment, so the previous absolute-inside-wrap approach could not escape the
 * wrap's clipping (the heatmap's overflow:hidden swallowed the tip entirely)
 * and relied on wrap-relative coordinates that drift under ancestor
 * transforms. This component instead anchors to the hovered SVG element's own
 * viewport rect, clamps inside the usage panel's bounds (falling back to
 * the viewport), and flips above the anchor when there is no room below —
 * re-measuring on scroll (capture phase), resize, and its own size changes
 * while open, mirroring the official ui-primitives useAnchoredPosition/HoverCard
 * pattern.
 */
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import css from './UsageStatsPanel.module.css'
import { cancelTipClose, requestTipClose, TIP_SCROLLABLE_ATTR } from './tip-layer.ts'

export interface ChartTipProps {
  /** The hovered SVG element (cell/bar/segment) the tip is placed from. */
  anchor: Element | null
  /** The usage panel; the tip stays inside its bounds when it fits. */
  panelRef: RefObject<HTMLDivElement | null>
  children: ReactNode
  /** Vertical distance from the anchor edge. */
  gap?: number
  /** Distance kept from the panel edges. */
  margin?: number
  /** Optional id so the trigger can reference the portal via aria-describedby. */
  id?: string
  /** Owner's closer, used when a scrollable tip is left by the pointer. */
  onRequestClose?: () => void
}

/** The tip renders only while an anchor is set; null hides it entirely. */
export function ChartTip({ anchor, panelRef, children, gap = 8, margin = 8, id, onRequestClose }: ChartTipProps) {
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number | null } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onRequestClose)
  closeRef.current = onRequestClose

  useLayoutEffect(() => {
    const el = ref.current
    if (el === null || anchor === null) {
      setPos(null)
      return
    }
    const place = () => {
      // Measure the natural (unclamped) height every pass: the inline cap from
      // a previous layout must not feed back into the overflow decision.
      el.style.maxHeight = ''
      const w = el.offsetWidth
      const naturalH = el.offsetHeight
      if (w === 0 || naturalH === 0) return // not measured yet; the next pass catches it
      const a = anchor.getBoundingClientRect()
      // A stale anchor — detached from the document by a geometry re-render —
      // measures as an all-zero rect, which would fling the tip to the panel
      // edge. Hide it until the next hover re-anchors.
      if (a.width === 0 && a.height === 0 && a.left === 0 && a.top === 0) {
        setPos(null)
        return
      }
      // The tip must stay inside the visible rectangle shared by the viewport
      // and the panel. The panel is often taller than the viewport (the page
      // scrolls inside it), so intersecting the two lets a lower chart — the
      // provider ring, for example — flip above its arc instead of hanging
      // off the bottom of the window.
      const p = panelRef.current?.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const hasPanel = p !== undefined && p.width > 0 && p.height > 0
      const viewMinX = margin
      const viewMaxX = vw - margin
      const panelMinX = hasPanel ? Math.max(p.left, viewMinX) + margin : viewMinX
      const panelMaxX = hasPanel ? Math.min(p.right, viewMaxX) - margin : viewMaxX
      const minY = hasPanel ? Math.max(p.top, 0) + margin : margin
      const maxY = (hasPanel ? Math.min(p.bottom, vh) : vh) - margin
      const availableH = Math.max(0, maxY - minY)
      // A tip taller than the visible panel∩viewport gets an internal scroll
      // viewport capped to the available height instead of hanging below the
      // window. Shorter tips stay pointer-transparent as before.
      const maxHeight = naturalH > availableH ? Math.max(1, Math.floor(availableH)) : null
      const h = maxHeight === null ? naturalH : Math.min(naturalH, maxHeight)
      el.style.maxHeight = maxHeight === null ? '' : `${maxHeight}px`
      let left = a.left + a.width / 2 - w / 2
      if (hasPanel && w <= panelMaxX - panelMinX) {
        left = Math.min(Math.max(left, panelMinX), panelMaxX - w)
      } else if (w <= viewMaxX - viewMinX) {
        // The panel can be narrower than a long explanation on phones. Pinning
        // the tip to the panel's left edge would overflow its right edge and
        // eat the viewport's safety margin, so prefer the viewport when the
        // tip cannot fit inside the panel's inner width.
        left = Math.min(Math.max(left, viewMinX), viewMaxX - w)
      } else {
        left = viewMinX
      }
      const below = a.bottom + gap
      const above = a.top - gap - h
      const fitsBelow = below + h <= maxY
      const fitsAbove = above >= minY
      // Default to below; flip above only when below would overflow. When
      // neither fits (a tip taller than the panel), clamp to the panel's top
      // edge so the tip stays readable — a plain clamp would collapse to a
      // negative top and push the tip off-screen.
      const top = fitsBelow || !fitsAbove
        ? Math.max(Math.min(Math.max(below, minY), maxY - h), minY)
        : Math.max(above, minY)
      setPos((prev) => (prev !== null && prev.left === left && prev.top === top && prev.maxHeight === maxHeight ? prev : { left, top, maxHeight }))
    }
    place()
    // Capture phase: scrollers nested inside the page fire window scroll too.
    const onScroll = (event: Event): void => {
      // Scrolling inside the scrollable tip itself must not re-run placement
      // (and reset its scroll position); only ancestor/page scrolls move it.
      const target = event.target
      if (target === el || (target instanceof Node && el.contains(target))) return
      place()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(place)
      observer.observe(el)
      const panel = panelRef.current
      if (panel !== null) observer.observe(panel)
    }
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', place)
    }
  }, [anchor, panelRef, gap, margin])

  return createPortal(
    <div
      ref={ref}
      id={id}
      className={pos?.maxHeight === null || pos === null ? css.tip : `${css.tip} ${css.tipScroll}`}
      data-dsh-usage-panel-plus-glass="tip"
      {...(pos?.maxHeight !== null && pos !== null ? { [TIP_SCROLLABLE_ATTR]: 'true' } : {})}
      role="tooltip"
      style={pos === null ? { visibility: 'hidden' } : { left: pos.left, top: pos.top, ...(pos.maxHeight === null ? {} : { maxHeight: pos.maxHeight }) }}
      onMouseEnter={() => { cancelTipClose() }}
      onMouseLeave={() => {
        const close = closeRef.current
        if (close !== undefined) requestTipClose(close)
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
