# Nullish mode for the lint rules: plan for a pre-registered scan

**Status:** plan only. This file, the acceptance tests and the pinned project list were written
before any nullish-mode code existed and before any project was scanned. Their SHA-256 hashes are
in [SHA256SUMS](SHA256SUMS). They are uploaded to GitHub on their own first, so that the public
history shows them before the code and the results. Any later change is an amendment at the end
of this file, with the reason and the time.

## 1. Why

Three of the type-aware lint rules (`no-absent-cast`, `no-absent-in-string`,
`no-absent-in-unknown`) fire only on the library's own `Absent` type. That is by design: they
protect code that has adopted Reasoned Absence. A spike on made-up code (25–28 December 2026)
confirmed that, on plain TypeScript with ordinary `undefined`, they report nothing. Three
snippets with the same bug patterns gave 0 reports, while a control file using `Absent` gave 2.
So, as shipped, they can't be run on a project that hasn't adopted the library.

**Question:** would an opt-in "nullish" mode, which also treats `null` and `undefined` as "may be
absent", find anything in real projects that typescript-eslint's strictest preset doesn't
already find?

**Expected answer, stated in advance:** probably very little. typescript-eslint already reports
`undefined` in template literals (`restrict-template-expressions`), nullable values in `+`
(`restrict-plus-operands`) and unsafe narrowing casts (`no-unsafe-type-assertion`). **"No added
value" is a valid and useful result.** This study doesn't test Reasoned Absence's core claim about
reasons, because plain `undefined` carries no reason. At best it tests whether the rules are
useful as a migration aid, one that shows where adopting the library would matter.

## 2. The mode under test (version 0.6.0)

- **New option:** `{ nullish: true }` on `no-absent-cast`, `no-absent-in-string` and
  `no-absent-in-unknown`. It is off by default, and nothing changes without it.
- **Definition of "may be absent" in nullish mode:** the value's type may be `Absent` (as
  before), **or** it is `null`, `undefined`, or a union containing either. The types `any`,
  `unknown` and `void` are not treated as nullish.
- **What each rule reports:** exactly as today, with that wider definition:
  - `no-absent-cast` reports `x as T` and `<T>x` where `x` may be absent and `T` cannot be;
  - `no-absent-in-string` reports such values in `+` with a string, in `+=` onto a string, and in
    untagged template literals;
  - `no-absent-in-unknown` reports such values assigned, declared or placed as object properties
    where the target type is `unknown` or `any`.
- **`no-presence-check-on-absent` gets no nullish mode.** On plain nullable values, `x ?? y` and
  `if (!x)` are the correct checks.
- **Acceptance tests:** [acceptance/eslint-nullish.test.ts](acceptance/eslint-nullish.test.ts).
  They are copied unchanged into the library's tests when the mode is implemented (checked by
  hash). Run against version 0.5.0 on 28 December 2026: 24 of 29 failed and 5 passed. The 5 that
  passed are the checks that default behaviour is unchanged.

## 3. Projects

There are ten TypeScript libraries, all using strict null checking, pinned to exact commits in
[projects.json](projects.json):

ky, ofetch, h3, zustand, immer, neverthrow, ts-pattern, superjson, remeda and radash.

- **How they were chosen:** widely used, small to medium libraries written in TypeScript, with
  few runtime dependencies (so their types can be installed reliably). None was used in the two
  bug studies. They were listed and pinned on 28 December 2026, before any of them was linted.
- **Size:** about 74,000 non-blank lines in all. remeda is about 42,000 of them, so results are
  also reported per project.
- **Files scanned:** each project's `.ts` and `.tsx` files under its source folder (as listed in
  `projects.json`), excluding tests, specs, `__tests__`, `.d.ts` files and benchmarks.
- **Replacement rule:** if a project can't be type-checked at all (for example, no file
  resolves), it is reported as excluded with the reason, and not replaced.

## 4. How the scan runs

