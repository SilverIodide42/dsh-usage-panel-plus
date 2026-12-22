/**
 * DateRangePicker interaction contract: a draft range lives inside the
 * dialog, endpoints paint the active chip, interior days get the lighter
 * wash, future days are disabled, reversed second clicks swap, the 366-day
 * server cap disables Apply with an inline error, and only Apply commits.
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DateRangePicker } from '../src/client/DateRangePicker.tsx'
import type { UsageStatsTranslator } from '../src/client/index.tsx'

const t = ((key: string, params?: Record<string, string | number>) =>
  key === 'customDays' ? `${key}:${params?.days}` : key) as unknown as UsageStatsTranslator

function setup(overrides: Partial<Parameters<typeof DateRangePicker>[0]> = {}) {
  const onApply = vi.fn()
  const onCancel = vi.fn()
  const view = render(
    <DateRangePicker
      t={t}
      initialFrom=""
      initialTo=""
      today="2026-12-22"
      onApply={onApply}
      onCancel={onCancel}
      {...overrides}
    />,
  )
  return { ...view, onApply, onCancel }
}

const dayButton = (key: string): HTMLButtonElement => screen.getByRole('button', { name: key }) as HTMLButtonElement
const applyButton = (): HTMLButtonElement => screen.getByRole('button', { name: 'apply' }) as HTMLButtonElement

afterEach(() => { cleanup() })

describe('DateRangePicker', () => {
  it('renders a localized month dialog with no native date inputs', () => {
    setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    expect(screen.getByRole('dialog', { name: 'rangeCustom' })).toBeTruthy()
    expect(document.querySelectorAll('input[type="date"]').length).toBe(0)
    expect(screen.getByRole('button', { name: 'prevMonth' })).toBeTruthy()
    const next = screen.getByRole('button', { name: 'nextMonth' }) as HTMLButtonElement
    expect(next.disabled).toBe(true)
    expect(screen.getAllByRole('button').filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.getAttribute('aria-label') ?? '')).length).toBe(31)
  })

  it('prefills a committed pair, marks both endpoints and the interior, and disables future days', () => {
    const { onApply } = setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    const start = dayButton('2026-12-10')
    const middle = dayButton('2026-12-11')
    const end = dayButton('2026-12-12')
    const future = dayButton('2026-12-23')
    expect(start.getAttribute('aria-pressed')).toBe('true')
    expect(start.getAttribute('data-range-edge')).toBe('start')
    expect(middle.getAttribute('aria-pressed')).toBe('false')
    expect(middle.className).toContain('calendarDayInRange')
    expect(end.getAttribute('aria-pressed')).toBe('true')
    expect(end.getAttribute('data-range-edge')).toBe('end')
    expect(future.disabled).toBe(true)
    expect(dayButton('2026-12-22').getAttribute('aria-current')).toBe('date')
    expect(screen.getByText('customDays:3')).toBeTruthy()
    expect(applyButton().disabled).toBe(false)
    fireEvent.click(applyButton())
    expect(onApply).toHaveBeenCalledWith('2026-12-10', '2026-12-12')
  })

  it('takes two clicks to define a new range and only Apply commits it', () => {
    const { onApply, onCancel } = setup()
    expect(screen.getByText('customIncomplete')).toBeTruthy()
    expect(applyButton().disabled).toBe(true)

    fireEvent.click(dayButton('2026-12-10'))
    expect(dayButton('2026-12-10').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('customPickEnd')).toBeTruthy()
    expect(applyButton().disabled).toBe(true)
    expect(onApply).not.toHaveBeenCalled()

    fireEvent.click(dayButton('2026-12-14'))
    expect(dayButton('2026-12-14').getAttribute('data-range-edge')).toBe('end')
    expect(dayButton('2026-12-12').className).toContain('calendarDayInRange')
    expect(screen.getByText('customDays:5')).toBeTruthy()
    expect(applyButton().disabled).toBe(false)
    expect(onApply).not.toHaveBeenCalled()

    fireEvent.click(applyButton())
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith('2026-12-10', '2026-12-14')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('swaps a second click that falls before the chosen start', () => {
    const { onApply } = setup()
    fireEvent.click(dayButton('2026-12-20'))
    fireEvent.click(dayButton('2026-12-05'))
    expect(dayButton('2026-12-05').getAttribute('data-range-edge')).toBe('start')
    expect(dayButton('2026-12-20').getAttribute('data-range-edge')).toBe('end')
    expect(screen.getByText('customDays:16')).toBeTruthy()
    fireEvent.click(applyButton())
    expect(onApply).toHaveBeenCalledWith('2026-12-05', '2026-12-20')
  })

  it('starts a fresh range when a click lands on a completed prefilled range', () => {
    const { onApply } = setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    fireEvent.click(dayButton('2026-12-18'))
    expect(dayButton('2026-12-18').getAttribute('data-range-edge')).toBe('start')
    expect(dayButton('2026-12-10').getAttribute('aria-pressed')).toBe('false')
    expect(dayButton('2026-12-12').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('customPickEnd')).toBeTruthy()
    expect(applyButton().disabled).toBe(true)
    expect(onApply).not.toHaveBeenCalled()
  })

  it('rejects a span over 366 days with an inline error, then accepts the 366th day', () => {
    const { onApply } = setup({
      today: '2027-12-31',
      initialFrom: '2026-01-01',
      initialTo: '2026-01-10',
    })
    fireEvent.click(dayButton('2026-01-01'))
    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByRole('button', { name: 'nextMonth' }))
    fireEvent.click(dayButton('2027-01-02'))
    expect(screen.getByRole('alert').textContent).toBe('customTooLong')
    expect(applyButton().disabled).toBe(true)
    expect(screen.queryByText(/customDays:/)).toBeNull()

    fireEvent.click(dayButton('2027-01-01'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(applyButton().disabled).toBe(false)
    expect(screen.getByText('customDays:366')).toBeTruthy()
    fireEvent.click(applyButton())
    expect(onApply).toHaveBeenCalledWith('2026-01-01', '2027-01-01')
  })

  it('navigates months both ways, disabling next in the current month', () => {
    setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    expect((screen.getByRole('button', { name: 'nextMonth' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'prevMonth' }))
    expect(screen.queryByRole('button', { name: '2026-12-10' })).toBeNull()
    expect(screen.getByRole('button', { name: '2026-11-30' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'nextMonth' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'nextMonth' }))
    expect(screen.getByRole('button', { name: '2026-12-10' })).toBeTruthy()
  })

  it('hands Cancel back without applying the draft', () => {
    const { onApply, onCancel } = setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onApply).not.toHaveBeenCalled()
  })

  it('focuses the selected end day on open and exposes one roving tab stop', () => {
    setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    const end = dayButton('2026-12-12')
    expect(document.activeElement).toBe(end)
    expect(end.tabIndex).toBe(0)
    expect(dayButton('2026-12-11').tabIndex).toBe(-1)
    expect(dayButton('2026-12-01').tabIndex).toBe(-1)
  })

  it('moves focus with arrow keys and crosses month boundaries without selecting', () => {
    const { onApply } = setup({ initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    const end = dayButton('2026-12-12')
    fireEvent.keyDown(end, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(dayButton('2026-12-11'))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(dayButton('2026-12-04'))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(dayButton('2026-12-05'))
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement).toBe(dayButton('2026-12-01'))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    // Crosses into November and re-renders that month while keeping focus.
    expect(document.activeElement).toBe(dayButton('2026-11-30'))
    expect(document.activeElement?.getAttribute('tabindex')).toBe('0')
    expect(screen.queryByRole('button', { name: '2026-12-01' })).toBeNull()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('supports End/Home and refuses arrow moves into future days', () => {
    setup({ today: '2026-12-31', initialFrom: '2026-12-10', initialTo: '2026-12-12' })
    const end = dayButton('2026-12-12')
    fireEvent.keyDown(end, { key: 'End' })
    expect(document.activeElement).toBe(dayButton('2026-12-31'))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(dayButton('2026-12-31'))
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement).toBe(dayButton('2026-12-01'))
    cleanup()

    setup({ today: '2026-12-22' })
    // Empty seed focuses today, the last enabled day of the current month.
    expect(document.activeElement).toBe(dayButton('2026-12-22'))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(dayButton('2026-12-22'))
    expect(dayButton('2026-12-23').disabled).toBe(true)
  })
})
