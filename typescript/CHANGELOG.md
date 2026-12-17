# Changelog

## 0.5.0 (17 December 2026)

Fixes for the weakness found by the pre-registered fresh-bug study (see `evaluation/fresh-bugs`
in the repository). Not measured on those bugs, since they found the weakness.

- **Breaking (types only):** `fromNullable` and `wrapUnchecked` given a value typed `any` now
  return `UntypedAdapterResult` instead of `any`. Before, `NonNullable<any> | Absent` collapsed to
  `any` and the possible absence was lost. Pass a type argument to keep it:
  `fromNullable<Host>(meta, "meta")`. Run-time behaviour is unchanged.
- New exported types `Adapted<T>` and `UntypedAdapterResult`.
- New type-aware lint rule `no-absent-in-unknown`, in `recommendedTypeChecked`: reports a possibly
  absent value stored where the type is `unknown` or `any`.

## 0.4.0 (10 December 2026)

Improvements from the evaluation on 13 real bugs (see `evaluation/real-bugs` in the repository).

- New type-aware lint rules, in the new `recommendedTypeChecked` config:
  - `no-absent-cast`: reports casts that remove a possible `Absent` from a value's type.
  - `no-absent-in-string`: reports possibly absent values in string concatenation and templates.
  - `no-presence-check-on-absent`: reports `if (!x)`, `x?.`, `x ?? y`, `x || y` and `x == null`
    on values that may be `Absent`, which never detect it.
- `no-unchecked-import` has a new `globals` option for platform globals such as `navigator`.
- README: recommended companions (`noUncheckedIndexedAccess`, schema validation for incoming data).

## 0.3.0 (10 December 2026)

- Lint rules (`reasoned-absence/eslint`): `no-unchecked-import` and `no-catch-all-in-policy`.

## 0.2.0 (10 December 2026)

- First release: `Absent` values with a reason and origin, exhaustive `match`, boundary policies
  (`withPolicy`), the unchecked-code adapter (`fromNullable`, `wrapUnchecked`), JSON encoding and
  lifecycle phases.
