"""Generate random TypeScript programs for the soundness test.

The real TypeScript compiler decides which programs are accepted. The
runner then executes every accepted program in every scenario and checks
the core claim: an accepted program never misbehaves at run time (no
unexpected exception, never returns undefined or an undeclared absence).

Usage: python3 fuzz/generate.py [count] [seed]
"""
import json
import random
import sys
from pathlib import Path

KINDS = ["NotFound", "Unavailable", "Unknown", "NotApplicable", "Withheld"]
FIELDS = {"User": [("name", "str"), ("address", "Address"), ("email", "str")],
          "Address": [("city", "str")]}
LOOKUPS = ["findUser", "fetchProfile", "legacyLookup"]


class Gen:
    def __init__(self, rng):
        self.r, self.n = rng, 0

    def var(self, p):
        self.n += 1
        return f"{p}{self.n}"

    def block(self, pool, depth, count, policy, ind):
        r, out, pool = self.r, [], list(pool)
        pad = "  " * ind
        for _ in range(count):
            kinds = ["lookup", "get", "len", "if", "match", "absent", "return"]
            weights = [3, 5, 2, 2 if depth < 2 else 0, 2, 1, 1]
            if policy:
                kinds.append("use")
                weights.append(3)
            kind = r.choices(kinds, weights)[0]
            objs = [v for v in pool if v[1] in FIELDS]
            refs = [v for v in pool if v[1] in ("User", "Address", "str")]
            strs = [v for v in pool if v[1] == "str"]
            if kind == "lookup" or (kind in ("get", "if", "match", "use") and not objs and not refs):
                ident = "env.uid" if r.random() < 0.5 else str(r.randint(1, 3))
                u = self.var("u")
                out.append(f"{pad}const {u} = {r.choice(LOOKUPS)}(env, {ident});")
                pool.append((u, "User"))
            elif kind == "get" and objs:
                o, t = r.choice(objs)
                f, ft = r.choice(FIELDS[t])
                d = self.var("v")
                if policy and r.random() < 0.3:
                    out.append(f"{pad}const {d} = use({o}, (x) => x.{f});")
                else:
                    out.append(f"{pad}const {d} = {o}.{f};")
                pool.append((d, ft))
            elif kind == "use" and refs:
                x, t = r.choice(refs)
                d = self.var("w")
                out.append(f"{pad}const {d} = use({x});")
                pool.append((d, t))
            elif kind == "len" and strs:
                s, _ = r.choice(strs)
                d = self.var("n")
                out.append(f"{pad}const {d} = {s}.length;")
                pool.append((d, "num"))
            elif kind == "if" and refs:
                x, _ = r.choice(refs)
                then_b = self.block(pool, depth + 1, r.randint(1, 3), policy, ind + 1)
                else_b = self.block(pool, depth + 1, r.randint(0, 2), policy, ind + 1)
                out.append(f"{pad}if (isPresent({x})) {{")
                out += then_b
                out.append(f"{pad}}} else {{")
                out += else_b
                out.append(f"{pad}}}")
            elif kind == "match" and refs:
                x, _ = r.choice(refs)
                parts = ['present: () => "p"']
                for k in r.sample(KINDS, r.randint(0, 3)):
                    parts.append(f'{k}: () => "{k[0]}"')
                if r.random() < 0.3:
                    parts.append('_: () => "rest"')
                d = self.var("m")
                out.append(f"{pad}const {d} = match({x}, {{ {', '.join(parts)} }});")
                pool.append((d, "str"))
            elif kind == "absent":
                k = r.choice(KINDS)
                d = self.var("a")
                out.append(f'{pad}const {d}: string | Absent<"{k}"> = absent("{k}", "generated");')
                pool.append((d, "str"))
            elif kind == "return" and strs:
                s, _ = r.choice(strs)
                out.append(f"{pad}return {s};")
                return out
        return out

    def program(self, i):
        r = self.r
        name = f"F{i}"
        policy = None
        if r.random() < 0.55:
            policy = {}
            for k in r.sample(KINDS, r.randint(1, 4)):
                a = r.choice(["default", "propagate", "fail"])
                policy[k] = ({"action": "default", "value": "dflt"} if a == "default"
                             else {"action": "fail", "message": "stop"} if a == "fail"
                             else {"action": "propagate"})
        declared = r.sample(KINDS, r.randint(0, 2)) if policy else []
        body = self.block([], 0, r.randint(3, 9), policy is not None, 2)
        body.append('    return "end";')
        ret = "string" + "".join(f' | Absent<"{k}">' for k in declared)
        if policy:
            head = (f"export const {name}: (env: Env) => {ret} = withPolicy(\"{name}\", "
                    f"{json.dumps(policy)}, (use, env: Env) => {{")
            lines = [head] + body + ["  });"]
        else:
            lines = [f"export function {name}(env: Env): string {{"] + body + ["}"]
        return name, lines, declared


def main(count=3000, seed=7):
    rng = random.Random(seed)
    g = Gen(rng)
    out = [
        "// GENERATED by fuzz/generate.py. Do not edit.",
        'import { Absent, absent, isPresent, match, withPolicy } from "../src/index.js";',
        'import { type Env, findUser, fetchProfile, legacyLookup } from "../test/world.js";',
        "",
    ]
    meta = {}
    for i in range(count):
        name, lines, declared = g.program(i)
        start = len(out) + 1
        out += lines
        meta[name] = {"start": start, "end": len(out), "declared": declared}
        out.append("")
    here = Path(__file__).parent
    (here / "generated.ts").write_text("\n".join(out) + "\n")
    (here / "meta.json").write_text(json.dumps(meta))
    print(f"wrote {count} programs, {len(out)} lines")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 3000,
         int(sys.argv[2]) if len(sys.argv) > 2 else 7)
