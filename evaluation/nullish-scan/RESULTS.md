# Nullish-mode scan: results

**Verdict, by the rule fixed in [PLAN.md](PLAN.md) before the scan: nullish mode adds no value
beyond typescript-eslint for any of the three rules.** As the plan specifies, it stays in version
0.6.0 as an **experimental migration aid** (showing where adopting Reasoned Absence would matter),
not as a bug finder. This was the expected result, stated in advance.

## What was done

**Order of work, all on GitHub with timestamps:**
1. The plan, the pinned project list and 29 acceptance tests, at 17:39–17:41 IST on 28 December
   2026, before any code.
2. The code, released as 0.6.0 on npm with provenance.
3. This scan, run with the published 0.6.0.

**Projects.** Ten TypeScript libraries were scanned at pinned commits: ky, ofetch, h3, zustand,
immer, neverthrow, ts-pattern, superjson, remeda and radash. That is 51,500 non-blank lines of
source, excluding tests.

**Changes and corrections after publication:**
- Two amendments and one correction are recorded in [AMENDMENTS.md](AMENDMENTS.md), with timing.
- **Amendment 1:** a file filter that let remeda's 172 test files through.
- **Amendment 2:** ESLint notices that aren't reports.
- **Correction 1:** the plan wrongly assumed `no-unsafe-type-assertion` is part of
  `strictTypeChecked`.

**To reproduce:** `cd harness && npm ci && node scan.mjs && python3 analyze.py`.

## Results

| Rule (nullish mode) | Alarms | Per 1,000 lines | Same line as a typescript-eslint report | Uncovered | Real risks among the uncovered | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `no-absent-cast` | 50 | 0.97 | 33 (66%) | 17 | 2 of 17 (12%) | No added value |
| `no-absent-in-string` | 4 | 0.08 | 4 (100%) | 0 | none to classify | No added value |
| `no-absent-in-unknown` | 22 | 0.43 | 7 (32%) | 15 | 0 of 15 (0%) | No added value |

**The decision rule** gave "adds value" only with all of: at least 10 uncovered alarms, at least
30% real risks in the classified sample, and at least 5 real risks. No rule met it. Every
uncovered alarm was classified, because each rule had fewer than 30. Each classification, with the
code line and the reason, is in [results/classification.json](results/classification.json).

**The 32 classified alarms:**

| Rule | Real risk | Intended | False alarm |
| --- | --- | --- | --- |
| `no-absent-cast` | 2 | 6 | 9 |
| `no-absent-in-unknown` | 0 | 14 | 1 |

### The two real risks

Both are in zustand's devtools middleware (`src/middleware/devtools.ts`), on lines 455 and 458.
Both concern a `__setState` message from the browser devtools whose `state` is missing or `null`.

- **Line 455:** the code checks only that the message *has* a `state` key, then passes
  `action.state` to `setState`. Messages arrive as JSON, so `"state": null` is possible, and
  zustand's `setState` would then replace the whole store state with `null`.
- **Line 458:** with the `store` option set, nothing checks for `state` at all, so
  `Object.keys(action.state)` throws on such a message.

These were classified as judgements about possible behaviour on malformed developer-tool input.

**Update, 28 December 2026 (after the analysis): both reproduced.** With a fake Redux DevTools
extension sending the messages, zustand at the pinned commit `6fd8b39` (also the head of `main`
that day) behaves as classified:
- `{"type":"__setState","state":null}` turns the store state into `null`;
- with the `store` option set, `{"type":"__setState"}` throws `TypeError: Cannot convert undefined
  or null to object`.

The script and instructions are in [zustand-repro/](zustand-repro/). Both cases need a malformed
message typed into the devtools, so they affect development only.

**Update, 28 December 2026: already known to the maintainers, and judged acceptable. Not filed.**
Before filing, we searched zustand's tracker and found that:
- the line-458 case had already been reported on 18 November 2026, in zustand's Discussions
  (Bug report: "devtools throws on __setState without state when the store option is used");
- a fix was proposed as pull request
  [#3602](https://github.com/pmndrs/zustand/pull/3602);
- in review, the maintainer suggested checking only `!('state' in action)` and wrote that
  `{ state: null }` "will still throw, but wouldn't it be just reasonable?";
- the pull request was closed without merging on 22 November 2026, when its author deleted the
  branch.

So the maintainer has considered `"state": null` from the devtools and treats it as acceptable
for malformed development input. We did not file a new report. Our line-455 case (a silent
replacement with `null` rather than a throw) is a variant of the same input, so it falls under
the same judgement.

For honesty: these two "real risks" are reproducible, but they are **not new**, and the project
does not treat them as bugs worth fixing. The pre-registered classification above is unchanged,
but it should be read with this context.

## Extra check (not part of the pre-registered analysis)

typescript-eslint's **opt-in** rule `no-unsafe-type-assertion` reports **49 of the 50**
`no-absent-cast` alarms on the same line, **including both real risks**
(`harness/supplementary.mjs`, `results/supplementary-no-unsafe-type-assertion.json`). In nullish
mode, `no-absent-cast` is therefore almost a subset of a rule that already exists.

## Predictions made in advance

| Prediction | Outcome |
| --- | --- |
| `no-absent-cast` and `no-absent-in-string` mostly covered by typescript-eslint (70% or more) | Strings: 100%. Casts: 66% by the plan's same-line measure, just below; 98% by the opt-in `no-unsafe-type-assertion` |
| `no-absent-in-unknown` mostly uncovered, but mostly intended | 68% uncovered; 14 of 15 intended |
| Overall, little or no added value | Confirmed |

## What this means

- **For Reasoned Absence:** nothing changes. This scan didn't test the core idea, that absence
  carries a reason and is handled per reason, because plain `undefined` carries no reason. The
  three rules still do their job on code that uses `Absent`.
- **For nullish mode:** it stays in 0.6.0, documented as an experimental migration aid. Projects
  that want these checks on plain TypeScript should use typescript-eslint, especially
  `restrict-template-expressions` and the opt-in `no-unsafe-type-assertion`.
- **For the parked plan:** the question it asked is answered. Unless someone asks for a migration
  aid, no further work on nullish mode is planned.

## Limits

- **The classification isn't independent.** It was done by the author's AI-assisted workflow,
  which wrote the plan and the predictions. Every decision is recorded with its reason so others
  can check it.
- **One type-checking setup for all projects,** not each project's own. 75 imports stayed
  unresolved (67 of them remeda's `type-fest`) and became `any` for both tools.
- **Ten libraries, about 51,500 lines,** with no applications. Real risks are judgements, not
  confirmed bugs.
- **"Covered" means a typescript-eslint report on the same line.** That is generous to
  typescript-eslint, as the plan intended. The related-rules measure and the extra check show the
  overlap in more detail.