- **Pinned tools:** typescript 5.9.3, eslint 10.16.0, typescript-eslint 8.75.0, and
  reasoned-absence 0.6.0 (the first version with the mode). These are the same versions as the
  fresh-bug study, apart from the library.
- **One fixed type-checking setup for every project**, instead of each project's own build
  configuration:
  - `strict: true`, target ES2022, module ESNext, `moduleResolution: Bundler`, `jsx: react-jsx`;
  - libraries ES2022, DOM and DOM.Iterable;
  - `@types/node` 26.6.12.
- **Dependencies:** the projects' runtime and peer dependencies whose types the source imports,
  pinned exactly:
  - `@types/react` 19.3.4 and `react` 19.3.1;
  - `immer` 11.2.26;
  - `use-sync-external-store` 1.7.0 and `@types/use-sync-external-store` 1.7.0;
  - `rou3` 1.0.0, `srvx` 1.0.11, `crossws` 0.4.17 and `ocache` 0.3.3;
  - `copy-anything` 4.1.5.

  Imports that still don't resolve become `any` and are reported (TypeScript error 2307) as a
  measure of data quality. They affect both tools equally.
- **Run A:** the three rules with `{ nullish: true }`.
- **Run B:** typescript-eslint `strictTypeChecked`, all rules, on the same files with the same
  setup.

## 5. Measures

1. **Alarms** per rule, per project and per 1,000 non-blank lines (run A).
2. **Covered or uncovered.** An alarm from run A is **covered** if run B reports anything on the
   same line. This is deliberately generous to typescript-eslint. Separately, the share covered
   by the closely related rules alone (`restrict-template-expressions`, `restrict-plus-operands`,
   `no-unsafe-type-assertion`) is reported.
3. **Hand classification of uncovered alarms:** for each rule, up to 30 uncovered alarms, drawn
   at random with seed `20261228` (or all of them, if there are fewer). Each is classified as one
   of:
   - **real risk:** the value can really be null or undefined at run time on some reachable path,
     and the code would then misbehave (wrong text, wrong value, crash later);
   - **intended:** it can be nullish, but the code deliberately allows it (for example, logging,
     or a field meant to hold "nothing");
   - **false alarm:** it can't actually be nullish there, for example because of an invariant the
     types don't express.

   Each classification is recorded with the code line and a one-line reason, so others can check
   it.

## 6. Decision rule (fixed now)

For each rule, nullish mode **adds value** only if all of these hold:
- at least 10 uncovered alarms across the ten projects;
- at least 30% of the classified sample are real risks;
- at least 5 real risks in the sample.

Otherwise, the verdict for that rule is **no added value**.

**What follows from the verdicts:**
- If no rule adds value, nullish mode stays in 0.6.0, documented as an **experimental migration
  aid** that shows where adopting the library would matter, **not** as a bug finder. The
  README and concept note say so.
- If a rule does add value, that rule's results are reported as evidence for that rule only. They
  are not evidence for Reasoned Absence's core idea of reasons.

**Predictions** (recorded so they can be checked, not used in the decision):
- `no-absent-cast` and `no-absent-in-string`: most alarms (70% or more) covered by
  typescript-eslint.
- `no-absent-in-unknown`: mostly uncovered, but mostly "intended", because storing `undefined` in
  an `unknown` field is often deliberate.

## 7. Limits, stated in advance

- **The classifier isn't independent.** The classification is done by the author's AI-assisted
  workflow, which also wrote this plan and knows the predictions. Recording each decision with its
  reason makes it checkable, but not blind.
- **The type-checking setup isn't each project's own.** Some types may differ from what the
  project sees, and unresolved imports become `any`.
- **Scanning current code isn't finding bugs.** A real risk is a judgement about possible
  behaviour, not a confirmed bug. No one is asked to fix anything.
- **Ten projects, mostly libraries.** The results may not carry over to applications.

## Amendments

*(none)*
