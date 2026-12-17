# Fresh-bug evaluation of reasoned-absence 0.4.0: results

The study followed the pre-registered protocol in [PROTOCOL.md](PROTOCOL.md), including
Amendment 1. Every candidate commit examined is listed in [candidates.json](candidates.json),
the per-case review is in [review.json](review.json), and the raw tool output is in
[results.json](results.json). To reproduce: `npm ci && node evaluate.mjs`. A second run after a
clean reinstall gave identical output.

## In short

On 14 fresh null and undefined bugs from 5 projects that played no part in designing version
0.4, **Reasoned Absence 0.4.0 caught 4**, against **0 for TypeScript strict**, **2 for TypeScript
strictest** and **1 for typescript-eslint**. **3 of the 4 were caught by no other tool.**

That is lower than the 6 of 13 measured on the bugs the 0.4 rules were designed from. It is
roughly the same as version 0.3 on those bugs (4 of 13). Half the fresh bugs (7 of 14) were
missed by every tool. Most of those involve values that the types say are always present, or
that pass through `any` or `unknown`.

## Bugs

| ID | Project | Commit | What went wrong |
| --- | --- | --- | --- |
| T1 | tRPC | `04cf0abc3` | A header set to `undefined` was sent as the text "undefined" |
| T2 | tRPC | `5708c6f42` | An event without an id overwrote the tracked `lastEventId` with `undefined` |
| T3 | tRPC | `8edb20ac7` | `JSON.stringify(undefined)` (typed as `string`) was written as "data: undefined" |
| Q1 | TanStack Query | `331f45a2d` | Missing previous options on construction were reported as "changed" |
| Q2 | TanStack Query | `6b849cff2` | A placeholder that `select` mapped to `undefined` was treated as no placeholder |
| Q3 | TanStack Query | `86e79571f` | A missing key read as `undefined` made different objects compare equal |
| N1 | NestJS | `c214393ad` | An `undefined` host in a list became a pattern that matched every host |
| N2 | NestJS | `c6c33f9b6` | A CSP directive set to `undefined` was treated like `null` (remove) |
| N3 | NestJS | `9ac0f1d40` | A missing file type became `new RegExp(undefined)`, which accepts every file |
| D1 | tldraw | `2cf23f0cd` | A timed-out scribble session was looked up by id and threw "not found" |
| D2 | tldraw | `6ba36a05c` | An empty points array was read at index -1 and then dereferenced |
| Z1 | Zod | `4fb18a3e` | Two error messages printed the literal text "undefined" |
| Z2 | Zod | `6fd04774` | A lazy value whose getter threw was later read as `undefined` |
| Z3 | Zod | `212b9417` | A getter called with no receiver read `this.safeParseAsync` on `undefined` |

**How the bugs were selected:**
- **Projects:** Vite was dropped before any of its bugs were extracted, because it doesn't use
  strict null checking. Zod, the first reserve project, replaced it, as the protocol requires.
- **Per-project quotas:** tldraw reached the 40-candidate limit with 2 bugs, and every other
  project gave 3.
- **Candidates examined:** 97 in the five projects used, plus 9 in Vite before it was dropped.

## Results

| Tool | Bugs caught (of 14) | Which |
| --- | --- | --- |
| TypeScript strict | 0 | |
| TypeScript strictest | 2 | D2, T2 |
| typescript-eslint `strictTypeChecked` | 1, plus 1 indirectly | Z1 (Z3 indirectly) |
| **Reasoned Absence 0.4.0** (strict + its lint rules) | **4** (all enforced, none by discipline) | N2, Q1, Q2, Z1 |
| Reasoned Absence 0.4.0 with TS strictest | 5 | D2, N2, Q1, Q2, Z1 |
| All baseline tools together | 3 | D2, T2, Z1 |
| All tools together | 6 | D2, N2, Q1, Q2, T2, Z1 |

- **Caught only by Reasoned Absence:**
  - N2: `undefined` ("not given") conflated with `null` ("remove").
  - Q1: missing previous options compared as if present.
  - Q2: a real `undefined` value conflated with "missing".

  All three are bugs where `undefined` was made to mean two things. Reasoned Absence separates
  those meanings, and its lint rule then flags the `=== undefined` test that can't tell them apart.
- **Missed by every tool:** D1, N1, N3, Q3, T1, T3, Z2, and Z3 apart from one indirect hit.
- **Cost:**
  - 0 false alarms.
  - 3 other sites flagged, all real risks (in Q2).
  - 5 migration sites.
  - 2–17 lines changed per case, counting the conversion's header comments.

### How firm each catch is

The 4 catches aren't equally strong, and the result should be read with that in mind:

