# Reasoned Absence: validation results

Date: 9 December 2026. Prototype, test programs and raw results are in this folder.
Re-run everything with `python3 tests/run_corpus.py`, `python3 tests/fuzz_soundness.py 50000`,
`python3 tests/fuzz_soundness.py --weakened` and `python3 tests/security_tests.py`.

## 1. Which concept to take forward

| Criterion | Verified Presence (load-time verifier) | Reasoned Absence (reasons + boundary policies) |
|---|---|---|
| Novelty | Low. WebAssembly already validates non-nullable references at load time; load-time `@NonNull` bytecode verification, tamper-proof verification certificates and non-null inference for legacy bytecode all exist | Medium. Kinds of null (Codd's A/I-marks), origin tracking (Bond et al. 2007) and scoped effect handlers exist separately; the combination does not appear to |
| Keeps null's purposes | Partly (absence is just "null or not") | Yes: each purpose is a named reason |
| Addresses the largest remaining cause of NPEs | No | Yes: boundary adapter for unchecked code (NullAway: 64% of remaining NPEs came from unchecked third-party libraries) |
| Adoption path | Needs runtime vendors | Library + checker per language, then standards |
| Security model | Strong (untrusted producer, trusted small checker) | Borrowed from Verified Presence |

**Decision:** take Reasoned Absence forward, using Verified Presence's "never trust the
certificate, always re-check" design as its security model. The claimed contribution is
narrowed to: (a) a standard set of absence reasons, (b) per-reason exhaustive handling,
(c) handlers declared once at a boundary, (d) origin carried with every absence,
(e) a boundary adapter that turns plain nulls from unchecked code into explained absences,
and (f) data-only policies that cannot carry code.

## 2. Example programs (19 programs x 72 scenarios)

All 19 verdicts matched expectations. Every job null is used for is covered: not found,
not yet set, not applicable, end of structure, unavailable, withheld, released, failure,
and legacy interop.

| Result | Value |
|---|---|
| Programs accepted / rejected | 10 / 9 |
| Runs of accepted programs with an unhandled absence | **0** |
| Runs of accepted programs that crash under ordinary null semantics | 228 (these became defaults, explained stops or propagated absences) |
| Rejected programs that really crash under ordinary null semantics | 7 of 9 |
| Rejected programs that do not crash | 2: P15 (a logic bug: missing users were reported as "service busy" in 12 of 12 such runs) and P17 (a false alarm, see limitations) |

Error messages, ordinary vs Reasoned Absence (P07, configuration never set during startup):

- Ordinary: `NullPointerException at handle:1: 'c' is null`
- Reasoned: `stopped at phase boundary before handle (Running): App.db was never set during Startup [absent(Pending) from new App at main:0]`

Annotation burden (P18a vs P18b, same profile page): checks at every use took 17 statements
and 3 inline checks; one boundary policy took 9 statements, 0 inline checks and 3 policy rules.

## 3. Randomised soundness test (50,000 generated programs)

| Result | Value |
|---|---|
| Programs accepted | 6,776 |
| Runs of accepted programs | 81,312 |
| Unhandled absences or interpreter errors in those runs | **0** |
| Ordinary-null crashes avoided in accepted programs | 14,179 runs |
| Rejected programs that crash under ordinary null semantics | 36,120 of 43,224 (84%) |
| Average verification time | 0.033 ms per program |

Sanity check of the test itself: with a bug deliberately planted in the verifier (field
reads unchecked), the same test found violations in 570 of 1,019 wrongly accepted programs.
So a zero result is meaningful, not a sign the test cannot detect problems.

Of the 7,104 rejected programs that never crashed: 2,544 had a non-exhaustive match,
1,561 returned an absence from a non-null return type, 687 propagated an undeclared reason,
370 used a default where it could not apply, and 5,045 had an unchecked use that no
scenario reached (some are untested paths, some are likely false alarms; this test cannot
tell them apart). Categories overlap.

## 4. Security tests: 23 of 23 pass

- Policy files: commands, module loading, objects as values, hidden extra keys, unknown
  reasons, oversized text and excessive rules are all rejected; a program carrying a
  malicious policy is rejected by the verifier.
- Certificates: code modified after certification, a forged certificate with a correct hash,
  and a certificate lying about a function's behaviour are all rejected, because the loader
  always re-runs the verifier.
- Signed releases (Ed25519, 2-of-3 maintainers): one stolen key, a backdoored release,
  attacker keys, a repeated signature, rollback to an older version and replay across
  versions are all rejected.
- Hostile input: 3,000 malformed programs never crash the verifier; verification time grows
  linearly (exponent 1.00 from 4,000 to 16,000 checks); an oversized hostile program is
  refused by size limits in 0.019 s.

**Two real flaws were found and fixed during testing:** (1) malformed statements crashed the
verifier (a denial-of-service risk); it now rejects them. (2) A program with thousands of
distinct variables and a branch after each one made verification quadratic and ran for over
10 minutes; the verifier now copies state only at branches and enforces implementation
limits, as WebAssembly validators do.

**Three more flaws, all soundness bugs, were found later by writing the formal core**
(December 2026; see `docs/FORMAL_CORE.md`). In each case an accepted program could reach an
unhandled absence:

1. **Loops.** The checker analysed a `while_present` loop for at most 25 passes and then accepted
   the program even if the analysis had not settled. An absence moving one variable further on
   each pass, through a chain of more than 25 copies, was missed. The checker now rejects a loop
   whose analysis does not settle within 64 passes.
2. **Writing a Pending field after its phase.** Past the phase that sets a Pending field, the
   checker treats the field as present, but it still allowed code to write `absent(Pending)`
   into it. It now rejects that write.
3. **Pending fields reached other ways.** The runtime's phase-boundary check looked only at the
   direct fields of a phased function's arguments, so a Pending field inside a nested object, or
   in an object returned by a call, was never checked. The runtime now also checks the field when
   it is read in a later phase, which turns a missing value into an explained stop.

The randomised test above never generated these programs, so its result (0 unhandled absences
in 81,312 runs) is an accurate record of that test. The conclusion that accepted programs never
reach an unhandled absence, however, did not hold for them. `tests/loop_fixpoint_test.py` and
`tests/phase_soundness_test.py` are the regression tests, and both run in CI. Re-running the
example programs, the security tests and the 50,000 random programs after the fixes gave the same
results apart from timings. The TypeScript library is not affected. TypeScript does its own loop
analysis (bug 1), and the library's `Lifecycle.get` already checks a Pending field each time it
is read, turning a missing value into an explained error (bugs 2 and 3). The prototype now
follows the same design.

## 5. Limitations

- This is a model language, not Java, Python or C#. The results show the design is
  internally consistent and sound on generated programs; they do not show it works on real
  codebases.
- The fuzz test is evidence, not proof. A paper needs a formal soundness proof.
- The analysis tracks each variable separately, so a check on a copy does not cover the
  original (P17). Real checkers handle simple aliasing.
- `Pending` uses a hybrid: the verifier checks phases statically, but whether startup
  actually set a field is checked at the phase boundary at run time.
- Default values are strings only in this prototype.
- Security tests cover the mechanism. They do not and cannot show the system is immune to
  all attacks, and null safety does not detect malware.

## 6. TypeScript library (versions 0.2 and 0.3, 10 December 2026)

A first TypeScript implementation is in `typescript/`. It uses TypeScript's own type checker
for most checks: absent values are a nominal `Absent<Reason>` type, `match` requires a handler
for every reason, and `withPolicy` refuses `use(x)` when the policy does not cover a reason of
`x`, naming the missing reason. Propagated reasons are added to the return type automatically.

| Test | Result |
| --- | --- |
| Example programs that must be rejected (9 ported, plus 1 extra) | All fail to compile at the marked line (`@ts-expect-error` check) |
| Example programs that must be accepted (10 ported, plus 1 extra) | Compile cleanly; 0 crashes in 72 scenarios each |
| Unit, security and lint-rule tests | 63 of 63 pass |
| Lint rules (version 0.3) | 24 rule tests pass; in a fresh project ESLint reports the direct unchecked call and the swallowing `catch`, and passes the wrapped call |
| 15,000 generated programs, judged by the TypeScript compiler | 1,332 accepted; 0 misbehaviours in 15,984 runs |
| Rejected generated programs that really misbehave when run | 7,803 of 13,668 (57%) |
| Planted-bug check (coverage and exhaustiveness disabled) | 1,204 misbehaving runs found among 490 wrongly accepted programs |
| TypeScript versions | 5.0, 5.4, 5.9 and 7.0 |
| Install from the packaged file into a fresh project | Works |

Differences from the Python prototype:

- **P06 (reading a value before its phase) is caught at run time, not compile time.** TypeScript
  cannot track lifecycle phases, so the `lifecycle` helper checks phases when they change and
  when a pending field is read.
- **P11 (unchecked library) is caught by the type checker only when the library is imported
  through `wrapUnchecked`.** A direct call to a library whose type definitions wrongly promise a
  value is accepted by TypeScript, which trusts the definitions. Since version 0.3 the lint rule
  `no-unchecked-import` reports such calls for the modules a project lists as unchecked. The rule
  reads syntax, not types, so a function passed between files is not traced.
- **`match` rejects handlers for reasons a value can never have** (2,309 such errors in the
  generated programs), which flags stale code but is stricter than the prototype.
- **Values typed `any` bypass all checks**, as with every TypeScript type-level technique.

## 7. Real bugs (phase 3, 10 December 2026)

13 real, already-fixed null and undefined bugs from Hono, Excalidraw and Mermaid were extracted
and checked with TypeScript, typescript-eslint and Reasoned Absence 0.3.0 (unchanged). Full
method, cases and per-case reasons: [evaluation/real-bugs](evaluation/real-bugs/RESULTS.md).

| Tool | Bugs caught (of 13) |
| --- | --- |
| TypeScript strict | 0 |
| TypeScript strictest (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | 2 + 1 partial |
| typescript-eslint `strictTypeChecked` | 1 + 3 indirect |
| Reasoned Absence (TypeScript strict + its lint rules) | 4, of which 3 were missed by every other tool |
| Reasoned Absence + TypeScript strictest | 6 + 1 partial |
| All of the above together | 10 |

Missed by everything: a cast that removes an absence (E1), a wrong type in the project's own
code (H2), and a missing nested field in incoming data (H4).

**Version 0.4** added type-aware lint rules for casts, strings and null-style checks, and a
`globals` option. Re-running the same 13 bugs, Reasoned Absence alone catches 6 (5 enforced)
and all tools together 11, with one new false alarm. Because the rules were designed from
these bugs, this re-run only confirms the fixes; a new set of bugs is needed to measure 0.4. No false alarms; 6 places where an
existing `if (!x)` or `x?.` check stopped detecting absence and had to be rewritten, all
reported by TypeScript. Main limitation: one person chose, converted and reviewed the bugs, so
an independent conversion is needed before publication.

## 8. Steps toward a paper

1. Formalise the core calculus and prove soundness in Coq or Lean.
2. Build a real implementation: a TypeScript checker (fastest) or a Kotlin/Java compiler
   plugin interoperating with JSpecify annotations.
3. Evaluate on real code: replay known NPE bugs (for example from Defects4J) and compare
   with NullAway on annotation burden, false alarms and build overhead.
4. Venues: OOPSLA, ECOOP or PLDI for the language design; ICSE or FSE for the empirical
   study. Standards contacts: the JSpecify group (Java nullness annotations), the
   WebAssembly Community Group, and the OpenSSF for the security model.

## Key prior work

- WebAssembly typed function references: non-nullable `ref`, `ref.as_non_null`, `br_on_null`, local initialisation tracking during validation.
- OpenJDK JEP draft 8303099: Null-Restricted and Nullable Types (Preview).
- Necula and Lee, Proof-Carrying Code; Rose, Lightweight Bytecode Verification (IBM Research); Leroy, Java bytecode verification survey.
- Hubert, A Non-Null Annotation Inferencer for Java Bytecode (2008); ANU thesis on bytecode verification of @NonNull types.
- Bond et al., Tracking Bad Apples: Reporting the Origin of Null and Undefined Value Errors, OOPSLA 2007.
- Codd, The Relational Model for Database Management, Version 2 (1990): A-marks and I-marks.
- Leijen, Koka and algebraic effect handlers; Xie et al., First-Class Names for Effect Handlers (OOPSLA 2022).
- Banerjee, Clapp and Sridharan, NullAway: Practical Type-Based Null Safety for Java (FSE 2019).
