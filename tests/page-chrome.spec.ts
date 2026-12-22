/**
 * Source guard for two rules that no local runtime can observe.
 *
 * A main panel starts at the window's top-left corner, and window dragging is
 * owned per chrome row over that row's own box (app-regions are geometry, not
 * stacking). The 28px top inset therefore sits on its own empty `.topInset`
 * row, not on the scrolling `.page` container: an inset painted by the
 * container is a strip above the content that no drag region covers. No local
 * runtime can observe dragging, so the rule is pinned at the source, the way
 * the host pins its own app-region rules
 * (packages/client/ui-dockkit/tests/app-region-styles.client.spec.ts).
 *
 * The toolbar action width is the same kind of rule: jsdom runs no layout, so
 * only a source assertion can catch a later edit that narrows the pair back
 * below the widest label the three languages show.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SHEET = join(__dirname, '..', 'src', 'client', 'UsageStatsPanel.module.css')

/** The declaration block of one simple class selector, without its comments. */
function block(css: string, selector: string): string {
  const matched = new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`, 'u').exec(css.replace(/\/\*[\s\S]*?\*\//gu, ''))
  expect(matched, `${selector} rule is missing`).not.toBeNull()
  return matched?.[1] ?? ''
}

describe('standalone panel chrome', () => {
  const css = readFileSync(SHEET, 'utf8')

  it('keeps the page container free of a top inset', () => {
    // `.page > *` must not answer here, so the selector is matched literally.
    expect(block(css, '.page')).toMatch(/padding:\s*0\s/u)
  })

  it('carries the 28px top inset on its own empty row', () => {
    const topInset = block(css, '.topInset')
    expect(topInset).toMatch(/height:\s*28px/u)
    // The row starts at the window's top edge and must not flex away.
    expect(topInset).toMatch(/flex:\s*none/u)
  })

  it('has no rules left for the removed title/back header', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//gu, '')
    for (const selector of [
      '.backRow', '.topBar', '.topBarLead', '.back', '.topBarDivider', '.brandTile',
      '.titleBlock', '.pageTitle', '.pageSubtitle', '.scopePill', '.scopeDot',
    ]) {
      expect(bare.includes(selector), selector).toBe(false)
    }
  })

  it('uses one identical surface recipe for toolbar and sections', () => {
    const toolbar = block(css, '.toolbar')
    const section = block(css, '.section')
    for (const surface of [toolbar, section]) {
      expect(surface).toMatch(/border:\s*var\(--usage-hairline\)/u)
      expect(surface).toMatch(/border-radius:\s*var\(--usage-radius-frame\)/u)
      expect(surface).toMatch(/background:\s*var\(--usage-fill-frame\)/u)
      expect(surface).not.toMatch(/box-shadow:/u)
    }
  })

  it('floats the custom range picker so it never reflows the toolbar', () => {
    const dock = block(css, '.rangeDock')
    expect(dock).toMatch(/position:\s*relative/u)
    const popover = /\.customPopover\s*\{([^}]*)\}/u.exec(css.replace(/\/\*[\s\S]*?\*\//gu, ''))?.[1] ?? ''
    expect(popover).toMatch(/position:\s*absolute/u)
    expect(popover).toMatch(/top:\s*calc\(100% \+ 10px\)/u)
    expect(popover).toMatch(/width:\s*min\(340px,\s*calc\(100vw - 72px\)\)/u)
    expect(popover).toMatch(/max-width:\s*calc\(100vw - 72px\)/u)
    expect(popover).toMatch(/max-height:\s*calc\(100vh - 150px\)/u)
    expect(popover).toMatch(/overflow-y:\s*auto/u)
    // Fallback aligns with the Custom chip's right edge; the panel's layout
    // effect then centres the dialog under that chip within the toolbar box.
    expect(popover).toMatch(/left:\s*auto/u)
    expect(popover).toMatch(/right:\s*0/u)
    const panelSource = readFileSync(join(__dirname, '..', 'src', 'client', 'UsageStatsPanel.tsx'), 'utf8')
    expect(panelSource).toContain('triggerBox.left + triggerBox.width / 2 - popoverBox.width / 2')
    expect(panelSource).toContain('popover.style.left =')
    expect(panelSource).toContain('popover.style.right = \'auto\'')
  })

  it('rebuilds the custom picker as a calendar, not native date inputs', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//gu, '')
    const source = readFileSync(join(__dirname, '..', 'src', 'client', 'DateRangePicker.tsx'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//gu, '')
    expect(source).not.toMatch(/<input\b/u)
    expect(source).not.toMatch(/type=["']date["']/u)
    expect(source).toContain('role="dialog"')
    expect(source).toContain("aria-label={t('prevMonth')}")
    expect(source).toContain("aria-label={t('nextMonth')}")
    for (const retired of ['.customRange', '.dateInput', '.customSep']) {
      expect(bare.includes(retired), retired).toBe(false)
    }
    const weekdays = block(css, '.calendarWeekdays')
    expect(weekdays).toMatch(/grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/u)
    const grid = block(css, '.calendarGrid')
    expect(grid).toMatch(/grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/u)
    expect(grid).toMatch(/grid-auto-rows:\s*32px/u)
    const day = block(css, '.calendarDay')
    expect(day).toMatch(/height:\s*32px/u)
    expect(day).toMatch(/border-radius:\s*var\(--usage-radius-inner\)/u)
    expect(day).toMatch(/font-size:\s*12px/u)
  })

  it('paints calendar endpoints and interior days with the toolbar chip recipes', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//gu, '')
    const selected = /\.calendarDaySelected,\s*\.calendarDaySelected:hover:not\(:disabled\)\s*\{([^}]*)\}/u.exec(bare)?.[1] ?? ''
    expect(selected).toContain('background: var(--dsw-alias-state-business-tertiary)')
    expect(selected).toMatch(/color:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-business-primary\)\s*70%,\s*var\(--dsw-alias-label-primary\)\)/u)
    expect(selected).toContain('box-shadow: var(--usage-shadow-card)')
    expect(selected).toMatch(/font-weight:\s*600/u)
    const inRange = block(css, '.calendarDayInRange')
    expect(inRange).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-business-tertiary\)\s*50%,\s*transparent\)/u)
    const future = block(css, '.calendarDayFuture')
    expect(future).toContain('color: var(--dsw-alias-label-tertiary)')
    expect(future).toMatch(/opacity:\s*0\.38/u)
    const today = /\.calendarDayToday:not\(\.calendarDaySelected\)\s*\{([^}]*)\}/u.exec(bare)?.[1] ?? ''
    expect(today).toMatch(/font-weight:\s*600/u)
    expect(today).toContain('inset 0 0 0 1px')
  })

  it('gives hover details one structured title / metric / breakdown anatomy', () => {
    const tip = block(css, '.tip')
    // Portaled to document.body, outside `.panel`: it must re-pin its tokens.
    for (const token of [
      '--usage-radius-inner: var(--dsw-radius-sm)',
      '--usage-font-meta: 11px',
      '--usage-ink-value: var(--dsw-alias-label-primary)',
      '--usage-ink-label: var(--dsw-alias-label-secondary)',
      '--usage-ink-meta: var(--dsw-alias-label-tertiary)',
      '--usage-radius-swatch: 3px',
    ]) {
      expect(tip, token).toContain(token)
    }
    // Portal swatches need the chart/provider palette vars too, in both themes.
    expect(css).toMatch(/\.panel,\s*\.tip\s*\{[^}]*--dsw-chart-1:/u)
    expect(css).toMatch(/body\[data-ds-dark-theme\] \.panel,\s*body\[data-ds-dark-theme\] \.tip\s*\{[^}]*--dsw-chart-1:/u)
    expect(tip).toMatch(/max-width:\s*min\(300px,\s*calc\(100vw - 16px\)\)/u)
    expect(tip).toMatch(/padding:\s*9px 11px/u)
    expect(tip).toContain('font-variant-numeric: tabular-nums')
    const metric = block(css, '.tipMetric')
    expect(metric).toMatch(/display:\s*flex/u)
    expect(metric).toMatch(/justify-content:\s*space-between/u)
    expect(block(css, '.tipMetricLabel')).toContain('color: var(--usage-ink-label)')
    const value = block(css, '.tipMetricValue')
    expect(value).toMatch(/font-weight:\s*600/u)
    expect(value).toMatch(/text-align:\s*right/u)
    const row = block(css, '.tipRow')
    expect(row).toMatch(/display:\s*grid/u)
    expect(row).toMatch(/grid-template-columns:\s*8px minmax\(0,\s*1fr\) auto/u)
    expect(block(css, '.tipRowName')).toMatch(/overflow-wrap:\s*anywhere/u)
    expect(block(css, '.tipRowValue')).toMatch(/text-align:\s*right/u)
    expect(block(css, '.tipBreakdown')).toMatch(/border-top:\s*1px solid var\(--dsw-alias-border-l1\)/u)
    const body = block(css, '.tipText')
    expect(body).toMatch(/margin-top:\s*6px/u)
    expect(body).toContain('color: var(--usage-ink-value)')
    expect(body).toMatch(/overflow-wrap:\s*anywhere/u)
    expect(block(css, '.cardHead')).toContain('cursor: help')
    expect(block(css, '.cardDelta')).toContain('cursor: help')
  })
})

describe('toolbar action widths', () => {
  const css = readFileSync(SHEET, 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '')
  const TSX = readFileSync(join(__dirname, '..', 'src', 'client', 'UsageStatsPanel.tsx'), 'utf8')

  it('gives all four actions one shared chip geometry and width floor', () => {
    const item = /\.actions\s+\.actionItem\s*\{([^}]*)\}/u.exec(css)
    expect(item, '.actions .actionItem must carry the shared chip geometry').not.toBeNull()
    // 92px clears the widest label of any language at the sm button's 12px /
    // `0 10px` geometry (English `Rebuilding…`, measured at 91.4px in a real
    // browser), so no state change ever resizes the pair.
    expect(item?.[1]).toMatch(/min-width:\s*92px/u)
    expect(item?.[1]).toMatch(/border-radius:\s*var\(--usage-radius-inner\)/u)
    expect(item?.[1]).toMatch(/white-space:\s*nowrap/u)
    // Every right-side action opts into that shared chip class.
    expect((TSX.match(/css\.actionItem/gu) ?? []).length).toBe(4)
  })

  it('paints the right-hand track with the same recipe as the range picker', () => {
    const group = block(css, '.group')
    const actions = block(css, '.actions')
    for (const rule of [
      /gap:\s*2px/u,
      /padding:\s*3px/u,
      /border:\s*1px solid var\(--dsw-alias-border-l2\)/u,
      /border-radius:\s*var\(--usage-radius-frame\)/u,
      /background:\s*color-mix\(in srgb,\s*var\(--dsw-alias-bg-overlay\) 55%,\s*transparent\)/u,
    ]) {
      expect(group).toMatch(rule)
      expect(actions).toMatch(rule)
    }
  })

  it('gives auto refresh the selected range chip recipe when it is on', () => {
    const active = /\.actions\s+\.autoToggleOn,\s*\.actions\s+\.autoToggleOn:hover:not\(:disabled\)\s*\{([^}]*)\}/u.exec(css)?.[1] ?? ''
    expect(active).toContain('background: var(--dsw-alias-state-business-tertiary)')
    expect(active).toMatch(/color:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-business-primary\)\s*70%,\s*var\(--dsw-alias-label-primary\)\)/u)
    expect(active).toContain('box-shadow: var(--usage-shadow-card)')
    expect(active).toContain('font-weight: 500')
    expect(css).toMatch(/\.actions\s+\.autoToggleOn:hover:not\(:disabled\)\s*\{[^}]*background:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-business-tertiary\),\s*var\(--dsw-alias-state-business-primary\)\s*6%\)/u)
  })

  it('keeps armed rebuild on the same raised chip shape in destructive red', () => {
    const armed = /\.actions\s+\.rebuildArmed,\s*\.actions\s+\.rebuildArmed:hover:not\(:disabled\)\s*\{([^}]*)\}/u.exec(css)?.[1] ?? ''
    expect(armed).toContain('color: var(--dsw-alias-state-error-primary)')
    expect(armed).toContain('box-shadow: var(--usage-shadow-card)')
    expect(armed).toContain('font-weight: 500')
  })

  it('mirrors the range picker with a 2 × 2 action grid on phones', () => {
    expect(css).toMatch(/@media \(max-width: 460px\)\s*\{\s*\.actions\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/u)
  })

  it('keeps the trailing pair whole and right-aligned', () => {
    // The pair is one flex item of the wrapping toolbar, and the auto margin
    // lives on that item: siblings of the toolbar could wrap apart and strand
    // the rebuild button on a line of its own.
    const actions = block(css, '.actions')
    expect(actions).toMatch(/margin-left:\s*auto/u)
    expect(actions).toMatch(/flex-wrap:\s*nowrap/u)
  })
})