| Case | Catch | Strength |
| --- | --- | --- |
| Q2 | Type-aware lint rule on the bug line | Clean |
| N2 | Type-aware lint rule on the changed `value === undefined` test | Depends on Amendment 1. Under the original bug-line wording, which marked only the guarded call, it would be missed. |
| Q1 | Compiler error on the bug line | Arises where the developer's kept `as … \| undefined` cast meets a converted parameter. It points at the right value, but in a fully converted codebase the cast might not exist. |
| Z1 | The compiler forced a change on the bug line (a migration) | Scored the same way as phase 3 scored H3. The mechanical migration keeps the bug; what counts is that the converted code forced attention onto exactly that line. |

On the strictest reading, counting only Q2, Reasoned Absence caught 1 of 14. On the protocol's
reading it caught 4.

## Why bugs were missed

| Pattern | Cases | What it means |
| --- | --- | --- |
| The value is typed as always present, but is missing at run time | N3, Z3, and part of N1 | No type-based tool can see these. The missing value comes from configuration or from how outside code calls in. |
| The missing value passes through `any` or `unknown` | T1, T3, N1 | **A weakness in 0.4.0** (see below). The adapter was applied in T3 and N1, but had no effect. |
| Built-in lookups (indexing, missing keys) | D2, Q3, Z1 (hy line) | Rule 5 leaves these unchanged. TS strictest covers indexing (D2) but not missing keys (Q3). |
| The lookup throws instead of returning nothing | D1 | Outside the conversion rules, which cover `null`/`undefined` returns only |
| Missing state held in a local variable | Z2 | Rule 2 covers fields and parameters only |
| Both sides of an assignment converted | T2 | Copying one Absent-capable field into another type-checks; only TS strictest caught it |

## Weakness found in the library (not fixed during the study)

`fromNullable` and `wrapUnchecked` return `NonNullable<T> | Absent<"Unknown">`. When `T` is `any`,
as for decorator metadata or `Object.fromEntries`, that type collapses to `any`, so the Absent
disappears from the types straight away. Similarly, an Absent stored in an `unknown` field (T3)
raises no error.

A future version could give `any` inputs the type `unknown | Absent<"Unknown">`, or add a lint
rule for adapter results that are `any`. The protocol forbids changing the library during the
study, so this is recorded here only.

## Comparison with the earlier studies

| Study | Bugs | Reasoned Absence | TS strict | All tools together | Caught only by Reasoned Absence |
| --- | --- | --- | --- | --- | --- |
| Phase 3, version 0.3 (rules fixed in advance) | 13 | 4 | 0 | 10 | 3 |
| Phase 3 re-run, version 0.4 (rules designed from these bugs) | 13 | 6 | 0 | 11 | not independent |
| **This study, version 0.4 (fresh bugs, pre-registered)** | **14** | **4** | **0** | **6** | **3** |

The fresh result is the honest one for version 0.4. The jump from 4 to 6 on the phase 3 bugs
mostly came from tuning to those bugs. The finding that holds up across both studies is that
Reasoned Absence catches bugs where "missing" has more than one meaning. In both studies it
caught 3 bugs that no other tool caught.

## Limitations

- **Not independent.** As in phase 3, one person with AI assistance selected, extracted, converted
  and reviewed the bugs.
  - The protocol was fixed in advance.
  - The converted files were committed before the bug markers were placed.
  - These steps were recorded as separate commits in the author's working copy (listed in
    *Order of work* below). The study was uploaded to GitHub in one go, so the public history
    doesn't show this order, and the protocol has no public timestamp from before the study.
  - The converter still knew each fix's commit message, so the blinding is only partial.
- **Small sample.** 14 bugs from 5 projects show patterns, not rates.
- **Amendment 1** was made after 11 of the 14 cases had been extracted, and it changed one
  outcome (N2), as stated above.
- **Extracted code.** Each bug was checked as an extracted function with its types, not inside the
  full project build, and the extractions simplify the surrounding code. Simplifications are
  marked `// simplified`.
- **The bug-line choice decides the scoring,** as in phase 3. A tool that flags a related line
  just above or below the bug line isn't credited.

## Order of work

The commits in the author's working copy, oldest first. They are not visible on GitHub,
because the study was uploaded in one go.

| Commit | Time (UTC) | Step |
| --- | --- | --- |
| `51092d0` | 2026-12-16 14:33:23 | pre-registered protocol |
| `7e753ed` | 2026-12-16 14:37:54 | candidate log (14 bugs selected) |
| `5c89092` | 2026-12-16 14:49:03 | extracted and converted cases (bug markers not yet placed in ra.ts) |
| `38c6c20` | 2026-12-16 14:49:11 | place bug markers in ra.ts (no other change) |
| `b496113` | 2026-12-16 14:51:10 | results, review and reproducible run |
