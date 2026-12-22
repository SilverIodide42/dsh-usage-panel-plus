/**
 * Regression for the DSH 0.3.0-rc.4 renderer crash:
 * `useAnchoredPosition` is no longer exported by dsh-client-ui-primitives.
 * The stat-dialog seat must own its placement hook instead of importing it
 * from the host's internal primitives package.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('client platform externals compatibility', () => {
  it('stat-dialog does not import the removed useAnchoredPosition primitive', () => {
    const src = fs.readFileSync(path.join(root, 'src/client/stat-dialog.ts'), 'utf8')
    expect(src).not.toMatch(/import\s*\{[^}]*\buseAnchoredPosition\b[^}]*\}\s*from\s*['"]@deepseek-ai\/dsh-client-ui-primitives['"]/)
    expect(src).toMatch(/function useAnchoredPosition\(/)
    // Hook still provided by rc.4 and still used for outside-pointer dismissal.
    expect(src).toContain('useDismissOnOutsidePointer')
  })

  it.each(['client.js', 'client-registry.js'])('built %s never reads the removed primitives member', (file) => {
    const built = fs.readFileSync(path.join(root, 'lib', file), 'utf8')
    expect(built).not.toContain('_deepseek_ai_dsh_client_ui_primitives.useAnchoredPosition')
    expect(built).toContain('function useAnchoredPosition(options)')
  })
})
