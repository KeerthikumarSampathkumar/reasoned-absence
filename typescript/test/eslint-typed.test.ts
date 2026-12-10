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

const prelude = `
import { type Absent, absent, isAbsent, isPresent, match } from "reasoned-absence";
type Element = { id: string; type: "text" | "box" };
type TextElement = Element & { type: "text"; text: string };
declare function getElement(id: string): Element | Absent<"NotFound">;
declare const domId: string | Absent<"Pending">;
declare const plain: string | undefined;
`;

tester.run("no-absent-cast", rule("no-absent-cast"), {
  valid: [
    { name: "cast after handling", code: prelude + `const e = getElement("a"); if (isPresent(e)) { const t = e as TextElement; }` },
    { name: "cast that keeps the absence", code: prelude + `const e = getElement("a") as Element | Absent;` },
    { name: "cast of an ordinary nullable value", code: prelude + `const s = plain as string;` },
  ],
  invalid: [
    {
      name: "E1: lookup cast to a subtype",
      code: prelude + `const e = getElement("a") as TextElement; const { text } = e;`,
      errors: [{ messageId: "cast" }],
    },
    { name: "double cast through unknown", code: prelude + `const e = getElement("a") as unknown as TextElement;`, errors: [{ messageId: "cast" }] },
    { name: "angle-bracket style", code: prelude + `const e = <TextElement>getElement("a");`, errors: [{ messageId: "cast" }] },
    {
      name: "after a migrated optional chain",
      code: prelude + `declare const s: { get(): Element | Absent<"NotFound"> } | Absent<"NotFound">;
        const e = (isAbsent(s) ? undefined : s.get()) as TextElement;`,
      errors: [{ messageId: "cast" }],
    },
  ],
});

tester.run("no-absent-in-string", rule("no-absent-in-string"), {
  valid: [
    { name: "handled first", code: prelude + `const id = isPresent(domId) ? domId + "-background" : "fallback";` },
    { name: "match result", code: prelude + `const id = match(domId, { present: (d) => d, Pending: () => "x" }) + "-bg";` },
    { name: "ordinary strings", code: prelude + `const a = "x" + "y"; const b = \`\${a}!\`;` },
    { name: "numbers", code: prelude + `declare const n: number | Absent<"NotFound">; declare const m: number; const k = isPresent(n) ? n + m : 0;` },
  ],
  invalid: [
    { name: "M1: concatenation", code: prelude + `const id = domId + "-background";`, errors: [{ messageId: "inString" }] },
    { name: "string on the left", code: prelude + `const id = "node-" + domId;`, errors: [{ messageId: "inString" }] },
    { name: "template literal", code: prelude + "const id = `${domId}-background`;", errors: [{ messageId: "inString" }] },
    { name: "+= on a string", code: prelude + `let s = "a"; s += domId;`, errors: [{ messageId: "inString" }] },
  ],
});

tester.run("no-presence-check-on-absent", rule("no-presence-check-on-absent"), {
  valid: [
    { name: "isPresent / isAbsent", code: prelude + `const e = getElement("a"); if (isPresent(e)) {} if (isAbsent(e)) {}` },
    { name: "null checks on ordinary nullable values", code: prelude + `if (!plain) {} const n = plain ?? "x"; const m = plain?.length; if (plain == null) {}` },
    { name: "truthiness after narrowing", code: prelude + `const e = getElement("a"); if (isPresent(e) && e.id) {}` },
  ],
  invalid: [
    { name: "H1: if (!x)", code: prelude + `const e = getElement("a"); if (!e) { throw new Error(); }`, errors: [{ messageId: "truthiness" }] },
    { name: "H3: if (x)", code: prelude + `const e = getElement("a"); if (e) {}`, errors: [{ messageId: "truthiness" }] },
    { name: "ternary", code: prelude + `const e = getElement("a"); const x = e ? 1 : 0;`, errors: [{ messageId: "truthiness" }] },
    { name: "&& guard", code: prelude + `const e = getElement("a"); const x = e && 1;`, errors: [{ messageId: "truthiness" }] },
    {
      name: "E1: optional chain",
      code: prelude + `declare const s: { get(): Element } | Absent<"NotFound">; const e = s?.get();`,
      errors: [{ messageId: "optionalChain" }],
    },
    { name: "?? default", code: prelude + `const e = getElement("a") ?? { id: "", type: "box" };`, errors: [{ messageId: "nullish" }] },
    { name: "== null", code: prelude + `const e = getElement("a"); if (isPresent(e)) {} const z = e == null;`, errors: [{ messageId: "compare" }] },
    { name: "=== undefined", code: prelude + `const e = getElement("a"); const z = e === undefined;`, errors: [{ messageId: "compare" }] },
  ],
});

tester.run("no-unchecked-import (globals)", rule("no-unchecked-import"), {
  valid: [
    { name: "wrapped global read", code: `import { fromNullable } from "reasoned-absence"; const ua = fromNullable(navigator.userAgent, "navigator.userAgent");`, options: [{ globals: ["navigator"] }] },
    { name: "typeof guard", code: `const ok = typeof navigator.userAgent === "string";`, options: [{ globals: ["navigator"] }] },
    { name: "local variable with the same name", code: `function f(navigator: { userAgent: string }) { return navigator.userAgent; }`, options: [{ globals: ["navigator"] }] },
    { name: "global not listed", code: `const w = window.innerWidth;`, options: [{ globals: ["navigator"] }] },
  ],
  invalid: [
    {
      name: "E6: navigator.userAgent read directly",
      code: `const m = /android/i.test(navigator.userAgent.toLowerCase());`,
      options: [{ globals: ["navigator"] }],
      errors: [{ messageId: "uncheckedGlobal" }],
    },
    {
      name: "destructuring a global",
      code: `const { platform } = navigator;`,
      options: [{ globals: ["navigator"] }],
      errors: [{ messageId: "uncheckedGlobal" }],
    },
  ],
});
