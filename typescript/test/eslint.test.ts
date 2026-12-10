import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Linter, RuleTester } from "eslint";
import * as tsParser from "@typescript-eslint/parser";
import plugin, { rules } from "../src/eslint/index.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: "module" },
});
const legacy = [{ modules: ["legacy-lib", "@old/*"] }];
const unchecked = (name: string, module = "legacy-lib") => ({
  messageId: "unchecked",
  data: { name, module },
});

tester.run("no-unchecked-import", rules["no-unchecked-import"]!, {
  valid: [
    {
      name: "call wrapped in fromNullable",
      code: `import { lookup } from "legacy-lib"; import { fromNullable } from "reasoned-absence";
             const u = fromNullable(lookup(1), "lookup");`,
      options: legacy,
    },
    {
      name: "awaited call wrapped in fromNullable",
      code: `import { lookup } from "legacy-lib"; import { fromNullable } from "reasoned-absence";
             async function f() { return fromNullable(await lookup(1), "lookup"); }`,
      options: legacy,
    },
    {
      name: "fromNullable imported under another name",
      code: `import { lookup } from "legacy-lib"; import { fromNullable as adapt } from "reasoned-absence";
             adapt(lookup(1), "lookup");`,
      options: legacy,
    },
    {
      name: "function imported through wrapUnchecked",
      code: `import * as lib from "legacy-lib"; import { wrapUnchecked } from "reasoned-absence";
             const lookup = wrapUnchecked(lib.lookup, "lib.lookup"); lookup(1);`,
      options: legacy,
    },
    {
      name: "module not listed as unchecked",
      code: `import { get } from "safe-lib"; get(1);`,
      options: legacy,
    },
    {
      name: "local parameter with the same name (shadowing)",
      code: `import { lookup } from "legacy-lib";
             function f(lookup: (n: number) => number) { return lookup(1); }`,
      options: legacy,
    },
    {
      name: "type-only import",
      code: `import type { User } from "legacy-lib"; declare function make(): User; make();`,
      options: legacy,
    },
    {
      name: "no modules configured: rule does nothing",
      code: `import { lookup } from "legacy-lib"; lookup(1);`,
    },
  ],
  invalid: [
    {
      name: "P11: unchecked library called directly",
      code: `import { lookup } from "legacy-lib"; const u = lookup(1); u.name;`,
      options: legacy,
      errors: [unchecked("lookup")],
    },
    {
      name: "method on a namespace import",
      code: `import * as lib from "legacy-lib"; lib.users.get(1);`,
      options: legacy,
      errors: [unchecked("lib.users.get")],
    },
    {
      name: "default import",
      code: `import lib from "legacy-lib"; lib(1);`,
      options: legacy,
      errors: [unchecked("lib")],
    },
    {
      name: "CommonJS require with destructuring",
      code: `const { lookup } = require("legacy-lib"); lookup(1);`,
      options: legacy,
      errors: [unchecked("lookup")],
    },
    {
      name: "module matched by a prefix pattern",
      code: `import { find } from "@old/users"; find(1);`,
      options: legacy,
      errors: [unchecked("find", "@old/users")],
    },
    {
      name: "call passed as the wrong argument of fromNullable",
      code: `import { lookup } from "legacy-lib"; import { fromNullable } from "reasoned-absence";
             fromNullable("x", lookup(1));`,
      options: legacy,
      errors: [unchecked("lookup")],
    },
    {
      name: "non-null assertion is not an adapter",
      code: `import { lookup } from "legacy-lib"; const u = lookup(1)!;`,
      options: legacy,
      errors: [unchecked("lookup")],
    },
  ],
});

const swallows = (name: string) => ({ messageId: "swallows", data: { name } });

tester.run("no-catch-all-in-policy", rules["no-catch-all-in-policy"]!, {
  valid: [
    {
      name: "catch that rethrows what it does not handle",
      code: `import { withPolicy } from "reasoned-absence";
             withPolicy("f", {}, (use, x) => {
               try { return use(x); } catch (e) { if (!(e instanceof RangeError)) throw e; return 0; }
             });`,
    },
    {
      name: "catch outside any policy",
      code: `function f() { try { return JSON.parse("{"); } catch { return null; } }`,
    },
    {
      name: "catch in an unrelated callback argument",
      code: `import { withPolicy } from "reasoned-absence";
             other("f", {}, () => { try { return 1; } catch { return 0; } });`,
    },
    {
      name: "throw inside a nested function does not count, but here the catch itself rethrows",
      code: `import { withPolicy } from "reasoned-absence";
             withPolicy("f", {}, (use, x) => { try { return use(x); } catch (e) { throw e; } });`,
    },
  ],
  invalid: [
    {
      name: "catch-all that returns a fallback",
      code: `import { withPolicy } from "reasoned-absence";
             withPolicy("getCity", {}, (use, x) => { try { return use(x); } catch { return "fallback"; } });`,
      errors: [swallows("getCity")],
    },
    {
      name: "withPolicy imported under another name",
      code: `import { withPolicy as boundary } from "reasoned-absence";
             boundary("p", {}, (use, x) => { try { return use(x); } catch (e) { console.log(e); } });`,
      errors: [swallows("p")],
    },
    {
      name: "catch inside a helper defined in the body",
      code: `import { withPolicy } from "reasoned-absence";
             withPolicy("p", {}, (use, xs) => xs.map((x) => { try { return use(x); } catch { return null; } }));`,
      errors: [swallows("p")],
    },
    {
      name: "a throw only inside a nested function does not rethrow",
      code: `import { withPolicy } from "reasoned-absence";
             withPolicy("p", {}, (use, x) => { try { return use(x); } catch (e) { const f = () => { throw e; }; return 0; } });`,
      errors: [swallows("p")],
    },
  ],
});

describe("recommended config", () => {
  it("loads in ESLint and reports both problems in one file", () => {
    const linter = new Linter({ configType: "flat" });
    const code = `
      import { withPolicy } from "reasoned-absence";
      import { lookup } from "legacy-lib";
      export const f = withPolicy("f", {}, (use, id: number) => {
        try { return lookup(id).name; } catch { return "guest"; }
      });`;
    const messages = linter.verify(code, [
      { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
      plugin.configs.recommended,
      { files: ["**/*.ts"], rules: { "reasoned-absence/no-unchecked-import": ["error", { modules: ["legacy-lib"] }] } },
    ], "app.ts");
    const ids = messages.map((m) => m.ruleId).sort();
    assert.deepEqual(ids, ["reasoned-absence/no-catch-all-in-policy", "reasoned-absence/no-unchecked-import"]);
  });
});
