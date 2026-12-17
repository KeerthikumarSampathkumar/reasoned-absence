# Reasoned Absence: formal core

**Status:** definitions, the soundness theorem and a proof sketch, written on paper. **Not yet
mechanised.** This document is the starting point for a machine-checked proof, and an invitation
to collaborate on one (see section 8).

It formalises the model language of the Python prototype (`ra/ir.py`), its checker
(`ra/verifier.py`) and its Reasoned Absence semantics (`ra/runtime.py`). The TypeScript library is
a separate, approximate embedding; section 9 explains how the two relate.

Writing this document found **three soundness bugs** in the prototype, all now fixed (section 7).

---

## 1. The idea in one paragraph

A value is either present or `absent(r, o)`: absent for a reason `r` drawn from a fixed set, with
an origin `o`. Types record which reasons are possible. The checker tracks, at every program point,
which reasons each variable may be absent for, and it accepts a program only if:
- every use of a possibly absent value is guarded by a check or covered by the function's boundary
  policy, for every possible reason;
- every `match` is exhaustive;
- absent values only flow into places whose type allows their reason.

The theorem says that an accepted program never reaches an **unhandled absence**. It may still end
in an explained stop chosen by a policy, or not terminate.

## 2. Syntax

```
Reasons     ℛ = { NotFound, Pending, NotApplicable, End, Unavailable,
                  Withheld, Released, Failed, Unknown }            (finite)
Phases      Φ = φ₁ < φ₂ < … < φₙ                                    (totally ordered)

Base types  b ::= str | int | C                                    (C: class names)
Types       τ ::= b?K          with K ⊆ ℛ;  b?∅ is "always present"

Classes     C ↦ { f ↦ (b_f?K_f, u_f) }     u_f ∈ Φ ∪ {⊥}: the phase that sets f
                                            (u_f ≠ ⊥ implies Pending ∈ K_f)
Actions     a ::= default(s) | propagate | fail(m)     s, m: string literals
Policy      P : ℛ ⇀ a                                   (finite map; data only)
Functions   F = (x̄ : τ̄,  ret τ_r,  body S,  policy P_F,  phase φ_F,  legacy?,  native?)

Statements  s ::= x := c            constant           (b known from the literal)
                | x := absent_b(r)  absent value
                | x := y            copy
                | x := new C{f̄ = ȳ} construction (fields may be omitted)
                | x := y.f          field read          (uses y)
                | y.f := z          field write         (uses y)
                | x := len(y)       length              (uses y)
                | x := y + z        addition            (uses y, z)
                | x := g(ȳ)         call                (x may be omitted)
                | return y
                | if_present x then S₁ else S₂
                | match x { present: S_p;  r₁: S₁; …; rₖ: Sₖ;  [_: S_w] }
                | while_present x do S
            S ::= s₁; …; sₙ

Values      v ::= n | s | ℓ | absent(r, o)     ℓ: heap locations;  o: origin trace
```

Default values are string literals, so `default` can only stand in for a value whose type is
`str`. This is how the prototype keeps policies data-only.

## 3. Static semantics (the checker)

### 3.1 Environments and their order

An abstract state is a map `Γ : Var ⇀ Base × 𝒫(ℛ)`. We write `Γ(x) = (b, K)`, or `⊥` when no path
reaches the point (every path returned).

```
Γ ⊑ Γ'    iff  dom Γ' ⊆ dom Γ  and  ∀x ∈ dom Γ'. Γ(x) = (b, K), Γ'(x) = (b, K') with K ⊆ K'
Γ ⊔ Γ'    = { x ↦ (b, K ∪ K') | x ∈ dom Γ ∩ dom Γ' }        ⊥ ⊔ Γ = Γ ⊔ ⊥ = Γ
```

Join keeps only the variables defined on both paths and unions their reasons. For a fixed function
the lattice has finite height, because there are finitely many variables and reasons.

### 3.2 Phase-adjusted field reasons

In a function running in phase `φ`, a field set by an earlier phase counts as present:

```
K_φ(C, f) = K_f ∖ {Pending}   if u_f ≠ ⊥ and φ > u_f
            K_f                otherwise
```

### 3.3 Uses

A *use* of `y` is a dereference. It is checked against the enclosing function `F`'s policy `P`.
The flag `δ` says whether a string default could stand in at this use (true for `len` and `set`;
for a field read, true when the field's base type is `str`; false for `+`).

```
                 Γ(y) = (b, K)     ∀r ∈ K.  r ∈ dom P
                 ∀r ∈ K.  P(r) = default(_)  ⇒  δ
                 ∀r ∈ K.  P(r) = propagate   ⇒  r ∈ K_ret(F)
  (USE)     ─────────────────────────────────────────────────────────
                 Γ ⊢_F use_δ y  ⇝  Γ'

  where  Γ' = Γ[y ↦ (b, ∅)]   if no r ∈ K has a default action
         Γ' = Γ               otherwise
```

Narrowing to `∅` after the use is justified because every absent case left the function, through
`fail` or `propagate`.

### 3.4 Statements

`Γ ⊢_F s ⇒ Γ'` reads "in function `F`, from state `Γ`, statement `s` leads to `Γ'`". A sequence
threads the state through, and a state of `⊥` stays `⊥`. Let `φ = φ_F`. Fitting a reason set into a
type means `K ⊆ K_target`.

```
(CONST)    Γ ⊢ x := c  ⇒  Γ[x ↦ (b_c, ∅)]

(ABSENT)   Γ ⊢ x := absent_b(r)  ⇒  Γ[x ↦ (b, {r})]

(COPY)     Γ(y) = t    ⟹   Γ ⊢ x := y  ⇒  Γ[x ↦ t]

(NEW)      for each field f of C:
             if f is given as y_f:  Γ(y_f) = (b_f, K)  with  K ⊆ K_φ(C, f)
             if f is omitted:       K_φ(C, f) ∩ {Pending, NotApplicable} ≠ ∅
           ⟹   Γ ⊢ x := new C{…}  ⇒  Γ[x ↦ (C, ∅)]

(GET)      Γ(y) = (C, _)    Γ ⊢ use_{b_f = str} y ⇝ Γ'
           ⟹   Γ ⊢ x := y.f  ⇒  Γ'[x ↦ (b_f, K_φ(C, f))]

(SET)      Γ(y) = (C, _)    Γ ⊢ use_true y ⇝ Γ'    Γ(z) = (b_f, K)   K ⊆ K_φ(C, f)
           ⟹   Γ ⊢ y.f := z  ⇒  Γ'

(LEN)      Γ ⊢ use_true y ⇝ Γ'   ⟹   Γ ⊢ x := len(y)  ⇒  Γ'[x ↦ (int, ∅)]

(ADD)      Γ ⊢ use_false y ⇝ Γ₁    Γ₁ ⊢ use_false z ⇝ Γ₂
           ⟹   Γ ⊢ x := y + z  ⇒  Γ₂[x ↦ (int, ∅)]

(CALL)     g has parameters x̄ : b̄?K̄ and return b_r?K_r;   ∀i. Γ(yᵢ) = (bᵢ, Kᵢ')  with  Kᵢ' ⊆ Kᵢ
           ⟹   Γ ⊢ x := g(ȳ)  ⇒  Γ[x ↦ (b_r, K_r)]          if g is checked or native
                Γ ⊢ x := g(ȳ)  ⇒  Γ[x ↦ (b_r, {Unknown})]    if g is legacy (unchecked)

(RETURN)   Γ(y) = (b_r, K)   K ⊆ K_r(F)   ⟹   Γ ⊢ return y  ⇒  ⊥

(IF)       Γ(x) = (b, K)    Γ[x ↦ (b, ∅)] ⊢ S₁ ⇒ Γ₁    Γ ⊢ S₂ ⇒ Γ₂
           ⟹   Γ ⊢ if_present x then S₁ else S₂  ⇒  Γ₁ ⊔ Γ₂

(MATCH)    Γ(x) = (b, K)    a present branch exists
           K ⊆ {r₁, …, rₖ}   unless a wildcard branch exists
           Γ[x ↦ (b, ∅)]        ⊢ S_p ⇒ Γ_p
           Γ[x ↦ (b, {rᵢ})]     ⊢ Sᵢ ⇒ Γᵢ          (for each i)
           Γ[x ↦ (b, K ∖ {r̄})]  ⊢ S_w ⇒ Γ_w         (if present)
           ⟹   Γ ⊢ match x {…}  ⇒  Γ_p ⊔ Γ₁ ⊔ … ⊔ Γₖ ⊔ Γ_w

(WHILE)    Γ(x) = (b, _)    Γ* is the least Θ ⊒ Γ such that
               Θ[x ↦ (b, ∅)] ⊢ S ⇒ Θ'   and   Θ ⊔ Θ' = Θ
           ⟹   Γ ⊢ while_present x do S  ⇒  Γ*
```

**WHILE needs a true fixpoint.** `Γ*` exists, because the lattice has finite height and the body's
transfer is monotone. An implementation must compute it, or reject the program. Section 7, bug 1,
is what happened when it didn't.

### 3.5 Programs

A function `F` is well typed if its policy is valid and its body is typed from
`Γ₀ = { xᵢ ↦ (bᵢ, Kᵢ) }`, its parameters with their declared reasons. A program **verifies** if
every function that is neither native nor legacy is well typed. Native and legacy functions are
trusted to behave as section 6 assumes.

## 4. Dynamic semantics

A configuration is a local store `σ : Var ⇀ Value`, a heap `H : Loc ⇀ (C, Field ⇀ Value)` and the
running function `F`, which fixes the policy and the phase `φ = φ_F`. A statement sequence ends in
one of these outcomes:

```
Normal(σ', H')      continue
Ret(v, H')          the function returned v
Stop(m)             an explained stop: a policy's fail(m), or a phase check
Unhandled           a possibly absent value was used with no applicable handler
```

Divergence is modelled with fuel; running out of fuel is a separate outcome, `Timeout`.

**Uses at run time.** When `y` is used and `σ(y) = absent(r, o)`:
- if `P(r) = fail(m)`, the outcome is `Stop(m)`;
- if `P(r) = propagate`, it is `Ret(absent(r, o · F), H)`, with the origin extended;
- if `P(r) = default(s)` and `δ`, the string `s` stands in for the read or length;
- otherwise the outcome is **`Unhandled`**.

**Field read barrier.** After `x := y.f` reads a value `v` from `H(σ(y)).f`: if `v = absent(Pending, o)`,
`u_f ≠ ⊥` and `φ > u_f`, the outcome is `Stop("C.f was never set during u_f")`. This was added in
December 2026 (section 7, bug 3).

**Construction.** An omitted field is initialised to `absent(Pending, …)` if
`Pending ∈ K_φ(C, f)`, and otherwise to `absent(NotApplicable, …)`.

**Calls.**
- A checked function runs its body with its parameters bound. If the callee has a phase, the
  runtime may first check that its arguments' Pending fields from earlier phases were set, and stop
  if not. This is an early, friendlier message; safety no longer depends on it.
- A legacy function returns either a value of its base type or `null`, and the adapter turns `null`
  into `absent(Unknown, "g at ℓ")`.
- A native function is trusted to return a value of its declared type.

`if_present`, `match` and `while_present` branch on whether the value is present and, for `match`,
on its reason, choosing the specific branch, then the wildcard.

## 5. Invariants

The values a type allows: `⟦(b, K)⟧ = { present values of base b } ∪ { absent(r, o) | r ∈ K }`.

```
Store typing     σ ⊨ Γ    iff  Γ = ⊥, or ∀x ∈ dom Γ. x ∈ dom σ and σ(x) ∈ ⟦Γ(x)⟧
Heap typing      ⊨ H      iff  ∀ℓ ∈ dom H, H(ℓ) = (C, fs). ∀f. fs(f) ∈ ⟦(b_f, K_f)⟧
```

The heap invariant uses the **unadjusted** reasons `K_f`, not `K_φ`. Nothing guarantees that a
Pending field was really set before a later phase reads it. The static adjustment `K_φ` is only
justified because the read barrier stops the run whenever the difference matters. That missing link
between the static rule and the run-time behaviour is exactly where bugs 2 and 3 lived.

## 6. Soundness

**Assumptions.**
- (A1) Native functions return values in `⟦τ_r⟧` and keep the heap typed.
- (A2) Legacy functions return a value of their base type or `null`.
- (A3) The entry function is called with arguments in `⟦τ̄⟧` and a typed heap.
- (A4) Policies are valid. This is checked by `validate_policy`.

**Theorem (absence safety).** Let program `P` verify. Then for every run allowed by (A1)–(A4), and
any amount of fuel, the outcome is never `Unhandled`. More precisely, executing a well-typed
function `F` with arguments in its parameter types on a typed heap ends in one of:
- `Ret(v, H')` with `v ∈ ⟦τ_r(F)⟧` and `⊨ H'` (a propagated absence has a reason in `K_r(F)`);
- `Stop(m)`, an explained stop;
- `Timeout`.

**Corollary.** No run of an accepted program crashes on a missing value. A missing value is always
replaced by a policy default, returned as a declared absence, stopped with an explained message, or
handled by a check.

### Proof sketch

By induction on fuel, and within one function on the typing derivation, the proof shows: if
`Γ ⊢_F S ⇒ Γ'`, `σ ⊨ Γ` and `⊨ H`, then running `S` gives `Normal(σ', H')` with `σ' ⊨ Γ'` and `⊨ H'`;
or `Ret(v, H')` with `v ∈ ⟦τ_r(F)⟧` and `⊨ H'`; or `Stop`; or `Timeout`; and never `Unhandled`. The
cases:

- **Use lemma.** If `σ ⊨ Γ` and `Γ ⊢ use_δ y ⇝ Γ'`, then the run-time use either finds a present
  value (and `σ ⊨ Γ'`), or applies a policy action that exists for that reason by (USE): `fail`
  gives `Stop`; `propagate` gives `Ret` with a reason in `K_r`, which (USE) required; `default` is
  only reached when `δ` holds. If no reason has a default action, every absent case left the
  function, so narrowing to `∅` is sound.
- **Copy, constant, absent, length, addition.** Direct from the store-typing definition.
- **Read lemma.** `⊨ H` gives the read value `v ∈ ⟦(b_f, K_f)⟧`. If `v = absent(Pending, _)` and
  `Pending ∉ K_φ(C, f)`, then `φ > u_f` and the read barrier stops. Otherwise `v ∈ ⟦(b_f, K_φ(C, f))⟧`.
  A default can only stand in here when `b_f = str`, and a string literal is in `⟦(str, K)⟧`.
- **Write and construction lemma.** `K ⊆ K_φ(C, f) ⊆ K_f`, so writes keep `⊨ H`. Omitted fields are
  initialised to a reason in `K_φ(C, f) ⊆ K_f`.
- **Call lemma.** The arguments fit the parameters, so the callee starts in a typed state. By the
  induction hypothesis on fuel, it returns a value in `⟦b_r?K_r⟧` or stops. A legacy call returns a
  present value of the base type or `absent(Unknown)`, by (A2).
- **Join lemma.** If `σ ⊨ Γ₁` then `σ ⊨ Γ₁ ⊔ Γ₂`, because the reason sets only grow and the
  domain only shrinks. So whichever branch of `if_present` or `match` ran, the joined state holds.
- **Match lemma.** Exhaustiveness means some branch applies to every value in `⟦Γ(x)⟧`, and each
  branch's narrowed state describes exactly the values that reach it.
- **Loop lemma.** If `Γ*` is a fixpoint as in (WHILE), then by induction on the number of
  iterations, the store after any number of passes satisfies `σ ⊨ Γ*`. Each pass starts in
  `Γ*[x ↦ (b, ∅)]` (the guard tested present), ends in some `Θ'` with `Γ* ⊔ Θ' = Γ*`, and so
  satisfies `Γ*` again. On exit, `σ ⊨ Γ*`. **This step fails if `Γ*` is not a true fixpoint.**
- **Return.** (RETURN) requires `K ⊆ K_r`, so the returned value is in `⟦τ_r⟧`.

### What remains to make this a full proof

- **Write it all out.** The full set of cases, with the induction on fuel stated precisely,
  including the interaction between returns inside loops and the fixpoint state.
- **Origins.** The proof ignores origins. Stating that they record a faithful trail needs its own
  invariant.
- **Prove the checker computes this type system.** The theorem is about the rules above.
  Connecting them to `ra/verifier.py` needs a refinement proof, or a checker extracted from the
  proof assistant.
- **Fuel and limits.** Implementation limits only make the checker reject more programs, so they
  can't break soundness, but this should be stated formally.

## 7. Bugs found by writing this down

Writing out the loop, read and write lemmas exposed three places where the prototype did not match
the rules above. Each was confirmed with a program that the checker accepted and that then reached
an unhandled absence. Each is fixed, with a regression test that runs in CI.

| Bug | Rule it broke | What went wrong | Fix |
| --- | --- | --- | --- |
| 1 | WHILE | The checker stopped after 25 passes and accepted the loop even if unsettled. An absence moving one copy further per pass, through more than 25 copies, was missed. | Reject a loop whose analysis has not settled within 64 passes (`tests/loop_fixpoint_test.py`) |
| 2 | SET, NEW | Writes were checked against `K_f`, not `K_φ`, so a later phase could write `absent(Pending)` into a field that reads treat as present | Check writes and constructions against `K_φ` |
| 3 | Read lemma | `K_φ` was justified only by the runtime's phase-boundary check, which saw only the direct fields of a phased function's arguments, not nested or returned objects | Add the field read barrier (`tests/phase_soundness_test.py`) |

The randomised soundness test (50,000 programs) never produced any of these programs. It is
evidence, not proof, and this section shows why the proof matters.

## 8. Plan for a machine-checked proof

**Target.** Lean 4 or Coq (Rocq), whichever the collaborator prefers.

**Suggested stages:**
1. **Core without heap or phases:** variables, absent values, uses with policies, `if_present`,
   `match`, `while_present` and functions. This holds the use, join, match and loop lemmas, the
   heart of the result.
2. **Add the heap:** objects, field read and write, and heap typing.
3. **Add phases:** `K_φ` and the read barrier.
4. **Verify the checker:** prove that an executable checker, extracted from the proof assistant or
   proved equal to the rules, decides the type system. A verified checker could replace
   `ra/verifier.py` in the prototype.

**Rough size.** Some 2,000–4,000 lines of proof script. Expect a few weeks to a few months for
someone experienced with programming-language metatheory. Stage 1 alone is a good first milestone
and a natural workshop contribution.

**Who could help.** Researchers in type systems, semantics or verified compilers and static
analysers, and graduate students looking for a well-scoped mechanisation project.

## 9. Relation to the TypeScript library

The TypeScript library does not use this checker. It encodes reasons in TypeScript's own type
system: `Absent<R>` is a nominal class, `match` uses exhaustive handler objects, and `withPolicy`
checks coverage with intersection types. Its guarantees are therefore TypeScript's, which are known
to be unsound in places (`any`, casts, unchecked indexing, method parameter bivariance). The
library's lint rules close some of these gaps.

What carries over from this document is the **design**: the reasons, exhaustive handling, data-only
policies, the adapter and phase-bound Pending values. The library's `Lifecycle.get` already
implements the read barrier from section 4. A sound core for the design is the foundation that the
TypeScript library, and any future Java or Kotlin version, approximates.
