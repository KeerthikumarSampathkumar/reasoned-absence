"""Randomised soundness test.

Generates thousands of random programs that mix lookups, field reads, checks,
matches, boundary policies and returns. For every program the verifier
accepts, it runs the program under every scenario with Reasoned Absence
semantics and checks the core claim:

    accepted by the verifier  =>  no unhandled absence at run time, ever.

It also records how often rejected programs really crash under ordinary null
semantics (rejected-but-never-crashed programs are possible false alarms, or
paths no scenario happened to reach).
"""
import json
import os
import random
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ra.ir import Fn, ty          # noqa: E402
from ra.verifier import verify    # noqa: E402
from ra.runtime import run        # noqa: E402
from examples.corpus import prog  # noqa: E402

KINDS = ["NotFound", "Unavailable", "Unknown", "NotApplicable", "Withheld"]
FIELDS = {"User": [("name", "str"), ("address", "Address"), ("email", "str")],
          "Address": [("city", "str")]}
LOOKUPS = ["find_user", "fetch_profile", "legacy_lookup"]


class Gen:
    def __init__(self, rng):
        self.rng, self.n = rng, 0

    def var(self, p="v"):
        self.n += 1
        return f"{p}{self.n}"

    def block(self, pool, depth, count):
        r, out, pool = self.rng, [], list(pool)
        for _ in range(count):
            kind = r.choices(["lookup", "get", "len", "if", "match", "absent", "return"],
                             [3, 5, 2, 2 if depth < 2 else 0, 2 if depth < 2 else 0, 1, 1])[0]
            objs = [v for v in pool if v[1] in FIELDS]
            refs = [v for v in pool if v[1] in ("User", "Address", "str")]
            strs = [v for v in pool if v[1] == "str"]
            if kind == "lookup" or (kind in ("get", "if", "match") and not objs):
                idv = self.var("id")
                if r.random() < 0.5:
                    out.append(("call", idv, "input_id", []))
                else:
                    out.append(("const", idv, "int", r.randint(1, 3)))
                u = self.var("u")
                out.append(("call", u, r.choice(LOOKUPS), [idv]))
                pool.append((u, "User"))
            elif kind == "get":
                o, t = r.choice(objs)
                f, ft = r.choice(FIELDS[t])
                d = self.var()
                out.append(("get", d, o, f))
                pool.append((d, ft))
            elif kind == "len" and strs:
                s, _ = r.choice(strs)
                d = self.var("n")
                out.append(("len", d, s))
                pool.append((d, "int"))
            elif kind == "if" and refs:
                v, _ = r.choice(refs)
                out.append(("if_present", v, self.block(pool, depth + 1, r.randint(1, 3)),
                            self.block(pool, depth + 1, r.randint(0, 2))))
            elif kind == "match" and refs:
                v, _ = r.choice(refs)
                branches = {"present": self.block(pool, depth + 1, r.randint(1, 3))}
                for k in r.sample(KINDS, r.randint(0, 3)):
                    branches[k] = self.block(pool, depth + 1, r.randint(0, 2))
                if r.random() < 0.3:
                    branches["_"] = self.block(pool, depth + 1, r.randint(0, 1))
                out.append(("match", v, branches))
            elif kind == "absent":
                d = self.var("a")
                out.append(("absent", d, "str", r.choice(KINDS), "generated"))
                pool.append((d, "str"))
            elif kind == "return" and strs:
                s, _ = r.choice(strs)
                out.append(("return", s))
                return out
        return out

    def program(self, i):
        r = self.rng
        body = self.block([], 0, r.randint(3, 9))
        d = self.var("c")
        body += [("const", d, "str", "end"), ("return", d)]
        policy = None
        if r.random() < 0.6:
            policy = {}
            for k in r.sample(KINDS, r.randint(1, 4)):
                a = r.choice(["default", "propagate", "fail"])
                policy[k] = ({"action": "default", "value": "dflt"} if a == "default"
                             else {"action": "fail", "message": "stop"} if a == "fail"
                             else {"action": "propagate"})
        ret = ty("str", *r.sample(KINDS, r.randint(0, 3)))
        return prog(f"F{i}", [Fn("main", [], ret, body, policy)])


