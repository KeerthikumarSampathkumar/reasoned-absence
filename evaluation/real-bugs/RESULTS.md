# Phase 3: Reasoned Absence on real bugs

Date: 10 December 2026. Version tested: **reasoned-absence 0.3.0 from npm**, unchanged during
the study. Method fixed in advance: [METHOD.md](METHOD.md) (one amendment, made before any case
was scored). Per-case verdicts and reasons: [review.json](review.json). Raw tool output:
[results.json](results.json). Re-run with `npm install && node evaluate.mjs`.

## Headline

On 13 real, already-fixed null and undefined bugs from three widely used TypeScript projects,
**TypeScript's default strict mode caught none**. Reasoned Absence caught **4** on its own, and
**3 of those were missed by every existing tool tested**. Used together with TypeScript's
strictest options and typescript-eslint, the tools catch 10 of the 13. Three bugs were missed
by everything, and two of those point to concrete improvements.

## The bugs

| Id | Project | What went wrong | Kind of absence |
| --- | --- | --- | --- |
| [H1](https://github.com/honojs/hono/commit/7d6d04ea) | Hono | Bun's `requestIP()` returned null, typed as never null | Wrongly typed platform API |
| [H2](https://github.com/honojs/hono/commit/d6c0b0de) | Hono | Cookie values typed as strings were undefined; sent "undefined" | Wrong type in the project's own code |
| [H3](https://github.com/honojs/hono/commit/03a9416a) | Hono | `if (content)` treated an empty file as not found | Empty value confused with absent |
| [H4](https://github.com/honojs/hono/commit/7ebf8544) | Hono | Lambda event without `requestContext` crashed | Missing field in incoming data |
| [H5](https://github.com/honojs/hono/commit/6cadf753) | Hono | Non-Lambda@Edge event crashed on `Records[0]` | Missing field and array index |
| [E1](https://github.com/excalidraw/excalidraw/commit/e940aeb1) | Excalidraw | Lookup result cast `as TextElement`, then destructured | Own lookup hidden by a cast |
| [E2](https://github.com/excalidraw/excalidraw/commit/539505af) | Excalidraw | Resize used `!` on scene and container lookups | Own lookup hidden by `!` |
| [E3](https://github.com/excalidraw/excalidraw/commit/f1ae37c8) | Excalidraw | `points[index]` past the end of the array | Array index |
| [E4](https://github.com/excalidraw/excalidraw/commit/3d56ceb7) | Excalidraw | `querySelector(...)!` returned null in the colour picker | DOM lookup hidden by `!` |
| [E5](https://github.com/excalidraw/excalidraw/commit/4d5f00ff) | Excalidraw | Dropping text left `files[0]` undefined | Empty list from a platform event |
| [E6](https://github.com/excalidraw/excalidraw/commit/90ec2739) | Excalidraw | `navigator.userAgent` undefined in some environments | Platform global typed as present |
| [M1](https://github.com/mermaid-js/mermaid/commit/6fe6cf71c) | Mermaid | Not-yet-assigned `domId` produced "undefined-background" | Pending value used in a string |
| [M2](https://github.com/mermaid-js/mermaid/commit/8b3057f27) | Mermaid | Missing entry in a table typed `any` | Lookup in an `any` table |

## Results

| Id | TS strict | TS strictest | typescript-eslint strict | Reasoned Absence | RA + TS strictest |
| --- | --- | --- | --- | --- | --- |
| H1 | - | - | - | **caught** (adapter) | **caught** (adapter) |
| H2 | - | - | - | - | - |
| H3 | - | - | - | **caught** | **caught** |
| H4 | - | - | - | - | - |
| H5 | - | partial | - | - | partial |
| E1 | - | - | - | - | - |
| E2 | - | - | indirect | **caught** | **caught** |
| E3 | - | caught | - | - | caught |
| E4 | - | - | indirect | - | - |
| E5 | - | caught | - | - | caught |
| E6 | - | - | - | **caught** (adapter) | **caught** (adapter) |
| M1 | - | - | caught | - | - |
| M2 | - | - | indirect | - | - |
| **Total** | **0** | **2 + 1 partial** | **1 + 3 indirect** | **4** | **6 + 1 partial** |

"Adapter" means the bug is caught only if outside data is routed through `fromNullable`, which
the lint rule enforces for imported modules but not for these two cases (a platform object and
a global). "Indirect" means the rule flagged the right line for a related reason: two are
typescript-eslint's ban on every `!`, which many teams switch off, and one is a warning about an
unchecked `any`. Three further typescript-eslint reports on bug lines were unrelated and are
counted as missed.

### Caught only by Reasoned Absence

- **H1, Bun `requestIP()`:** the platform's own type promised a value. Routed through the
  adapter, the null becomes `Absent<"Unknown">` and every field read is refused.
- **H3, empty file served as missing:** once the lookup returns `Absent<"NotFound">`,
  TypeScript refuses the truthiness check's result until it is replaced by `isPresent`, which
  treats `""` as present. The rewrite removes the bug, although a developer could still keep it
  by writing `content && isPresent(content)`.
- **E6, `navigator.userAgent`:** a platform global typed as present.

E2 is also caught directly by Reasoned Absence: `!` cannot remove an `Absent`, so both crash
sites stay errors even with the developer's overrides kept. Existing tools flag it only by
banning `!` everywhere.

### Missed by every tool

- **E1, a cast:** `as ExcalidrawTextElement` removes an `Absent` just as it removed `null`.
- **H2, a wrong type:** the project's own type said the values were always strings. No
  type-based tool can see this.
- **H4, a missing nested field:** the adapter checks values, not fields inside them; this
  needs schema validation of incoming data.

## Cost of adoption

| Measure | Result |
| --- | --- |
| Code lines added or removed per converted case | 0 to 18 (median 5); 5 cases needed no change because no rule applied |
| Migration sites (an existing `if (!x)` or `x?.` that stopped detecting absence) | 6, in 4 cases; all were reported by TypeScript |
| Other errors in converted code | 2 (E6), both real risks: the same values are used elsewhere, one would crash |
| False alarms | 0 |

**Migration hazard:** an `Absent` is an object, so `if (!x)`, `x?.y` and `x == null` never
detect it. In all 6 sites here TypeScript reported the problem on the next use of the value,
but a check whose value is not used afterwards would change behaviour silently.

## What the results suggest for version 0.4

1. **Refuse casts that remove an `Absent`** (E1): a type-aware lint rule.
2. **Refuse an `Absent` in string concatenation or templates** (M1), or recommend
   typescript-eslint's `restrict-plus-operands` and `restrict-template-expressions`.
3. **Flag truthiness, `?.` and `== null` checks on values that may be `Absent`** (the
   migration hazard).
4. **Let `no-unchecked-import` cover listed globals** such as `navigator` (E6).
5. **Recommend TypeScript's `noUncheckedIndexedAccess`** alongside Reasoned Absence: it
   covers array indexing (E3, E5), which the library does not.
6. **Point to schema validation** (for example Zod) for nested incoming data (H4, H5).

## Limitations

- **Small sample:** 13 bugs from 3 projects. Enough to show patterns, not to estimate rates.
- **Extracted code:** each bug's function and types were extracted from the project, not
  checked inside the full project build. Simplifications are marked in each file.
- **Converter bias:** the same person (with AI assistance) chose the bugs, wrote the
  conversion rules, converted the code and reviewed the results, knowing where each bug was.
  The rules were fixed in advance and applied to the whole extracted code, but an independent
  conversion and review are needed before these numbers go into a paper.
- **Adapter discipline:** two of the four Reasoned Absence catches depend on developers routing
  outside data through the adapter, which is not enforced in those cases.
- **Selection:** bugs were found by searching commit messages for crash and null keywords,
  which favours bugs that were clearly described.

## Re-run with version 0.4 (same day)

Version 0.4 added the improvements listed above: `no-absent-cast`, `no-absent-in-string`,
`no-presence-check-on-absent` (all type-aware, in the `recommendedTypeChecked` config) and a
`globals` option for `no-unchecked-import`. The 13 cases were re-run with 0.4.0 and the
`navigator` global listed ([eslint.config.v04.mjs](eslint.config.v04.mjs),
[results-0.4.json](results-0.4.json)).

**This re-run is not independent evidence.** The new rules were designed from these same bugs,
so it only confirms that the fixes do what they were meant to do. A new set of bugs is needed
to measure version 0.4 fairly.

| Id | Version 0.3 | Version 0.4 | Change |
| --- | --- | --- | --- |
| E1 | missed | **caught** | `no-absent-cast` reports the cast that hid the lookup result |
| M1 | missed | **caught** | `no-absent-in-string` reports `domId + "-background"` |
| E6 | caught (adapter) | **caught (enforced)** | `navigator` listed in `globals`: an unwrapped read is now reported |
| Others | unchanged | unchanged | |

| Tool | Version 0.3 | Version 0.4 |
| --- | --- | --- |
| Reasoned Absence alone | 4 (2 enforced, 2 adapter) | 6 (5 enforced, 1 adapter) |
| Reasoned Absence + TS strictest | 6 + 1 partial | 8 + 1 partial |
| All tools together | 10 | 11 |

Still missed by every tool: H2 (a wrong type in the project's own code) and H4 (a missing
field inside incoming data).

**New false alarm:** `no-presence-check-on-absent` flagged one `||` in E2,
`scene.getElement(id) || absent("NotFound", "no container")`. The rule is right that `||` never
replaces an `Absent`, but here that is harmless, because the value passed through is itself a
"not found" absence. Total false alarms in version 0.4: 1.
