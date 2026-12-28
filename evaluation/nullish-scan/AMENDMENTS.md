# Amendments to PLAN.md

`PLAN.md` is left exactly as published on 28 December 2026 (17:39 IST), so it still matches
`SHA256SUMS`. Changes and corrections made afterwards are recorded here, each with when it was made
and what it affected.

## Amendment 1: file filter (28 December 2026, after run A and B totals were seen, before any classification)

**Problem.** `PLAN.md` says tests are excluded. The filter used when pinning the projects excluded
names containing `.test.` and `.spec.`, but not remeda's type tests (`*.test-d.ts`, 156 files) or
property tests (`*.test-prop.ts`, 16 files). Those 172 files were scanned in the first run, and
they account for most of remeda's unresolved imports (vitest).

**Change.** The filter also excludes `.test-` and `.spec-`. This affects only remeda, whose scanned
files go from 400 to 228 and whose non-blank lines go from 41,733 to 18,945. Total scanned lines go
from about 74,000 to 51,500.

**Timing.** Made after seeing each run's alarm totals, but before any alarm was looked at or
classified. The change applies equally to both tools. The first run's output is kept as
`results/raw-original-filter.json`.

## Amendment 2: notices that are not reports (28 December 2026, before classification)

Several projects contain `eslint-disable` comments that name rules from plugins this scan doesn't
load (for example `unicorn/prevent-abbreviations`). ESLint then emits a "Definition for rule … was
not found" notice on those lines, under the plugin rule's name. These are not reports by either
tool. The analysis drops them (`notices_dropped` in `results/summary.json`), and it keeps only
`reasoned-absence/*` results from run A and `@typescript-eslint/*` results from run B. Without this,
a notice could wrongly count as typescript-eslint "covering" an alarm. With it, the coverage
figures were unchanged.

## Correction 1: a mistaken premise in PLAN.md (28 December 2026)

`PLAN.md` says typescript-eslint's `strictTypeChecked` preset includes `no-unsafe-type-assertion`.
**It doesn't**: in typescript-eslint 8.75.0 that rule is opt-in. The decision rule is unchanged.
"Covered" still means any `strictTypeChecked` report on the same line, as the plan defines it. The
"related rules" figure for casts is therefore 0. As a separate, clearly labelled extra check
(`harness/supplementary.mjs`), `no-unsafe-type-assertion` was run on its own. It is not part of the
pre-registered analysis.

## Note: dependency list

The plan's dependency list was taken from each project's top-level `package.json`. remeda keeps its
source in `packages/remeda`, which imports `type-fest`, and `type-fest` was not on the list. As the
plan specifies, those imports stay unresolved (67 after Amendment 1), become `any`, and are
reported. They affect both tools equally. No dependency was added after the run.
