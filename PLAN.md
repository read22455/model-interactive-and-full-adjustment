# Shift Workbench — plan

## Goal and users
A live, adjustable roster workbench that turns the WorkerShift Excel spec (weekend = Fri/Sat,
Thursday its own category, blocked-weekend triples, Wednesday priority, gap spacing, fairness)
into an interactive web model. For schedulers and ops leads who tweak parameters dozens of
times a session and need to read the resulting roster at a glance.

"Working" means: open the preview, change a worker or a rule, and the month roster, per-worker
totals, fairness spread and warnings update in the same frame — with the change recorded and
reversible.

## Scope
In scope (this run): in-browser scheduling engine implementing the spec's core rules; live
calendar grid; parameter dock; per-worker metrics; constraint warnings; manual day override and
pinning; change history with undo/redo; saved presets; CSV/TSV export of the month.

Out of scope for now: the .xlsm/.bas deliverables, cross-month Year Summary, worker drag with
free-form text input, server persistence, accounts.

## Architecture
- **Vite + React + TypeScript** — static SPA, instant dev preview, no server needed.
- **Pure TS engine** (`src/lib/scheduler.ts`) — deterministic `solve(state)` returning
  assignments, per-worker stats, warnings. Seeded PRNG so every reroll is reproducible and
  history entries replay exactly.
- **State model** (`src/lib/model.ts`) — month settings + workers + pins + overrides.
  A `useWorkbench` hook keeps a snapshot history stack (undo/redo, labelled entries) and
  saves presets to `localStorage`.
- **UI** — CSS tokens from the "Live Workbench" direction (#F6F7F9 ground, #151A21 ink,
  #2F63E8 accent, radius 10), hand-written CSS, no UI library. Desktop: sticky dock + canvas;
  phone: an app shell (fixed top bar, scrolling content, bottom navigation with Roster / Team /
  Checks / Adjust tabs, bottom-sheet dock), installable as a PWA with manifest, maskable icons,
  offline service worker and Android back-button handling (sheet → tab → exit).
- **Storage** presets: `localStorage` key `shift-workbench.presets.v1`.

## Risks and assumptions
- The spec's optimizers (exact Wednesday ordering, global spacing optimum) are heuristics in
  the browser; warnings name every rule that could not be satisfied rather than failing silently.
- Assumes one month at a time and a 4–10 worker roster.
- Assumes the app runs with no backend; export is a downloaded CSV.

## Phase 1: Live workbench
Goal: a working, interactive roster model end to end in the preview.
- [x] Scaffold Vite + React + TS with the design tokens and shell
- [x] Scheduler engine: coverage, gap, fairness, weekend/Thursday quotas, fixed dates,
      blocked-weekend triples, Wednesday priority, spacing pass, pins and diagnostics
- [x] Parameter dock that re-solves live (workers, quotas, holidays, gap, seed)
- [x] Calendar with day detail, reassignment, pin/lock, worker focus highlight
- [x] Worker metrics table and warnings inspector with jump-to-day
- [x] History scrubber with undo/redo and named entries; saved presets; CSV export
- [x] Phone layout, keyboard focus, reduced motion, and an Android app shell
      (PWA manifest + icons, bottom navigation, sheets, hardware back button)

Acceptance: open the preview, change a worker or rule and see the roster, totals and warnings
update immediately; undo a change; save and reload a preset; export the month.

## Phase 2: Rule parity and stress test
Goal: match the Excel spec's guarantees across every month of a year.
- [x] Port a headless stress-test harness over all months with 4/6/8 workers and assert each rule
      (`scripts/stress.ts`, `npm run stress`: 182 rosters, 16 rules)
- [x] Tighten Wednesday post-pass and spacing optimizer to the spec's ordering
      (post-pass after fairness, twice with the spacing pass between; rule 3 always runs and
      picks the best-spread day; block Wednesday can no longer land on a holiday)
- [x] Explain every warning in plain language with the exact remedy
      (`Warning.remedy`, shown as "Fix:" in the rule-checks panel)

Acceptance: `npm run stress` runs a year of rosters and reports every rule checked.

## Phase 3: Year summary and handoff
Goal: the multi-month picture the Excel file was for.
- [x] Year view: every month's totals per worker, unrun months marked plainly
      (`src/lib/year.ts` + `YearView.tsx`: 12 month chips, per-month worker table, year totals,
      months that cannot solve show as "not run")
- [x] Copy-for-Excel export shaped like the Output sheet
      ("Copy year" = Year Summary TSV, "Copy <month>" = Output sheet TSV; shape asserted in `npm run stress`)
- [x] Printable summary
      (Print button + `@media print`: nav, dock, hero and history hidden, tables kept whole)

Acceptance: a year's rosters can be reviewed and copied into Excel without retyping.
