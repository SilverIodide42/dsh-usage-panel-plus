/**
 * Scrollable-tip hover bridge: ordinary tips still close synchronously; a tip
 * taller than the visible panel stays alive briefly when the anchor is left so
 * the pointer can enter it and scroll, then closes when the pointer leaves.
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cancelTipClose, closeOtherTips, registerTipCloser, requestTipClose, TIP_SCROLLABLE_ATTR } from '../src/client/tip-layer.ts'

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('scrollable tip hover bridge', () => {
  it('closes ordinary tips immediately and delays only when a scrollable tip exists', () => {
    vi.useFakeTimers()
    const close = vi.fn()
    const unregister = registerTipCloser(close)
    requestTipClose(close)
    expect(close).toHaveBeenCalledTimes(1)

    const tip = document.createElement('div')
    tip.setAttribute(TIP_SCROLLABLE_ATTR, 'true')
    document.body.append(tip)
    close.mockClear()
    requestTipClose(close)
    expect(close).not.toHaveBeenCalled()
    vi.advanceTimersByTime(219)
    expect(close).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(close).toHaveBeenCalledTimes(1)
    unregister()
  })

  it('cancels a pending close when entering the tip, and other tip opens cancel it too', () => {
    vi.useFakeTimers()
    const close = vi.fn()
    const unregister = registerTipCloser(close)
    const tip = document.createElement('div')
    tip.setAttribute(TIP_SCROLLABLE_ATTR, 'true')
    document.body.append(tip)

    requestTipClose(close)
    cancelTipClose()
    vi.advanceTimersByTime(500)
    expect(close).not.toHaveBeenCalled()

    requestTipClose(close)
    requestTipClose(close) // duplicate requests keep one pending timer
    closeOtherTips(() => {})
    expect(close).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(500)
    expect(close).toHaveBeenCalledTimes(1)

    requestTipClose(close)
    cancelTipClose(close)
    vi.advanceTimersByTime(500)
    expect(close).toHaveBeenCalledTimes(1)
    unregister()
  })
})
