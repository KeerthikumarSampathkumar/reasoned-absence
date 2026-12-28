# reasoned-absence

**Missing values that say why they are missing, for TypeScript.**

`null` and `undefined` stand for many different situations (not found, not loaded yet, not
applicable, hidden, failed) and carry no explanation. `reasoned-absence` replaces them with
absent values that carry a **reason** and an **origin**, and uses TypeScript's own type checker
to make sure every reason is handled.

```ts
import { absent, match, type Absent } from "reasoned-absence";

function findUser(id: string): User | Absent<"NotFound" | "Unavailable"> {
  if (!db.isUp()) return absent("Unavailable", "database timed out");
  return db.users.get(id) ?? absent("NotFound", `no user ${id}`);
}

const label = match(findUser(id), {
  present: (u) => u.name,
  NotFound: () => "Guest",
  Unavailable: () => "Try again later", // leave this out and TypeScript reports an error
});
```

> **Status: research prototype (version 0.1).** The API may change. Part of the
> [Reasoned Absence](../README.md) project; see the [concept note](../docs/CONCEPT_NOTE.md).

## Install

```
npm install reasoned-absence
```

Requires TypeScript 5.0 or later with `strict` mode, and Node.js 18 or later (or any modern
browser). No dependencies.

## The standard reasons

| Reason | Meaning |
| --- | --- |
| `NotFound` | Looked for it; it does not exist |
| `Pending` | Will be set in a later, named phase |
| `NotApplicable` | Legitimately has no value |
| `End` | End of a list, leaf of a tree |
| `Unavailable` | Exists elsewhere but could not be loaded |
| `Withheld` | Exists but is hidden (permissions, privacy) |
| `Released` | Was present; deliberately cleared |
| `Failed` | Producing it went wrong |
| `Unknown` | Came from unchecked code as a plain `null` or `undefined` |

## Handling absences

**Directly using a possibly-absent value does not compile:**

```ts
const u = findUser(id);
u.name; // error: Property 'name' does not exist on type 'User | Absent<"NotFound" | "Unavailable">'
```

**Check it**, and TypeScript narrows the type:

```ts
if (isPresent(u)) console.log(u.name);
```

**Match every reason**, or use `_` for the rest:

```ts
match(u, { present: (x) => x.name, _: (a) => `unavailable (${a.reason})` });
```

## Boundary policies: decide once per function

Instead of checking at every use, declare how each reason is handled for a whole function.
Inside, `use(x)` unwraps a value. TypeScript refuses `use(x)` if `x` can be absent for a reason
the policy does not cover, and the error names the missing reason.

```ts
import { withPolicy } from "reasoned-absence";

const getCity = withPolicy(
  "getCity",
  {
    NotFound: { action: "fail", message: "404: user not found" },
    Unavailable: { action: "propagate" },
    NotApplicable: { action: "default", value: "(no city)" },
  },
  (use, id: string) => use(use(findUser(id)).address, (a) => a.city),
);
// getCity: (id: string) => string | Absent<"Unavailable">
```

| Action | Effect |
| --- | --- |
| `default` | Use a literal value instead (string, number, boolean or `null`) |
| `propagate` | Return the absence to the caller; the reason is added to the return type automatically |
| `fail` | Stop with an `AbsenceError` carrying the message and the absence's origin |

Policies are **data, never code**: three fixed actions with literal values. A policy can be loaded
from a JSON config file and is validated (and frozen) before use, so it cannot run commands, load
modules or reach the network.

## Errors that explain the cause

Every absence records where it was created and every place it passed through:

```
absent(Unavailable) from fetchProfile (src/api.ts:18:9): profile service timed out after 3000 ms -> propagated by showCity
```

Turn off source locations in hot code with `configure({ captureStacks: false })`.

## Unchecked code: the boundary adapter

Untyped libraries and JSON can return `null` even when their type definitions say otherwise.
Wrap them at the boundary:

```ts
import { fromNullable, wrapUnchecked } from "reasoned-absence";

const value = fromNullable(legacyLib.get("key"), "legacyLib.get"); // T | Absent<"Unknown">
const lookup = wrapUnchecked(legacyLib.lookup, "legacyLib.lookup"); // every call adapted
```

## Values set later: lifecycle phases

```ts
import { lifecycle } from "reasoned-absence";

const life = lifecycle(["Construct", "Startup", "Running"] as const);
const app: { db: Conn | Absent<"Pending"> } = { db: life.pending("database connection") };
life.expect(app, "db", "Startup", "App");

life.enter("Startup");
await connect(app);
life.enter("Running"); // fails here, clearly, if Startup never set app.db
life.get(app, "db").url;
```

TypeScript cannot track phases by itself, so this part is checked at run time:
`App.db was never set during Startup [absent(Pending) from ...]`.

## Sending absences between services

```ts
import { encode, decode } from "reasoned-absence";

encode({ email: absent("Withheld") }); // {"email":{"$absent":"Withheld"}}
decode<{ email: string | Absent<"Withheld"> }>(text); // the reason survives
```

Unrecognised reasons from other services are decoded as `Unknown`, never trusted blindly.

## Lint rules

Some problems are outside what TypeScript's type checker reports, so the package includes ESLint
rules for them (ESLint 9 or later, flat config). The full set needs type information:

```js
// eslint.config.js
import tseslint from "typescript-eslint";
import reasonedAbsence from "reasoned-absence/eslint";

export default [
  {
    files: ["**/*.ts"],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  reasonedAbsence.configs.recommendedTypeChecked, // or .recommended without type information
  {
    rules: {
      "reasoned-absence/no-unchecked-import": [
        "error",
        {
          modules: ["legacy-lib", "@old/*"], // libraries whose results you do not trust ("/*" = prefix)
          globals: ["navigator"], // platform globals that can be missing in some environments
        },
      ],
    },
  },
];
```