def scenarios():
    tables = [{1: ("Asha", "Pune", "asha@example.com"), 2: ("Ravi", None, "WITHHELD")},
              {1: ("Asha", None, "WITHHELD"), 2: ("Ravi", "Chennai", "ravi@example.com")}]
    return [{"users": t, "uid": uid, "network": net, "list_len": 1,
             "has_manager": True, "startup_sets_db": True}
            for t in tables for uid in (1, 2, 3) for net in (True, False)]


def main(n=5000, seed=7):
    rng, envs = random.Random(seed), scenarios()
    gen = Gen(rng)
    stats = {"programs": n, "scenarios_each": len(envs), "accepted": 0, "rejected": 0,
             "accepted_runs": 0, "accepted_unhandled": 0, "accepted_internal_errors": 0,
             "accepted_controlled_stops": 0, "rejected_crash_in_baseline": 0,
             "rejected_never_crashed": 0, "accepted_with_policy": 0,
             "baseline_crashes_avoided_in_accepted": 0}
    violations = []
    t0 = time.time()
    verify_time = 0.0
    for i in range(n):
        p = gen.program(i)
        tv = time.time()
        errs = verify(p)
        verify_time += time.time() - tv
        if not errs:
            stats["accepted"] += 1
            if p.fns["main"].policy:
                stats["accepted_with_policy"] += 1
            for env in envs:
                stats["accepted_runs"] += 1
                try:
                    r = run(p, "reasoned", env)
                except Exception as e:     # interpreter crash = also a failure
                    stats["accepted_internal_errors"] += 1
                    violations.append((i, repr(e)))
                    continue
                if r["status"] == "unhandled":
                    stats["accepted_unhandled"] += 1
                    violations.append((i, r["detail"]))
                if r["status"] == "stop":
                    stats["accepted_controlled_stops"] += 1
                if run(p, "baseline", env)["status"] == "crash":
                    stats["baseline_crashes_avoided_in_accepted"] += 1
        else:
            stats["rejected"] += 1
            crashed = any(run(p, "baseline", env)["status"] == "crash" for env in envs)
            stats["rejected_crash_in_baseline" if crashed else "rejected_never_crashed"] += 1
    stats["seconds_total"] = round(time.time() - t0, 2)
    stats["avg_verify_ms"] = round(1000 * verify_time / n, 3)
    stats["violations"] = violations[:10]
    os.makedirs("results", exist_ok=True)
    with open("results/fuzz_results.json", "w") as f:
        json.dump(stats, f, indent=2)
    print(json.dumps(stats, indent=2))
    return stats


def weakened_check(n=2000):
    """Sanity check of the test itself: plant a bug in the verifier (it forgets
    to check field reads) and confirm the fuzzer catches it."""
    from ra import verifier
    original = verifier._FnVerifier.use

    def buggy(self, st, var, loc, what, default_ok):
        if what.startswith("reading"):
            return st                     # planted bug: field reads unchecked
        return original(self, st, var, loc, what, default_ok)

    verifier._FnVerifier.use = buggy
    try:
        rng, envs, found, accepted = random.Random(11), scenarios(), 0, 0
        gen = Gen(rng)
        for i in range(n):
            p = gen.program(i)
            if not verify(p):
                accepted += 1
                if any(run(p, "reasoned", e)["status"] == "unhandled" for e in envs):
                    found += 1
    finally:
        verifier._FnVerifier.use = original
    out = {"planted_bug_programs_accepted": accepted, "planted_bug_violations_found": found}
    print(json.dumps(out, indent=2))
    return out


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--weakened":
        weakened_check()
    else:
        main(int(sys.argv[1]) if len(sys.argv) > 1 else 5000)
