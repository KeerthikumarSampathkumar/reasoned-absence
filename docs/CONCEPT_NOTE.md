# Reasoned Absence: Concept Note

**Keerthikumar Sampathkumar**
Independent Researcher, Chengalpattu, India · <deter07@gmail.com>
ORCID: [0009-0005-5615-015X](https://orcid.org/0009-0005-5615-015X)

Version 0.4 · 31 December 2026 · DOI (all versions): [10.5281/zenodo.25045018](https://doi.org/10.5281/zenodo.25045018)

Code and data: this repository · TypeScript library: [reasoned-absence on npm](https://www.npmjs.com/package/reasoned-absence) · PDF: [Reasoned-Absence-Concept-Note-v0.4.pdf](Reasoned-Absence-Concept-Note-v0.4.pdf)

## Abstract

Reasoned Absence replaces the single, anonymous null with absence that carries a **reason** (such as NotFound, Pending or Withheld) and an **origin**, and requires every reason to be handled. Handlers can be declared once at a boundary as data-only policies, and a boundary adapter turns plain nulls from unchecked code into explained absences.

The idea is implemented as a model-language prototype and as a TypeScript library with lint rules, published on npm. In the prototype, accepted programs never reached an unhandled absence in 81,312 randomised runs; in the library, the same held for 15,984 runs of programs accepted by the TypeScript compiler. In two studies of real, already-fixed bugs, TypeScript's strict mode caught none. Reasoned Absence caught 4 of 13 bugs from Hono, Excalidraw and Mermaid and, in a pre-registered second study, 4 of 14 fresh bugs from tRPC, TanStack Query, NestJS, tldraw and Zod; each time, 3 of its catches were missed by every other tool tested. A third, pre-registered study found that applying three of the lint rules to plain null and undefined adds nothing beyond typescript-eslint. All three studies were done by one person and need independent replication; a formal proof is also outstanding.

## The problem

Null dereference errors remain a leading cause of crashes because one value, null, stands for many different situations and carries no explanation. When a program uses it, the crash happens far from where the null was created, and the error says only that something was null.

Existing fixes reduce crashes but leave two gaps:

- **Nullable and optional types** (Kotlin, Swift, Rust, TypeScript strict mode, C# nullable references, Java annotations) record that a value *might* be missing, not *why*. Code must treat "user not found", "service unavailable" and "access denied" the same way.
- **Unchecked code is the main remaining source of crashes.** In Uber's production study of NullAway, 64% of the NPEs left after adoption came from unchecked third-party libraries, and 17% from deliberately suppressed warnings.

Per-use checks also add clutter: every use of a possibly-missing value needs its own check, which developers suppress when it becomes tedious.

## What null is used for

Tony Hoare added null to ALGOL W in 1965 as a cheap way to say "no object". It has since been used for nine distinct jobs, and any replacement must keep all of them. Reasoned Absence names each one:

| Reason | Meaning | Typical use today |
| --- | --- | --- |
| NotFound | Looked for it; it does not exist | Lookup that finds nothing |
| Pending | Will be set in a later, named phase | Late initialisation, dependency injection |
| NotApplicable | Legitimately has no value | Optional relationship (no manager, no middle name) |
| End | Structural terminator | End of a linked list, leaf of a tree |
| Unavailable | Exists elsewhere but could not be loaded | Network timeout, lazy loading |
| Withheld | Exists but is hidden | Permissions, privacy, redaction |
| Released | Was present; deliberately cleared | Closed resource, broken cycle |
| Failed | Producing it went wrong | Parse or conversion failure |
| Unknown | Came from unchecked code as a plain null | Legacy and third-party libraries |

## The concept

A value is either present or absent with a reason, and a checker refuses any program that could use an absent value without a handler for its reason. Six rules make this up.

1. **Types declare their reasons.** A function's return type lists which reasons it can produce, for example `User | absent(NotFound, Unavailable)`. A type with no reasons is always present.
2. **Every reason must be handled.** A use of a possibly-absent value must follow a check, or be covered by a policy for *each* possible reason. A `match` on a value must handle every reason it may have.
3. **Handlers can be declared once at a boundary.** A function or module states a policy per reason, and code inside it can then use values directly:

   ```
   policy for getProfile {
     NotFound      -> fail "404: user not found"
     Unavailable   -> propagate
     NotApplicable -> default "(none)"
   }
   ```

   The three actions are `default` (use a literal value), `propagate` (return the absence to the caller, allowed only if the return type declares that reason) and `fail` (stop with a stated message). A crash is never implicit.
4. **Absence carries its origin.** Each absent value records where it was created and why, and propagation extends that record. Errors report the cause, not just the place of the crash.
5. **A boundary adapter explains plain nulls.** A null returned by unchecked code becomes `absent(Unknown)` with the function name and call site, so checked code must handle it.
6. **Pending values are tied to phases.** A field declared `Pending until Startup` may only be used as present in later phases; the runtime also checks at each phase boundary that it was actually set.

The checker is a forward dataflow analysis, like a bytecode verifier, and runs in time roughly linear in program size.

## Security model

The mechanism is designed so that tampering with it is detectable and gains an attacker nothing. Only the small checker needs to be trusted.

| Threat | Defence |
| --- | --- |
| Forged or stale certificate claims unsafe code is safe | Certificates are hints only; the loader always re-runs the checker |
| Policy file used to deliver malicious behaviour | Policies are data only: three fixed actions with string literals, no code, file or network access, size limits |
| Tampered or backdoored checker release | Threshold signatures (for example 2 of 3 maintainers, Ed25519) over the exact payload and version |
| One maintainer key stolen | A single signature is never enough |
| Rollback to an older, flawed version | Versions must increase; signatures are bound to a version |
| Hostile code crafted to crash or stall the checker | Malformed input is rejected, never crashes; implementation limits bound the work |

Null safety is not malware detection: a malicious program can be perfectly null-safe. The model protects the mechanism itself and must sit alongside code signing, sandboxing and supply-chain scanning.

## Prior work and what is new

Each ingredient exists separately; the contribution is their combination, applied across languages.

| Existing work | What it does | Gap Reasoned Absence addresses |
| --- | --- | --- |
| Nullable / optional types (Kotlin, Swift, Rust, C#, TypeScript, JEP draft 8303099 for Java) | Mark values that may be missing | No reason, no origin, checks at every use |
| NullAway (Banerjee, Clapp and Sridharan, FSE 2019) | Fast, practical null checking for Java | Treats unchecked code optimistically, the source of 64% of remaining NPEs |
| WebAssembly non-nullable references | Checks nullness when code is loaded | One kind of null only |
| Codd's A-marks and I-marks (1990) | Two kinds of database null | Two kinds only; never adopted in SQL or in programming languages |
| Origin tracking (Bond et al., OOPSLA 2007) | Records where a null came from, about 4% overhead | Diagnostic only; does not prevent the crash |
| Algebraic effect handlers (Koka) | Scoped handlers for effects | General mechanism, not applied to absence reasons |
| Proof-carrying code, lightweight bytecode verification | Untrusted producer, trusted checker | Not applied to absence handling |

The claimed new parts are: a standard set of absence reasons shared across languages and data formats; exhaustive handling per reason; handlers declared once at a boundary as data-only policies; origin carried by default; a boundary adapter for unchecked code; and phase-bound Pending values.

## Results: model-language prototype

Accepted programs never reached an unhandled absence in any of 81,312 randomised runs or 720 example runs. The prototype is written in Python: a small model language, the checker, two interpreters (ordinary null semantics and Reasoned Absence semantics), policy validation and the security mechanisms. Full figures are in [RESULTS.md](../RESULTS.md).

| Test | Result |
| --- | --- |
| 19 example programs × 72 scenarios | All 19 verdicts as expected; 0 unhandled absences in accepted programs |
| Crashes avoided in accepted example programs | 228 runs that crash under ordinary null semantics became defaults, explained stops or propagated absences |
| Rejected example programs | 7 of 9 really crash under ordinary semantics; 1 hides a logic bug (missing users reported as "service busy" in 12 of 12 runs); 1 is a false alarm |
| 50,000 randomly generated programs | 6,776 accepted; 0 unhandled absences or interpreter errors in 81,312 runs |
| Planted-bug check of the test itself | With field reads left unchecked, the test caught violations in 570 of 1,019 wrongly accepted programs |
| Security tests | 23 of 23 pass |
| Checker speed | 0.033 ms per generated program; time grows linearly with program size |

Error messages become causes rather than symptoms. For a configuration value never set during startup, ordinary semantics report `NullPointerException at handle:1: 'c' is null`. Reasoned Absence reports `App.db was never set during Startup [absent(Pending) from new App at main:0]`, at the phase boundary before the value is used.

One boundary policy also cut code at the point of use: the same profile page took 17 statements and 3 inline checks with a check at every use, and 9 statements with no inline checks using a 3-rule policy.

Testing found and fixed two real flaws in the checker: malformed statements crashed it, and a hostile program with thousands of variables made it run for over 10 minutes. It now rejects malformed input and enforces implementation limits, refusing that program in 0.019 seconds. Writing the [formal core](FORMAL_CORE.md) later found three more flaws, all soundness bugs, in which an accepted program could reach an unhandled absence: loop analysis stopped after 25 passes even when unsettled; code after a field's phase could write it as Pending again; and Pending fields in nested or returned objects escaped the phase check. The randomised test never produced these programs. All three are fixed, with regression tests; the TypeScript library is not affected.

## TypeScript library

The concept is available as `reasoned-absence` on npm (version 0.6), built so that TypeScript's own type checker enforces most rules and lint rules cover the rest. Details are in [typescript/README.md](../typescript/README.md).

| Part | What it does |
| --- | --- |
| `Absent<Reason>` | A value absent for a stated reason, with its origin; a nominal type, so plain objects cannot pass as one |
| `match` | Fails to compile unless every possible reason has a handler |
| `withPolicy` | Data-only boundary policies; TypeScript rejects `use(x)` when a reason of `x` is not covered, and propagated reasons are added to the return type |
| `fromNullable`, `wrapUnchecked` | The boundary adapter for unchecked code |
| `encode`, `decode`, `lifecycle` | Reasons that survive JSON between services; run-time checks for values set in later phases |
| Lint rules | Calls to unchecked libraries and globals, casts that hide an absence, absent values in strings or in untyped fields, null-style checks that never detect an absence, and `catch` blocks that swallow policy signals |

The 19 prototype examples give the same verdicts in TypeScript, except that reading a value before its phase is caught at run time, since TypeScript cannot track phases. On 15,000 generated programs judged by the TypeScript compiler, the 1,332 accepted ones ran 15,984 times with no misbehaviour; with the checks deliberately disabled, the same test found 1,204 failures. All 134 library tests pass in version 0.6. Version 0.5 fixed the adapter weakness found in the fresh-bug study below, and version 0.6 added an experimental nullish mode, tested in the third study.

## Results: real bugs

On 13 real, already-fixed null and undefined bugs from Hono, Excalidraw and Mermaid, TypeScript's strict mode caught none; Reasoned Absence 0.3 caught 4, and 3 of those were missed by every other tool tested. Each bug was extracted as it was before its fix and checked by every tool, then converted to Reasoned Absence by conversion rules fixed in advance, with the developers' own `!` and `as` overrides kept ([method and per-bug evidence](../evaluation/real-bugs/RESULTS.md)).

| Tool | Bugs caught (of 13) |
| --- | --- |
| TypeScript strict | 0 |
| TypeScript strictest (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | 2, plus 1 partly |
| typescript-eslint `strictTypeChecked` | 1, plus 3 indirectly |
| Reasoned Absence 0.3 | 4 (2 enforced by types, 2 by the adapter convention) |
| All of the above together | 10 |

- **Caught only by Reasoned Absence:** a platform API typed as never null (Hono, Bun), an empty file treated as missing because of `if (content)` (Hono), and `navigator.userAgent` undefined outside browsers (Excalidraw).
- **Missed by all tools:** a cast that hid an absence, a wrong type in the project's own code, and a missing field inside incoming data.
- **Cost:** no false alarms; 0 to 18 lines changed per case; 6 existing `if (!x)` or `x?.` checks had to be rewritten because an absent value is an object and never fails them.

Version 0.4 added lint rules for casts, strings and null-style checks, designed from these results. On the same 13 bugs it catches 6 on its own and 11 with the other tools, but because the rules were designed from these bugs, that only confirms the fixes. Version 0.4 was therefore tested on fresh bugs.

### Fresh bugs (version 0.4)

The second study fixed its projects, selection rule, conversion rules and scoring in writing before any bug was looked at ([protocol and results](../evaluation/fresh-bugs/RESULTS.md)). Taking the newest qualifying fixes in order gave 14 bugs from tRPC, TanStack Query, NestJS, tldraw and Zod.

| Tool | Bugs caught (of 14) |
| --- | --- |
| TypeScript strict | 0 |
| TypeScript strictest | 2 |
| typescript-eslint `strictTypeChecked` | 1, plus 1 indirectly |
| Reasoned Absence 0.4 | 4 |
| All tools together | 6 |

- **Caught only by Reasoned Absence:** three bugs where `undefined` meant two things: a configuration value "not given" treated as "remove" (NestJS), missing previous options compared as if present, and a real `undefined` value treated as "no placeholder" (both TanStack Query).
- **Missed by all tools:** 7 of 14, mostly values typed as always present but missing at run time, values passing through `any` or `unknown`, and built-in lookups.
- **Strength of the catches:** one is clean; one depends on a clarification of how bug lines are marked, made before any scoring; one arises where a kept developer cast meets converted code; one is a forced change on the bug line, scored as in the first study. On the strictest reading, Reasoned Absence caught 1 of 14.
- **Weakness found:** values passing through `any` or `unknown` hid the absence in 3 of the missed bugs; in one of them the adapter was applied but returned `any`.

Across both studies, the consistent finding is that Reasoned Absence catches bugs where "missing" has more than one meaning, which nullable types cannot express.

### Nullish mode (version 0.6): a negative result

Version 0.6 added an opt-in nullish mode to three lint rules, so they also report plain `null` and `undefined` in code that has not adopted Reasoned Absence. Its plan, a pinned list of ten projects, acceptance tests and a decision rule were published before any code ([plan and results](../evaluation/nullish-scan/RESULTS.md)). The scan covered ky, ofetch, h3, zustand, immer, neverthrow, ts-pattern, superjson, remeda and radash: 51,500 lines of source.

| Rule (nullish mode) | Alarms | Not already reported by typescript-eslint | Real risks among those |
| --- | --- | --- | --- |
| `no-absent-cast` | 50 | 17 | 2 |
| `no-absent-in-string` | 4 | 0 | none to classify |
| `no-absent-in-unknown` | 22 | 15 | 0 |

- **Verdict:** no rule met the bar for adding value that was fixed in advance, as predicted. Nullish mode stays as an experimental migration aid, not a bug finder.
- **Existing coverage:** typescript-eslint's opt-in rule `no-unsafe-type-assertion` reports 49 of the 50 cast alarms, including both real risks.
- **The two real risks:** both are in zustand's devtools middleware and were reproduced, but the maintainers already knew of them and judged them acceptable for malformed development input, so no new report was filed.

This supports the finding of the two bug studies: the value of Reasoned Absence lies in absence that carries a reason, not in another check on plain null.

## Limitations

The results show the design works on generated programs and on a small set of real bugs; they do not yet show how well it works in general.

- **Not independently checked.** One person (with AI assistance) chose the real bugs, wrote the conversion rules, converted the code and reviewed the results. The second study fixed its rules in advance and converted each bug before marking where the bug was, but the converter still knew each fix's description. An independent conversion is needed before these numbers are relied on.
- **Small samples.** 27 bugs from 8 projects, and a scan of 10 libraries, show patterns, not rates.
- **Extracted code.** Each real bug was checked as an extracted function with its types, not inside the full project build.
- **Evidence, not proof.** Randomised testing cannot rule out cases the generator never produced, as the three soundness bugs found while writing the formal core showed. The formal core (definitions, soundness theorem and proof sketch) is written; a machine-checked proof is still needed.
- **What types cannot see.** A wrong type in a project's own code, values typed `any`, and missing fields inside incoming data are beyond Reasoned Absence, as they are beyond other type-based tools. Incoming data needs schema validation.
- **Adapter convention.** Values from outside the program must go through the adapter. The lint rule enforces this for listed modules and globals, but not for values handed in other ways.
- **`any` still hides some absence.** Version 0.5 fixed the case found in the fresh-bug study: the adapter no longer returns `any`, and a lint rule reports an absent value stored in an `unknown` or `any` field. Other values typed `any` can still hide an absence without an error.
- **Strength varies by language.** Only TypeScript is implemented. Guarantees would be strongest in statically typed languages, weaker in dynamic ones, and partial in C and C++.
- **Adoption cost.** Existing presence checks must be rewritten, and developers must learn the reasons and policies; whether that pays off in practice is untested.

## Next steps

The work is public, the TypeScript library is released, and two real-bug studies and a scan of ten libraries are done, the last two pre-registered. The next step is outside review: feedback from researchers in null safety and type systems, and someone other than the author repeating the real-bug conversions.

| Phase | Status |
| --- | --- |
| Protect and publish: GitHub repository, Zenodo DOI, Apache-2.0 licence | Done |
| TypeScript library: `reasoned-absence` on npm, lint rules, 15,000-program fuzz | Done |
| Real-bug checks: 27 bugs in two studies, then a 10-library scan; the last two pre-registered | Done |
| Outside review: expert feedback and an independent re-check of the bug results | **Now** |
| Formal proof: soundness of the verifier, checked in a proof assistant | Next |
| Java and the paper: comparison with NullAway, then a workshop paper | Later |

Outside review decides what comes next. If the idea holds up, the formal proof and a Java version compared against NullAway can run side by side, ideally with a collaborator, and lead to a workshop paper.

## Acknowledgements and use of AI tools

This work was developed with the assistance of Claude (Claude Opus 5.5, Anthropic), an AI assistant. Claude was used to refine the concept through discussion, search for prior work, write the Python prototype, the TypeScript library, its lint rules and their test suites, select and extract the real bugs, carry out the conversions and first review, run the experiments reported here, and draft this note. The author directed the work, chose the concept to pursue, reviewed the results and text, and takes full responsibility for the content.

All reported results can be reproduced by running the test suites in this repository.

## References

1. Banerjee, Clapp and Sridharan. [NullAway: Practical Type-Based Null Safety for Java](https://arxiv.org/pdf/1907.02127). FSE 2019.
2. Bond, Nethercote, Kent, Guyer and McKinley. [Tracking Bad Apples: Reporting the Origin of Null and Undefined Value Errors](https://dblp.dagstuhl.de/rec/conf/oopsla/BondNKGM07.html). OOPSLA 2007.
3. WebAssembly Community Group. [Typed Function References for WebAssembly](https://github.com/WebAssembly/spec/blob/wasm-3.0/proposals/function-references/Overview.md).
4. OpenJDK. [JEP draft 8303099: Null-Restricted and Nullable Types (Preview)](https://openjdk.org/jeps/8303099).
5. Codd. The Relational Model for Database Management, Version 2. Addison-Wesley, 1990. Summary: [Null (SQL)](https://en.wikipedia.org/wiki/Null_(SQL)).
6. Leijen. [Type Directed Compilation of Row-typed Algebraic Effects](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/08/algeff-tr-2016-1.pdf). Microsoft Research, 2016.
7. Necula. [Proof-Carrying Code: Design and Implementation](https://people.eecs.berkeley.edu/%7Enecula/Papers/marktoberdorf.pdf). 2002.
8. IBM Research. [Lightweight Bytecode Verification](https://research.ibm.com/publications/lightweight-bytecode-verification).
9. Leroy. [Java Bytecode Verification: Algorithms and Formalizations](https://www.irisa.fr/celtique/teaching/SOS/2021/Leroy-bytecode-verification-JAR.pdf).
10. Hubert. [A Non-Null Annotation Inferencer for Java Bytecode](https://ar5iv.arxiv.org/html/1007.3183). 2008.
11. [Formalisation and implementation of an algorithm for bytecode verification of @NonNull types](https://openresearch-repository.anu.edu.au/entities/publication/5985e395-2cb6-4fa5-9768-bb51e4ac6a2e/full). Australian National University.

---

This concept note is licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/). The code in this repository is licensed under the Apache License 2.0.