| Rule | Type info | What it reports |
| --- | --- | --- |
| `no-unchecked-import` | no | A call into a listed module, or a read of a listed global, that is not wrapped in `fromNullable(...)` or imported through `wrapUnchecked(...)`. |
| `no-catch-all-in-policy` | no | A `catch` block inside a `withPolicy` body that never rethrows, which could swallow a policy's propagate signal. |
| `no-absent-cast` | yes | A cast (`x as T`) that removes a possible `Absent` from the type, as `as` used to hide `null`. |
| `no-absent-in-string` | yes | A possibly absent value in `+` with a string or in a template literal, where it would silently become text. |
| `no-absent-in-unknown` | yes | A possibly absent value stored where the type is `unknown` or `any` (assignments, typed declarations, object properties), where the absence would vanish from the types. Function arguments are not checked. |
| `no-presence-check-on-absent` | yes | `if (!x)`, `if (x)`, `x?.y`, `x ?? y`, `x || y` and `x == null` on a value that may be `Absent`. An `Absent` is an object, so these checks never detect it. |

```
 7:37  error  This cast hides that the value may be absent (El | Absent<"NotFound">) ...   no-absent-cast
 9:65  error  This value may be absent, and an Absent is always truthy, so this check never
              detects it. Use isPresent(x) or isAbsent(x)                                  no-presence-check-on-absent
10:19  error  'navigator.userAgent' reads the unchecked global 'navigator' ...             no-unchecked-import
```

### Nullish mode (experimental, 0.6.0)

The type-aware rules above report only the library's own `Absent` type, so on code that hasn't
adopted the library they report nothing. With the option `{ nullish: true }`, three of them also
treat `null`, `undefined` and unions containing them as "may be absent". The types `any`,
`unknown` and `void` don't count.

```js
rules: {
  "reasoned-absence/no-absent-cast": ["error", { nullish: true }],
  "reasoned-absence/no-absent-in-string": ["error", { nullish: true }],
  "reasoned-absence/no-absent-in-unknown": ["error", { nullish: true }],
}
```

- **Off by default.** It isn't part of either recommended config.
- **No nullish mode for `no-presence-check-on-absent`.** On plain nullable values, `x ?? y` and
  `if (!x)` are the right checks.
- **Overlap with typescript-eslint:** `restrict-template-expressions`, `restrict-plus-operands`
  and `no-unsafe-type-assertion` already report much of this. Treat nullish mode as an
  experimental aid for finding where adopting Reasoned Absence would matter. A pre-registered
  scan of ten projects measures what, if anything, it adds (`evaluation/nullish-scan` in the
  repository).

## Recommended companions

- **TypeScript's `noUncheckedIndexedAccess`.** Reasoned Absence does not change array indexing
  or record lookups; this compiler option makes `items[i]` include `undefined`. In the project's
  evaluation on real bugs, it caught the two index bugs Reasoned Absence did not.
- **Schema validation for incoming data** (for example Zod or Valibot). The adapter checks a value,
  not the fields inside it, so a request or event with a missing nested field needs validation
  where it enters the program.
- **typescript-eslint's `strictTypeChecked` preset**, which covers related issues such as unsafe
  `any` values.

## Limits

- **`any` switches the checks off.** Values typed `any` are not checked. Enable the
  `@typescript-eslint/no-unsafe-*` rules, and wrap untyped libraries with `wrapUnchecked`.
  Since 0.5, `fromNullable` and `wrapUnchecked` given a value typed `any` return
  `UntypedAdapterResult`, which can't be used: say what the value is with a type argument
  (`fromNullable<Host>(meta, "meta")`, `wrapUnchecked<[string], Host>(lib.get, "lib.get")`).
  `no-absent-in-unknown` reports an `Absent` stored where the type is `unknown` or `any`.
- **Unchecked libraries and globals must be listed.** `no-unchecked-import` only knows about the
  modules and globals you list. Without it, TypeScript trusts a library's type definitions.
- **`no-unchecked-import` reads syntax, not types.** It follows imports, `require` calls and
  listed globals in each file; a function from an unchecked module passed between files is not
  traced. Values from other outside sources (for example a platform object handed to you as a
  parameter) still need `fromNullable` by convention.
- **The type-aware rules need `projectService`** (or `project`) in the parser options; without
  it they stop with a message explaining the setting.
- **A wrong type cannot be caught.** If your own type says a value is always present when it is
  not, no type-based tool, including this one, can see it.
- **Narrowing a copy does not narrow the original** (`const v = u; if (isPresent(v)) u.name` is
  refused). This is TypeScript's behaviour.
- **`match` refuses handlers for reasons a value can never have**, flagging stale code.
- **Policies use exceptions internally.** Do not call `use` after the body has returned (for
  example in a timer callback). `no-catch-all-in-policy` catches the common mistake of a
  `catch` block that swallows the signal; it does not check promise `.catch()` handlers.

## Tests

```
npm install
npm test                     # 134 tests: examples, security, runtime scenarios, lint rules
npm run typecheck:tests      # the rejected examples must fail to compile where marked
npm run fuzz                 # randomised soundness test (about a minute)
```

The randomised test generates thousands of programs, lets the TypeScript compiler decide which
to accept, then runs every accepted program in every scenario. Results are in
[fuzz/results-15000.json](fuzz/results-15000.json).

## License

Apache License 2.0. Author: Keerthikumar Sampathkumar
([ORCID 0009-0005-5615-015X](https://orcid.org/0009-0005-5615-015X)).
