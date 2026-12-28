// Acceptance tests for the opt-in "nullish" mode of version 0.6.0.
//
// Written and committed BEFORE the code (see ../PLAN.md). When the mode is implemented, this
// file is copied unchanged to typescript/test/eslint-nullish.test.ts; its SHA-256 is recorded
// in ../SHA256SUMS so the copy can be checked.
//
// Nullish mode: with the option { nullish: true }, three rules treat a value whose type
// includes null or undefined as "may be absent", in addition to Absent. Types any, unknown and
// void are not treated as nullish. Without the option, behaviour is unchanged.
import { after, describe, it } from "node:test";
import { join } from "node:path";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { rules } from "../src/eslint/index.js";

RuleTester.afterAll = after;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: true,
      tsconfigRootDir: join(process.cwd(), "test", "fixtures"),
    },
  },
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rule = (name: string) => rules[name] as any;
const on = [{ nullish: true }];

const prelude = `
import { type Absent } from "reasoned-absence";
type User = { id: string; name: string };
declare function find(id: string): User | undefined;
declare const maybe: string | undefined;
declare const orNull: number | null;
declare const sure: string;
declare const anyValue: any;
declare const unknownValue: unknown;
declare function log(v: unknown): void;
declare const absentToo: string | Absent<"NotFound">;
`;

tester.run("no-absent-cast (nullish)", rule("no-absent-cast"), {
  valid: [
    { name: "off by default: plain undefined is not reported", code: prelude + `const u = find("a") as User;` },
    { name: "cast that keeps undefined", options: on, code: prelude + `const u = find("a") as User | undefined;` },
    { name: "cast of a value that cannot be nullish", options: on, code: prelude + `const n = sure as "a" | "b";` },
    { name: "any is not treated as nullish", options: on, code: prelude + `const s = anyValue as string;` },
    { name: "unknown is not treated as nullish", options: on, code: prelude + `const s = unknownValue as string;` },
    { name: "cast after a check", options: on, code: prelude + `const u = find("a"); if (u) { const v = u as User & { x?: 1 }; }` },
  ],
  invalid: [
    {
      name: "cast removes undefined",
      options: on,
      code: prelude + `const u = find("a") as User;`,
      errors: [{ messageId: "cast" }],
    },
    {
      name: "cast removes null",
      options: on,
      code: prelude + `const n = orNull as number;`,
      errors: [{ messageId: "cast" }],
    },
    {
      name: "angle-bracket form",
      options: on,
      code: prelude + `const s = <string>maybe;`,
      errors: [{ messageId: "cast" }],
    },
    {
      name: "Absent is still reported in nullish mode",
      options: on,
      code: prelude + `const s = absentToo as string;`,
      errors: [{ messageId: "cast" }],
    },
  ],
});

tester.run("no-absent-in-string (nullish)", rule("no-absent-in-string"), {
  valid: [
    { name: "off by default", code: prelude + "const t = `user ${maybe}`;" },
    { name: "checked first", options: on, code: prelude + "const t = maybe === undefined ? '' : `user ${maybe}`;" },
    { name: "fallback applied", options: on, code: prelude + "const t = `user ${maybe ?? 'none'}`;" },
    { name: "tagged templates decide for themselves", options: on, code: prelude + "declare function sql(s: TemplateStringsArray, ...v: unknown[]): string; const q = sql`id = ${maybe}`;" },
    { name: "number addition is not string concatenation", options: on, code: prelude + "const n = (orNull ?? 0) + 1;" },
    { name: "any is not treated as nullish", options: on, code: prelude + "const t = `v ${anyValue}`;" },
  ],
  invalid: [
    {
      name: "undefined in a template literal",
      options: on,
      code: prelude + "const t = `user ${maybe}`;",
      errors: [{ messageId: "inString" }],
    },
    {
      name: "null concatenated with a string",
      options: on,
      code: prelude + "const t = 'count: ' + orNull;",
      errors: [{ messageId: "inString" }],
    },
    {
      name: "+= onto a string",
      options: on,
      code: prelude + "let t = 'a'; t += maybe;",
      errors: [{ messageId: "inString" }],
    },
    {
      name: "optional chain result in a template",
      options: on,
      code: prelude + "const t = `name ${find('a')?.name}`;",
      errors: [{ messageId: "inString" }],
    },
  ],
});

tester.run("no-absent-in-unknown (nullish)", rule("no-absent-in-unknown"), {
  valid: [
    { name: "off by default", code: prelude + `const ev: { data: unknown } = { data: "" }; ev.data = maybe;` },
    { name: "function arguments are not checked", options: on, code: prelude + `log(maybe);` },
    { name: "typed target keeps undefined", options: on, code: prelude + `let v: string | undefined = maybe; v = maybe;` },
    { name: "value that cannot be nullish", options: on, code: prelude + `const u: unknown = sure;` },
  ],
  invalid: [
    {
      name: "assignment to a field typed unknown",
      options: on,
      code: prelude + `const ev: { data: unknown } = { data: "" }; ev.data = maybe;`,
      errors: [{ messageId: "intoUnknown" }],
    },
    {
      name: "typed declaration",
      options: on,
      code: prelude + `const u: unknown = find("a");`,
      errors: [{ messageId: "intoUnknown" }],
    },
    {
      name: "object property typed any",
      options: on,
      code: prelude + `declare function send(e: { payload: any }): void; send({ payload: orNull });`,
      errors: [{ messageId: "intoUnknown" }],
    },
  ],
});

tester.run("no-presence-check-on-absent (no nullish mode)", rule("no-presence-check-on-absent"), {
  valid: [
    // Checking a nullable value with ?? or ! is correct code; this rule never gains a nullish mode.
    { name: "?? on a plain nullable value", code: prelude + `const s = maybe ?? "x";` },
    { name: "! on a plain nullable value", code: prelude + `if (!maybe) { /* handled */ }` },
  ],
  invalid: [],
});
