# Enhancements over upstream v0.3.4

This document describes what this repository changes relative to
[upstream `dsh-usage-statistics-panel@0.3.4`](https://github.com/HaoyueQin/dsh-usage-statistics-panel).
See [NOTICE.md](../NOTICE.md) for the fork and licensing statement.

All changes are covered by the test suite (`541 tests / 48 files`) and were
verified against a live DSH instance. A full quality-assurance report is in
[QA.md](QA.md) (that report predates the standalone rebrand, so its identifiers
refer to the upstream names).

## Standalone identity (new in 0.1.0)

Before 0.1.0 this tree shipped under the upstream package name and version.
For the standalone release every runtime identifier was renamed so the plugin
can coexist with upstream without a route or storage collision:

| | standalone 0.1.0 | upstream 0.3.4 |
|---|---|---|
| npm name | `dsh-usage-panel-plus` | `dsh-usage-statistics-panel` |
| version | `0.1.0` (first release of this project) | `0.3.4` |
| plugin / bundle id | `dsh-external/dsh-usage-panel-plus` | `dsh-external/dsh-usage-statistics-panel` |
| cordis fiber id | `usage-panel-plus` | `usage-stats` |
| web route prefix | `/usage-panel-plus/api` | `/usage/api` |
| storage domain / file | `usage_panel_plus` / `usage_panel_plus.json` | `usage_history` / `usage_history.json` |
| locale namespace | `usagePanelPlus` | `usageStats` |
| main panel id | `usage-panel-plus` | `usage-stats` |
| localStorage / CSS keys | `dsh-usage-panel-plus:*`, `data-dsh-usage-panel-plus-glass` | upstream-prefixed |

Because the storage domain is distinct, the standalone plugin builds its own
history from the local session logs on first enable; it does not read or
overwrite the upstream panel's data.

## Data model and host half

- **`sessions` and `session_meta` storage tables.** Every usage sample carries
  its session id and event time; titles are captured from `session/title`
  events. This adds a per-conversation dimension without touching the existing
  `days` / `hours` aggregates.
- **Independent cursors.** The session dimension has its own
  `sessionsBackfilledSessions` / `sessionsLiveFirstSeq` / `sessionsReady` / 
  `sessionsCoverage` cursor set, so an upgrade rescan cannot be skipped by an
  older day/hour cursor. Adding a table needs no storage-domain version bump;
  new global fields are optional.
- **Coverage version + self-healing rebuild.** `SESSION_COVERAGE_VERSION = 2`.
  A store written by older coverage rules is detected at boot and rebuilt via
  `resetSessionsForRebuild()` (session rows and cursors cleared, titles and
  day/hour history preserved), then replayed from the session logs.
- **`firstSeen` is the row's earliest sample** (not the last one), and
  **`unknownRequests` is session-scoped** so it matches the section that
  discloses it.
- **Per-model cache accounting.** `ModelTokenUsage` gains optional
  `cacheHit` / `cacheMiss`, folded per model in `aggregateSamples()`.
- **Incremental catch-up (`0.1.3`).** Boot does one history pass, then a
  5-minute tick re-runs it (`catchUpIntervalMs`, `0` disables the tick). Before
  that, a session created *after* the process started — a `headless` / `web`
  profile run, a CLI session, a second DSH instance — stayed invisible until
  the next restart, which is the traffic the panel used to miss. The storage
  backend documents a single writer per process and last-write-wins across
  processes (`@deepseek-ai/dsh-storage-json`), with no cross-process lock, so
  several profiles cannot share the domain: one instance folds the others'
  sessions from their logs instead.
- **Cross-process quiescence gate.** A session this process is not attached to
  is deferred while its log changed within `quietMs` (default 120 s): folding a
  half-written log would mark the session seen and strand every later event.
  Sessions live in this process are exempt — their replay is already bounded by
  the live cursor. The pass reports `pendingSessions` and `recordFailures` on
  `POST /usage-panel-plus/api/status`; an unmeasurable log is treated as quiet,
  so a single-instance install behaves exactly as before.
- **Per-row write serialization (`0.2.0`).** `recordInto()` chains every
  mutation of one store row through a per-key promise and creates a missing
  row with the sample already folded in. Before this, two concurrent live
  samples for the same brand-new day/model row could both see "missing", both
  `put` their seed, and both `update` — the second seed overwrote the first
  sample, losing it forever. `recordSessionTitle()` uses the same chain.
- **Chunk-safe request body (`0.2.0`).** `readJsonBody()` collects raw bytes and
  decodes once; a multi-byte UTF-8 character split across two network chunks
  no longer turns into U+FFFD.
- **Compaction token normalization (`0.2.0`).** `compactionSample()` routes its
  four buckets through the same finite/non-negative guard as `replaceSample()`,
  so a malformed summary usage cannot hand NaN to the store.

## API (`POST /usage-panel-plus/api/range`)

The response extends the upstream aggregate with:

| Field | Meaning |
|---|---|
| `sessionCount` | Exact number of distinct conversations with usage in the range |
| `sessions[]` | Ranked per-conversation rows with per-model split, hit/miss, first/last seen |
| `unknownRequests` | Requests that could not be attributed to a model |
| `previous` | Equal-length window immediately before `from`, for period-over-period badges |

`aggregateSamples()` keeps its original field set (`UsageStatsAggregate`);
session aggregation is a separate pure function `aggregateSessionRows()`, so
upstream day/hour behavior is unchanged.

## Range presets

`today`, `3`, `7`, `14`, `30`, `90`, **`all`**, and `custom`.

`all` starts at the earliest day present in the store (read via
`UsageStore.firstDay()`), not at a fixed offset from today. On an empty store
it collapses onto today. Custom ranges are validated for calendar validity,
ordering, and a 366-day cap.

## Client

- **Summary cards**: the "Sessions" card now shows the real session count
  (upstream showed completed turns), with the turn total as its subtitle.
  Period-over-period badges use arrows plus a percentage; when there is no
  previous window the badge renders nothing rather than prose.
- **Session usage section** at the bottom of the panel (the deepest
  drill-down: range → conversation → models inside it). Fixed-height internal
  scroller, per-row cache hit rate, expandable model breakdown, and a sticky
  disclosure when the host returns fewer rows than the exact count.
- **Model and provider sections**: no "Other" bucket — every model and every
  provider gets its own ranked row and its own ring segment. Palette hues wrap
  past the tenth (models) / fifth (provider) rank. Both lists scroll inside a
  capped viewport. Rows show their own cache hit rate as a compact
  glyph + percentage.
- **Toolbar**: compact range chips (`3d`, `7d`, … `All`), CSV export
  (summary / day / model / provider / session scopes, UTF-8 BOM + CRLF),
  60-second auto refresh that pauses while the page is hidden, two-press
  rebuild with Escape/blur/timer disarm.
- **Charts**: hit-rate curve, activity heatmap, stacked daily trend, and two
  donut rings remain hand-drawn SVG. A shared `--usage-*` scale in
  `src/client/UsageStatsPanel.module.css` keeps frame radii, row geometry,
  type tiers and ink consistent across every section.
- **Tooltips** are compact fixed-position portals with clamped placement and
  flip-above behavior.
- **DSH-native visual pass (`0.2.0`).** Frames, inner chips, bars and swatches
  now ride DSH's own radius scale (`--dsw-radius-md/sm/xs`); surfaces use
  `--dsw-alias-card-fill` with `--dsw-alias-bg-layer-1` wells for the scroll
  lists inside them. Summary cards gain an icon tile, sections become framed
  cards, the segmented range control sits on a tinted track with an elevated
  active chip, rows and preference lines get a hover wash, and the trend chart
  highlights the hovered column. The standalone page carries its own heading.
  The active-chip / armed-rebuild / auto-toggle state rules carry a
  higher-specificity qualifier because the host Button primitive's background
  rule is injected after the plugin sheet and used to win the cascade.
  The chart/heatmap dark palette is keyed off `body[data-ds-dark-theme]`
  (DSH's own theme marker) instead of `prefers-color-scheme`, which left the
  charts in the light palette when a dark theme was chosen manually.
- **Unmistakable active range chip (`0.2.1`).** The selected range now uses
  DSH's own soft accent-chip pair — `--dsw-alias-state-business-tertiary`
  fill with accent ink mixed 70% from `--dsw-alias-state-business-primary`
  and `--dsw-alias-label-primary` — instead of `--dsw-alias-bg-layer-1`:
  the old white pill nearly vanished on the pale track in light mode, and in
  dark mode it was darker than the track with an almost invisible shadow. A
  solid primary pill was legible but too loud for the quiet toolbar; the soft
  tint stays readable without shouting, deepens by 6% on hover, and keeps the
  plain ghost hover wash off the selected chip. Range labels no longer wrap;
  below 460px the one picker reflows as a 4 × 2 grid so all eight chips stay
  single-line at 390px without horizontal overflow.
- **Redesigned header + framed toolbar (`0.3.0`).** The standalone page's bare
  "back + title" line became a DSH-native header card: back crumb, a soft
  business-tinted brand tile, the title with a one-line subtitle, and a quiet
  "Local data only" scope pill on the right. The range/action toolbar sits in
  its own framed control bar, so the page opens with two calm surfaces instead
  of a floating row. The Plugins-page mount keeps no duplicate chrome.
- **Host route admission + `engines.dsh` floor (`0.3.0`).** `/usage-panel-plus/api`
  is registered with explicit `auth: 'required'`: the DSH WebServer requires a
  live authenticated Peer before the handler runs, and `engines.dsh: ">=0.2.3"`
  stops hosts without the route `auth` policy from loading the package. The
  plugin's Host/Origin trust fence remains as a second layer. Verified with an
  unauthenticated probe: `/usage-panel-plus/api/status` answers `401 unauthorized`
  without the DSH session cookie and `200` with it.
- **Unified top-bar cards + floating custom range (`0.3.1`).** The header card
  and the toolbar now share one surface recipe with the rest of the panel —
  `--usage-hairline` border, `--usage-radius-frame` radius and
  `--usage-fill-frame` fill; the header's heavier border, drop shadow and
  radial tint are gone, leaving the brand tile as its only accent. Choosing
  **Custom** no longer adds date inputs to the toolbar's flex row: they open in
  an absolutely positioned popover under the range picker (below the wrapped
  action row on phones), with the incomplete-pair hint inside it. The toolbar
  height, the right-side actions and every card below keep their exact
  positions — at 1440px the toolbar stays 58px tall and the first stat card
  stays at the same y; the 390px popover fits inside the viewport, sits below
  the action buttons and never overlaps them.
- **0.3.2 — reliability, interaction and export audit release (2026-12-22).**
  - **DSH 0.3.0-rc.4 compatibility**: the client self-owns a small
    `useAnchoredPosition` implementation so the removal of that export from
    `@deepseek-ai/dsh-client-ui-primitives` cannot break the session-stat pill
    or its dialog. `tests/client-platform-compat.spec.ts` guards the import.
  - **Top bar and date picker**: the standalone header/back row was removed in
    favour of a slim drag inset; actions share the range track as ghost chips
    (2 × 2 at ≤460px). The custom range is now a floating Monday-first month
    calendar with start/end selection (reverse clicks flip), 366-day limit,
    focus return, roving tabindex, arrow/Home/End/month navigation, host-clock
    "today" and an empty draft when "All" exceeds the limit instead of silently
    offering the last 30 days.
  - **Hover details**: all chart and top-bar tooltips share one structured
    layout (title / aligned metrics / colour-swatched breakdown), are rewritten
    in en / zh / zh-TW, and the portal palette now resolves chart/provider
    swatch colours and radius. One tooltip is visible page-wide; hover and
    keyboard focus are held independently with `aria-describedby` on focusable
    card headings/badges. Oversized tips are capped to the panel∩viewport
    height and become internally scrollable with a hover bridge.
  - **Audit hardening**: CSV formula-prefix neutralisation; CSV explicitly
    declares `granularity`, date-only `day`, `hour` and full `bucket` for
    hourly exports, formats `lastSeen` in the host timezone, and discloses the
    200-row session cap with `sessionsReturned/sessionsTotal/
    sessionsTruncated` plus a `notice` row. Client TTL cache rejects stale
    out-of-order writes; `/range` validates envelope types (400); `POST /api/meta`
    supplies the host clock and custom future dates are rejected; trust fence
    compares explicit `:443` correctly; backfill concurrency is normalized;
    startup history cycles catch rejections and honour disposal.
  - **Data consistency**: backfill applies each session as a staged batch with
    a write-ahead journal, rollback on row-write failure and crash recovery;
    reset, live records, cursor marks and titles share one FIFO write barrier
    with synchronous wipe-time watermark capture and atomic seen/frontier
    commits; already-seen quiet external logs are tail-folded via persisted
    event frontiers (including legacy seen-without-frontier reconciliation),
    with a per-store scan lock across HMR reloads and single-flight
    boot/catch-up cycles.
  - **Verification**: `tsc --noEmit` 0; **541 tests / 48 files**; live design
    verification **58/58** plus a 7-check tall-tooltip/hourly-CSV probe.
- **Performance**: `tsdown` resolves dependencies via `module` before `main`,
  so lucide-react tree-shakes from ~1500 icons to the nine actually imported
  (`client.js` 750 KB → ~207 KB). `colorForModel` uses a memoized Map, heavy
  sections mount lazily via `IntersectionObserver`, and range reads have a
  20-second TTL cache (explicit refresh / auto refresh / rebuild bypass it).

## Known design boundaries (not bugs)

1. **A session that is live at boot is skipped by the rescan** when no reliable
   seq boundary exists. It is deliberately **not** marked seen, so a later pass
   replays it from scratch and the gap self-heals — no restart needed since the
   catch-up tick exists.
2. **The catch-up tick only reaches sessions whose logs persist.** A call the
   provider billed that never produced a session event (a request aborted before
   any usage frame, a title call made while the plugin was not running) is
   invisible to the collector, as is traffic that bypasses DSH entirely. The
   panel is a meter of *this host's DSH usage*, not of the provider account.
3. **Only one DSH process may own the store.** The storage backend has no
   cross-process lock, so a second instrumented profile would overwrite this
   one's document; that is why the design folds other processes' sessions from
   their logs instead of instrumenting every profile.
4. **The session dimension only covers conversations whose logs still exist.**
   `sessionCount` is therefore systematically lower than the true historical
   session count. Tokens from deleted sessions still count in day/hour totals
   but cannot be attributed to a conversation. The UI discloses this.
5. **The trend chart caps its visible window at 180 days.** Beyond that the
   chart shows the latest 180 days with an explicit note, while the cards and
   lists still cover the full selected range.

## Verification

- `pnpm install --frozen-lockfile` (with `unrun` pinned as a devDependency;
  `prepare` was removed so an install does not trigger a build on Node 20)
- `pnpm typecheck` → 0 errors (`strict` + `noUncheckedIndexedAccess`)
- `pnpm test` → 541 tests / 48 files
- Build reproduces `lib/index.js`, `lib/client.js`, `lib/client-registry.js`
- Live API probes across all presets; independent store-vs-API reconciliation
  reports zero difference on totals, models, and daily buckets
- `served-bundle-check` proves the GUI serves the built client bundle

See [QA.md](QA.md) for the full report, including two open low/medium issues.
