# Fresh-bug evaluation of reasoned-absence 0.4.0: protocol

Written and committed **before any candidate bug was looked at**, so the selection, the
conversion rules and the scoring cannot be tuned to the results. Any change made after work
started is recorded as a numbered amendment at the end, with the reason and the point at which
it was made.

## Why this study exists

The phase 3 study (`evaluation/real-bugs/`) used 13 bugs, and the version 0.4 lint rules were
then designed from those same bugs. The 0.4 re-run on them (6 of 13) is therefore not
independent evidence. This study measures 0.4.0 on bugs it was never designed from.

## Version under test

`reasoned-absence` **0.4.0 as published on npm**, unchanged during the study. If a defect in the
library is found, it is reported here and is not fixed during the study.

## Projects

Five widely used TypeScript projects that were **not** used in phase 3 (Hono, Excalidraw and
Mermaid are excluded), chosen for being strict-mode TypeScript and actively maintained:

1. `vitejs/vite`
2. `trpc/trpc`
3. `TanStack/query`
4. `nestjs/nest`
5. `tldraw/tldraw`

If a project turns out not to use `strict` TypeScript in the relevant package, it is replaced by
the next project on this reserve list, in order: `colinhacks/zod`, `prisma/prisma`,
`withastro/astro`.

## Candidate search (fixed procedure)

For each project, in the order above:

1. Clone the repository with full history.
2. List non-merge commits since 2023-01-01, newest first, whose message matches (case
   insensitive) `undefined|null|cannot read|is not a function|TypeError|crash`.
3. Examine candidates **strictly in that order**, recording every candidate examined in
   `candidates.json` with the decision and the reason.
4. Stop a project after **3 included bugs** or **40 examined candidates**, whichever comes first.
5. Stop the whole study at **15 included bugs**.

This rule (take the newest qualifying commits, in order) is there so I cannot pick bugs that
suit the tool.

## Inclusion criteria

These are the same as phase 3. A commit qualifies only if all of these hold:

1. It fixes wrong behaviour caused by using a value that can be `null`, `undefined` or empty as
   if it were present: a crash, wrong output, or a lost error.
2. The buggy code is TypeScript (`.ts` or `.tsx`) and type-checked in the project at the time.
3. The fix is local: one or two functions.
4. It is not only a type-annotation change, so the bug reached code that ran.

Excluded, with the reason recorded:
- commits that only fix TypeScript compile errors;
- JavaScript files;
- test-only changes;
- logic errors that merely mention `undefined`;
- bugs that cannot be extracted into a self-contained file without changing what the code does.

## Extraction

The same rules as phase 3. `before.ts` holds the buggy function and the type declarations it
depends on, copied from the parent of the fix commit. Third-party and platform types are
reproduced as they are declared there, and unrelated code is removed. Anything simplified is
marked `// simplified`. The file must type-check with zero errors under `strict`, as the
original did; if it does not, the extraction is redone.

The bug line is marked `// BUG`, from the fix diff: it is the first line the fix changes or
guards.

## Tools compared (run on `before.ts`)

- **TS strict:** `tsc` with `strict: true`.
- **TS strictest:** additionally `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- **typescript-eslint strict:** the `strictTypeChecked` preset.

A tool **catches** a bug if it reports a problem on the `// BUG` line, or on the line where the
marked expression starts.

## Conversion to Reasoned Absence (`ra.ts`)

The phase 3 rules 1 to 7 apply unchanged (see `../real-bugs/METHOD.md`, including Amendment 1).
In short:

1. **Own lookups** return `T | Absent<"NotFound">`.
2. **Own optional data** becomes `T | Absent<"NotApplicable">`, or a more specific reason when
   the code says so.
3. **Outside data** (platform objects and globals, third-party results, incoming events and
   requests) passes through `fromNullable` / `wrapUnchecked` where it enters.
4. **Imported third-party modules** are modelled as `unchecked/<name>` imports.
5. **Built-in lookups** (array indexing, `Map.get`, `querySelector`) are left unchanged.
6. **Everything else is unchanged**, including the developers' `!`, `as` and truthiness checks.
   No fix is applied.
7. **Migration step.** An existing presence check that the compiler reports as no longer
   narrowing a converted value is replaced with `isAbsent` / `isPresent`, marked `// MIGRATION`.

**Partial blinding.** To limit the bias of knowing where the bug is:
- `ra.ts` is written **before** the `// BUG` marker is added to it.
- The converted file is committed, then the marker is added in a separate commit that changes
  nothing else.
- The author's working copy records the order as separate commits (listed in RESULTS.md).

The converter still knows the fix commit message, so this blinding is only partial.

## Reasoned Absence configuration (fixed)

`ra.ts` is checked with TS strict plus the `recommendedTypeChecked` config of
`reasoned-absence/eslint` 0.4.0, with `no-unchecked-import` set to:

- `modules: ["unchecked/*"]`
- `globals: ["navigator", "window", "document", "location", "localStorage", "sessionStorage", "process", "globalThis"]`

This globals list is fixed now and is not extended per case.

## Scoring

- **Caught (enforced):** an error at the bug line that follows from rules 1, 2, 4 or 7, or from a
  type-aware lint rule.
- **Caught (discipline):** an error at the bug line that follows only from rule 3, where the value
  is not covered by an import or listed global.
- **Missed:** no error at the bug line.
- **Other sites:** every other error in `ra.ts` is reviewed and classified as either a real risk
  (the value really can be absent there) or a false alarm (it cannot).
- **Cost:** lines changed between `before.ts` and `ra.ts`, and the number of migration sites.

## Primary outcome

The number of included bugs caught by reasoned-absence 0.4.0, split into enforced and
discipline catches, compared with each baseline tool and with all baseline tools combined. The
outcome also reports the false alarms.

All results are reported, whatever they are. A low catch rate is a valid result, not a reason
to change the protocol.

## Amendments

### Amendment 1 (made after extracting 11 of the 14 cases, before any tool was run or anything scored)

"The first line the fix changes or guards" gave odd bug lines when a fix inserts a guard, because
the first line after a guard is often harmless (for example a `typeof` test that works correctly
on `undefined`). The rule is clarified as: **the bug lines are the lines that use the missing
value in the way the fix prevents, among the lines the fix changes or guards.** Where a fix
changes several such lines, each is marked. Under this wording, N3's marker moves from the first
guarded `typeof` test to `new RegExp(fileType)`, and N2 marks both the guarded call and the
changed `value === undefined` test.

When this was decided, only the compile checks that the extraction and conversion rules require
had been run (`tsc` under `strict`). No ESLint run had been made and nothing had been scored. Those
checks had already shown a TypeScript error in Q1's converted file on the line that is Q1's bug
line; Q1's marker is not affected by this amendment.
