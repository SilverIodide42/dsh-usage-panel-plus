/**
 * One visible hover explanation at a time.
 *
 * Tooltips live in independent components (InfoTip, heatmap, trend, model and
 * provider rings). Pointer movement alone does not blur a focused toolbar
 * button, so without this registry a keyboard-focused action's InfoTip and a
 * newly hovered card/chart tip could be visible together. Every owner registers
 * its close callback while mounted and calls closeOtherTips(self) before it
 * opens or re-anchors; the latest target wins, matching a single hover layer.
 *
 * Pure state coordination (no React/DOM) so it can be unit-tested and reused
 * by every tooltip owner.
 */
export type TipCloser = () => void

const closers = new Set<TipCloser>()
/** Delayed closes for owners whose anchor was left while a scrollable tip is
 *  open. Entering that tip cancels the timer so the pointer can move onto it
 *  to scroll; leaving the tip requests the close again. */
const pendingCloses = new Map<TipCloser, ReturnType<typeof setTimeout>>()

export const TIP_SCROLLABLE_ATTR = 'data-dsh-usage-panel-plus-tip-scrollable'

/** Cancel one pending close (or all, when `close` is omitted). */
export function cancelTipClose(close?: TipCloser): void {
  if (close !== undefined) {
    const timer = pendingCloses.get(close)
    if (timer !== undefined) {
      clearTimeout(timer)
      pendingCloses.delete(close)
    }
    return
  }
  for (const timer of pendingCloses.values()) clearTimeout(timer)
  pendingCloses.clear()
}

/** Close now unless a scrollable tooltip is currently open; in that case
 *  keep it alive briefly so the pointer can cross the gap from anchor to tip.
 *  Ordinary (non-scrollable) tips still close synchronously on mouseleave. */
export function requestTipClose(close: TipCloser): void {
  if (pendingCloses.has(close)) return
  const scrollable = typeof document !== 'undefined'
    && document.querySelector(`[${TIP_SCROLLABLE_ATTR}="true"]`) !== null
  if (!scrollable) {
    close()
    return
  }
  const timer = setTimeout(() => {
    pendingCloses.delete(close)
    close()
  }, 220)
  pendingCloses.set(close, timer)
}

/** Register one open-tooltip closer; returns the unregister cleanup. */
export function registerTipCloser(close: TipCloser): () => void {
  closers.add(close)
  return () => {
    cancelTipClose(close)
    closers.delete(close)
  }
}

/** Close every open tooltip except the caller that is about to show itself. */
export function closeOtherTips(except: TipCloser): void {
  cancelTipClose()
  for (const close of [...closers]) {
    if (close !== except) close()
  }
}
