/**
 * InfoTip — the unified hover/focus explanation for top-bar labels.
 *
 * Top-bar actions, metric-card headings and period-over-period badges all
 * share one tooltip recipe: clone the trigger (so the toolbar/card layout
 * keeps no extra wrapper) and render the same ChartTip portal used by the
 * charts. The trigger's own mouse/focus handlers are always preserved —
 * Rebuild's blur-to-disarm, for example, must still run.
 */
import { type ReactElement, type RefObject } from 'react';
export interface InfoTipProps {
    /** Short heading: the metric label or action name it explains. */
    title: string;
    /** Muted context line, e.g. "About this metric" / "About this action". */
    subtitle?: string;
    /** The rewritten explanation itself. */
    content: string;
    panelRef: RefObject<HTMLDivElement | null>;
    /** Single trigger element; it receives the event handlers directly. */
    children: ReactElement;
}
export declare function InfoTip({ title, subtitle, content, panelRef, children }: InfoTipProps): import("react").JSX.Element;
