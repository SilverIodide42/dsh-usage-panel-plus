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
export type TipCloser = () => void;
export declare const TIP_SCROLLABLE_ATTR = "data-dsh-usage-panel-plus-tip-scrollable";
/** Cancel one pending close (or all, when `close` is omitted). */
export declare function cancelTipClose(close?: TipCloser): void;
/** Close now unless a scrollable tooltip is currently open; in that case
 *  keep it alive briefly so the pointer can cross the gap from anchor to tip.
 *  Ordinary (non-scrollable) tips still close synchronously on mouseleave. */
export declare function requestTipClose(close: TipCloser): void;
/** Register one open-tooltip closer; returns the unregister cleanup. */
export declare function registerTipCloser(close: TipCloser): () => void;
/** Close every open tooltip except the caller that is about to show itself. */
export declare function closeOtherTips(except: TipCloser): void;
