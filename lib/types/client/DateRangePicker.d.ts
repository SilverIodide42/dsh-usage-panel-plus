/**
 * DateRangePicker — the custom-range calendar that floats under the range
 * picker. Pure presentation of one month at a time: a draft range lives only
 * while this dialog is mounted, and Apply hands the validated pair to the
 * panel. It deliberately uses no native `<input type="date">`, whose locale
 * chrome varies by platform and breaks the panel's visual language.
 */
import { type RefObject } from 'react';
import type { UsageStatsTranslator } from './index.tsx';
export interface DateRangePickerProps {
    t: UsageStatsTranslator;
    /** Committed custom pair, or the resolved stats range when another preset
     *  is active, used to prefill the draft so the calendar opens on what the
     *  reader is already looking at. */
    initialFrom: string;
    initialTo: string;
    /** Local today's key; future days are disabled. */
    today: string;
    onApply: (from: string, to: string) => void;
    /** Cancel/Escape: discard the draft and return focus to the trigger. */
    onCancel: () => void;
    /** The panel positions this dialog under the Custom chip after layout. */
    rootRef?: RefObject<HTMLDivElement>;
}
export declare function DateRangePicker({ t, initialFrom, initialTo, today, onApply, onCancel, rootRef }: DateRangePickerProps): JSX.Element;
