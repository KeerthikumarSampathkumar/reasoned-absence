# Phase 3 method (fixed before any case was converted)

Version under test: **reasoned-absence 0.3.0 as published on npm**, unchanged during the study.

## Bug selection

A fixed commit qualifies if all of these hold:

1. It fixes wrong behaviour caused by using a value that can be `null`, `undefined` or empty
   as if it were present (a crash, wrong output, or a lost error).
2. The buggy code is TypeScript (`.ts` or `.tsx`) and type-checked in the project at the time.
3. The fix is local: one or two functions.
4. It is not only a type-annotation change (the bug reached code that ran).

Excluded with reason: commits that fixed TypeScript compile errors only (for example Mermaid
`c947c27e1`, `1af3eb1ec`), JavaScript files, logic errors that merely mention undefined.

## Extraction

`before.ts` holds the buggy function and the type declarations it depends on, copied from the
parent of the fix commit. Third-party and platform types are reproduced as declared there.
Unrelated code is removed; anything simplified is marked `// simplified`. The extracted code
must type-check with zero errors under the project-like `strict` settings, as the original did;
if it does not, the extraction is wrong and is redone.

## Tools compared (run on `before.ts`)

- **TS strict:** `tsc` with `strict: true` (the setting all three projects use).
- **TS strictest:** additionally `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- **typescript-eslint strict:** the `strictTypeChecked` preset (includes `no-non-null-assertion`,
  `no-unnecessary-condition`, `restrict-plus-operands`, `restrict-template-expressions`).

A tool **catches** a bug if it reports a problem on the line marked `// BUG` (or the line the
marked expression starts on).

## Conversion rules for Reasoned Absence (`ra.ts`)

1. **Own lookups.** Functions and methods in the case's own code that look something up and can
   miss return `T | Absent<"NotFound">` instead of `T | null | undefined`.
2. **Own optional data.** Optional fields and parameters of the case's own data types that mean
   "may legitimately be missing" become `T | Absent<"NotApplicable">`, or a more specific reason
   when the code says so (for example "not yet assigned" becomes `Pending`).
3. **Outside data (adapter discipline).** Values entering from outside the program (platform
   objects and globals, third-party results, incoming events and requests) pass through
   `fromNullable` / `wrapUnchecked` where they enter. Results that depend on this rule are
   scored separately, because the lint rule enforces it only for imported modules.
4. **Imported third-party modules** are modelled as imports from `unchecked/<name>` and listed
   in `no-unchecked-import`.
5. **Built-in lookups are left unchanged** (array indexing, `Map.get`, `querySelector`):
   version 0.3.0 has no wrapper for them, and TypeScript's `noUncheckedIndexedAccess` already
   covers indexing.
6. **Everything else is unchanged.** Developer overrides (`!`, `as`), truthiness checks and
   logic are kept exactly as written. No fix is applied.

`ra.ts` is checked with TS strict plus the reasoned-absence lint rules, and again with TS
strictest.

## Scoring for Reasoned Absence

- **Caught (enforced):** an error at the bug line that follows from rules 1, 2 or 4.
- **Caught (discipline):** an error at the bug line that follows only from rule 3.
- **Missed:** no error at the bug line.
- **Other sites:** every other error in `ra.ts` is reviewed and classified as a real risk
  (the value really can be absent there) or a false alarm (it cannot).
- **Lines changed:** lines differing between `before.ts` and `ra.ts`.

## Known bias

The converter knows where the bug is. Rules are applied to the whole extracted code, not just
the bug line, to limit this, but an independent conversion would be stronger.

## Amendment 1 (made after converting case H1, before scoring any case)

Converting H1 showed that existing presence checks stop working on converted values: an
`Absent` is an object, so `if (!x)` and `x === undefined` never detect it. TypeScript reports
the problem on the next use of `x`, but the error then hides the rest of the function.

7. **Migration step.** Where the compiler reports that an existing presence check no longer
   narrows a converted value, the check is replaced with `isAbsent(x)` / `isPresent(x)`, the
   smallest mechanical change. Each such line is marked `// MIGRATION` and counted as a
   migration site (a cost of adoption, not a bug found). Checks that TypeScript does not
   report are left unchanged and noted as a hazard: they would silently change behaviour.
