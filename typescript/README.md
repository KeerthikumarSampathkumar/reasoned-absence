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

## Limits

- **`any` switches the checks off.** Values typed `any` are not checked. Enable the
  `@typescript-eslint/no-unsafe-*` rules, and wrap untyped libraries with `wrapUnchecked`.
- **Calling an unchecked library directly is not caught.** If its type definitions claim it never
  returns `null`, TypeScript believes them. A lint rule that enforces the adapter is planned.
- **Narrowing a copy does not narrow the original** (`const v = u; if (isPresent(v)) u.name` is
  refused). This is TypeScript's behaviour.
- **`match` refuses handlers for reasons a value can never have**, flagging stale code.
- **Policies use exceptions internally.** Do not catch every exception inside a `withPolicy` body
  without rethrowing, and do not call `use` after the body has returned.

## Tests

```
npm install
npm test                     # 39 tests: examples, security, runtime scenarios
npm run typecheck:tests      # the rejected examples must fail to compile where marked
npm run fuzz                 # randomised soundness test (about a minute)
```

The randomised test generates thousands of programs, lets the TypeScript compiler decide which
to accept, then runs every accepted program in every scenario. Results are in
[fuzz/results-15000.json](fuzz/results-15000.json).

## License

Apache License 2.0. Author: Keerthikumar Sampathkumar
([ORCID 0009-0005-5615-015X](https://orcid.org/0009-0005-5615-015X)).
