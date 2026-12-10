# Reasoned Absence: Concept Note

**Keerthikumar Sampathkumar**
Independent Researcher, Chengalpattu, India · <derer07@gmail.com>
ORCID: [0009-0005-5615-015X](https://orcid.org/0009-0005-5615-015X)

Version 0.1 · 9 December 2026 · DOI: [10.5281/zenodo.25045019](https://doi.org/10.5281/zenodo.25045019)

## Abstract

Reasoned Absence replaces the single, anonymous null with absence that carries a **reason** (such as NotFound, Pending or Withheld) and an **origin**, and requires every reason to be handled. Handlers can be declared once at a boundary as data-only policies, and a boundary adapter turns plain nulls from unchecked code into explained absences.

A prototype checker was tested on 19 example programs in 72 scenarios each and on 50,000 randomly generated programs. Accepted programs never reached an unhandled absence in 81,312 runs, and all 23 security tests passed. The results come from a small model language; a real-language implementation, a formal proof and a comparison with NullAway are the next steps.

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

## Prototype and results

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

Testing found and fixed two real flaws in the checker: malformed statements crashed it, and a hostile program with thousands of variables made it run for over 10 minutes. It now rejects malformed input and enforces implementation limits, refusing that program in 0.019 seconds.

## Limitations

The results show the design is consistent and sound on generated programs, not that it works on real codebases.

- **Model language only.** Nothing has yet been tested on Java, TypeScript, Python or any production code.
- **Evidence, not proof.** Randomised testing cannot rule out cases the generator never produced; a formal soundness proof is needed.
- **Conservative on aliasing.** Each variable is tracked separately, so a check on a copy does not cover the original. Real checkers handle simple aliasing.
- **Unclear false-alarm rate.** 5,045 rejected generated programs never crashed in the scenarios run; some are untested paths and some are likely false alarms.
- **Pending is partly a runtime check.** Phases are checked statically, but whether a field was actually set is checked at the phase boundary.
- **Strength varies by language.** Guarantees are strongest in statically typed languages, weaker in dynamic languages, and partial in C and C++, where casts and pointer arithmetic can bypass any checker.
- **Adoption cost is unmeasured.** Developers must learn the reasons and write policies; whether that pays off is untested.

## Next steps

Six phases, each with a gate to pass before the next:

1. **Protect and prepare** (weeks 1 to 2): patent decision, this concept note, open repository. *Gate: nothing goes public until the patent decision is made.*
2. **Expert feedback on novelty** (weeks 2 to 4): email 3 to 5 researchers; post on r/ProgrammingLanguages. *Gate: no prior work already covers the core idea.*
3. **TypeScript implementation** (weeks 4 to 12): runtime library, exhaustive match, lint rule, adapter. *Gate: acceptance tests pass; library installs from npm.*
4. **Test on real bugs** (weeks 12 to 16): 10 to 20 past bugs from open-source projects, one pilot. *Gate: catches bugs existing tools miss, at acceptable cost.*
5. **Public launch and short paper** (weeks 16 to 20): Show HN, developer communities, Onward! or ICSE new ideas. *Gate: a collaborator for the formal proof is found.*
6. **Proof, NullAway comparison, full paper** (months 5 to 12): Coq or Lean proof, Java plugin, Defects4J, OOPSLA or ICSE.

## Acknowledgements and use of AI tools

This work was developed with the assistance of Claude (Claude Opus 5.5, Anthropic), an AI assistant. Claude was used to refine the concept through discussion, search for prior work, write the Python prototype and its test suites, run the experiments reported here, and draft this note. The author directed the work, chose the concept to pursue, reviewed the results and text, and takes full responsibility for the content.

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
