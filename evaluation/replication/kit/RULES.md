# Conversion rules

Apply these rules to the whole of each `before.ts`, then save the result as `ra.ts` in the same
folder. Don't try to find or fix a bug. The point is to convert the code mechanically, the way a
team adopting Reasoned Absence would.

## Background in brief

`reasoned-absence` replaces `null` / `undefined` with a value of type `Absent<Reason>`. An
`Absent` carries a reason, such as `"NotFound"`, `"NotApplicable"`, `"Pending"` or `"Unknown"`,
and a note on where it came from.

- `absent("NotFound", "why")` creates one.
- `isAbsent(x)` and `isPresent(x)` test for one.
- `fromNullable(value, "source")` turns a `null` or `undefined` from outside code into
  `Absent<"Unknown">`.
- `wrapUnchecked(fn, "source")` does the same for every result of a function.

An `Absent` is an object, so `if (!x)`, `x?.y`, `x ?? y` and `x === undefined` never detect it.
That's why rule 7 exists.

The library's README has the full API:
<https://www.npmjs.com/package/reasoned-absence/v/0.4.0>

## The rules

1. **Own lookups.** Functions and methods in the case's own code that look something up and can
   miss return `T | Absent<"NotFound">` instead of `T | null | undefined`. Change their return
   statements to match, for example `return absent("NotFound", "no user " + id)`.
2. **Own optional data.** Optional fields and parameters of the case's own data types that mean
   "may legitimately be missing" become `T | Absent<"NotApplicable">`. Use a more specific
   reason when the code says so, for example "not yet assigned" becomes `"Pending"`. A field
   that becomes required this way gets an initial `absent(...)` value where one is needed.
3. **Outside data.** Values entering from outside the program pass through `fromNullable` or
   `wrapUnchecked` where they enter. Outside data includes platform objects and globals
   (`navigator`, `window`, `JSON`, `process`, and so on), results from third-party code, and
   incoming events, messages and requests.
4. **Imported third-party modules** are modelled as imports from `unchecked/<name>`.
5. **Built-in lookups are left unchanged:** array indexing, `Map.get`, `querySelector`, reading
   a property by key.
6. **Everything else stays unchanged.** Keep the developers' `!` and `as`, their truthiness
   checks and their logic exactly as written, including code that looks wrong. Don't fix
   anything.
7. **Migration step.** After converting, run `npm run check`. Where TypeScript reports that an
   existing presence check no longer works on a converted value, make the smallest mechanical
   change that restores it:
   - `if (!x)` becomes `if (isAbsent(x))`.
   - `x?.y` becomes `(isPresent(x) ? x.y : undefined)`.

   Mark each such line with `// MIGRATION`. Leave every other TypeScript error as it is. Those
   errors are results, not problems for you to fix.

## Where the rules leave a choice

Decide as a developer adopting the library would. Write a one-line note in `LOG.md` saying what
you chose and why. Common cases:

- **Is this a lookup?** It is if it searches for something by a key, an id or a name, and the
  code expects that it might not find it.
- **Is this optional field "may legitimately be missing"?** It usually is if the code ever leaves
  it out or checks for it.
- **Does this value come from outside?** It does if it reaches the code from the platform, from
  another library, or from the network or the user, rather than from the case's own functions.
