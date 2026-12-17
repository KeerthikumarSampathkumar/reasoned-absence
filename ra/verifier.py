"""The Reasoned Absence verifier.

For every function it tracks, at each program point, which reasons each
variable may be absent for (and where each possibility came from). It rejects
a program unless:

1. every use of a value that may be absent is either preceded by a check
   (if_present / match / while_present) or covered by the function's
   boundary policy for *every* possible reason;
2. every match handles every possible reason (exhaustiveness);
3. absent values are never passed to, stored in, or returned as a type that
   does not allow that reason;
4. a 'propagate' rule is only used when the function's return type declares
   that reason;
5. Pending fields are only treated as present in phases after the one that
   sets them.

The analysis is a standard forward dataflow analysis (like a bytecode
verifier), so it runs in time roughly linear in program size.
"""
from __future__ import annotations
from dataclasses import dataclass
from .ir import Program, Fn, T
from .policy import validate_policy, PolicyError

PRIMS = {"str", "int"}
# Implementation limits, as in WebAssembly validators: they bound the work a
# hostile program can force the verifier to do.
MAX_STATEMENTS = 50_000
MAX_VARIABLES = 2_000
MAX_DEPTH = 64
MAX_LOOP_PASSES = 64


@dataclass(frozen=True)
class VError:
    fn: str
    loc: str
    msg: str

    def __str__(self):
        return f"[{self.loc}] {self.msg}"


def _desc(kinds: dict) -> str:
    return ", ".join(f"absent({k}) from {o}" for k, o in sorted(kinds.items()))


class _FnVerifier:
    def __init__(self, prog: Program, fn: Fn, errors: set):
        self.p, self.fn, self.errors = prog, fn, errors
        self.policy = fn.policy or {}

    def err(self, loc, msg):
        self.errors.add(VError(self.fn.name, loc, msg))

    # ---- state helpers -------------------------------------------------
    @staticmethod
    def merge(a, b):
        if a is None:
            return b
        if b is None:
            return a
        out = {}
        for v in a.keys() & b.keys():
            (ta, ka), (tb, kb) = a[v], b[v]
            kinds = dict(kb)
            kinds.update(ka)
            out[v] = (ta, kinds)
        return out

    def lookup(self, st, var, loc):
        if var not in st:
            self.err(loc, f"variable '{var}' is not defined on every path here")
            return None
        return st[var]

    def field_type(self, tname, field, loc):
        cls = self.p.classes.get(tname)
        if not cls or field not in cls.fields:
            self.err(loc, f"type {tname} has no field '{field}'")
            return None
        ft = cls.fields[field]
        kinds = set(ft.kinds)
        if "Pending" in kinds and ft.pending_until:
            if self.p.phase_index(self.fn.phase) > self.p.phase_index(ft.pending_until):
                kinds.discard("Pending")   # safely past the phase that sets it
        return ft, kinds

    def use(self, st, var, loc, what, default_ok):
        """Check a use (dereference) of `var`. Returns the updated state."""
        info = self.lookup(st, var, loc)
        if info is None:
            return st
        tname, kinds = info
        if not kinds:
            return st
        uncovered, exits_all = {}, True
        for k, origin in kinds.items():
            rule = self.policy.get(k)
            if rule is None:
                uncovered[k] = origin
                continue
            action = rule["action"]
            if action == "default":
                exits_all = False
                if not default_ok:
                    uncovered[k] = origin
                    self.err(loc, f"policy 'default' for {k} cannot supply a value "
                                  f"for {what} (default values are strings)")
            elif action == "propagate" and k not in self.fn.ret.kinds:
                self.err(loc, f"policy propagates {k} but the return type of "
                              f"{self.fn.name} does not declare absent({k})")
        if uncovered:
            self.err(loc, f"{what}: '{var}' may be {_desc(uncovered)}; "
                          f"check it or add a boundary policy for "
                          f"{', '.join(sorted(uncovered))}")
        if exits_all:
            st[var] = (tname, {})   # absent paths left the function
        return st

    def fits(self, kinds: dict, target: T, loc, what):
        bad = {k: o for k, o in kinds.items() if k not in target.kinds}
        if bad:
            self.err(loc, f"{what} expects {target.name}"
                          f"{' or absent(' + ','.join(sorted(target.kinds)) + ')' if target.kinds else ' (always present)'}"
                          f" but value may be {_desc(bad)}")

    # ---- statements ------------------------------------------------------
    def block(self, st, stmts, prefix):
        for i, s in enumerate(stmts):
            if st is None:
                break
            st = self.stmt(st, s, f"{prefix}{i}")
        return st

    # expected shape of each statement: (arity, positions that must be strings,
    # position that must be a list, position that must be a dict)
    SHAPES = {"const": (4, (1, 2), None, None), "absent": (5, (1, 2, 3), None, None),
              "copy": (3, (1, 2), None, None), "new": (4, (1, 2), None, 3),
              "get": (4, (1, 2, 3), None, None), "set": (4, (1, 2, 3), None, None),
              "len": (3, (1, 2), None, None), "add": (4, (1, 2, 3), None, None),
              "call": (4, (2,), 3, None), "return": (2, (1,), None, None),
              "if_present": (4, (1,), 2, None), "match": (3, (1,), None, 2),
              "while_present": (3, (1,), 2, None)}

    def stmt(self, st, s, loc):
        """Hostile code may contain malformed statements: reject, never crash."""
        shape = self.SHAPES.get(s[0]) if isinstance(s, (tuple, list)) and s else None
        ok = shape is not None and len(s) == shape[0] \
            and all(isinstance(s[i], str) for i in shape[1]) \
            and (shape[2] is None or isinstance(s[shape[2]], list)) \
            and (shape[3] is None or isinstance(s[shape[3]], dict))
        if s and s[0] == "if_present" and ok:
            ok = isinstance(s[3], list)
        if not ok:
            self.err(loc, f"malformed statement {str(s)[:60]}; rejected")
            return st
        try:
            return self._stmt(st, s, loc)
        except (TypeError, ValueError, KeyError, AttributeError) as e:
            self.err(loc, f"malformed statement ({type(e).__name__}); rejected")
            return st

    def _stmt(self, st, s, loc):
        op = s[0]
        if op == "const":
            _, dst, tname, _v = s
            st[dst] = (tname, {})
        elif op == "absent":
            _, dst, tname, kind, _m = s
            st[dst] = (tname, {kind: f"absent at {loc}"})
        elif op == "copy":
            _, dst, src = s
            info = self.lookup(st, src, loc)
            if info:
                st[dst] = info
        elif op == "new":
            _, dst, cname, vals = s
            cls = self.p.classes.get(cname)
            if not cls:
                self.err(loc, f"unknown class {cname}")
                return st
            for f, ft in cls.fields.items():
                # Phase-adjusted: past the phase that sets a Pending field, it counts as present.
                kinds = self.field_type(cname, f, loc)[1]
                if f in vals:
                    info = self.lookup(st, vals[f], loc)
                    if info:
                        self.fits(info[1], T(ft.name, frozenset(kinds)), loc, f"field {cname}.{f}")
                elif not ({"Pending", "NotApplicable"} & kinds):
                    self.err(loc, f"field {cname}.{f} is always-present and must be set")
            st[dst] = (cname, {})
        elif op == "get":
            _, dst, obj, f = s
            info = self.lookup(st, obj, loc)
            if not info:
                return st
            r = self.field_type(info[0], f, loc)
            if not r:
                return st
            ft, kinds = r
            st = self.use(st, obj, loc, f"reading {obj}.{f}", ft.name == "str")
            st[dst] = (ft.name, {k: f"field {info[0]}.{f} read at {loc}" for k in kinds})
        elif op == "set":
            _, obj, f, src = s
            info = self.lookup(st, obj, loc)
            sinfo = self.lookup(st, src, loc)
            if not info or not sinfo:
                return st
            r = self.field_type(info[0], f, loc)
            if not r:
                return st
            st = self.use(st, obj, loc, f"writing {obj}.{f}", True)
            # In a phase after the one that sets a Pending field, the field is treated as
            # present, so it must not be written as absent(Pending) again.
            self.fits(sinfo[1], T(r[0].name, frozenset(r[1])), loc, f"field {info[0]}.{f}")
        elif op == "len":
            _, dst, src = s
            st = self.use(st, src, loc, f"length of {src}", True)
            st[dst] = ("int", {})
        elif op == "add":
            _, dst, a, b = s
            st = self.use(st, a, loc, f"adding {a}", False)
            st = self.use(st, b, loc, f"adding {b}", False)
            st[dst] = ("int", {})
        elif op == "call":
            _, dst, fname, args = s
            callee = self.p.fns.get(fname)
            if not callee:
                self.err(loc, f"unknown function {fname}")
                return st
            for (pname, ptype), a in zip(callee.params, args):
                info = self.lookup(st, a, loc)
                if info:
                    self.fits(info[1], ptype, loc, f"parameter '{pname}' of {fname}")
            if dst:
                if callee.legacy:
                    kinds = {"Unknown": f"unchecked function {fname} at {loc}"}
                else:
                    kinds = {k: f"{fname}() at {loc}" for k in callee.ret.kinds}
                st[dst] = (callee.ret.name, kinds)
        elif op == "return":
            _, var = s
            info = self.lookup(st, var, loc)
            if info:
                self.fits(info[1], self.fn.ret, loc, f"return value of {self.fn.name}")
            return None
        elif op == "if_present":
            _, var, then_b, else_b = s
            info = self.lookup(st, var, loc)
            if not info:
                return st
            t_st = dict(st)
            t_st[var] = (info[0], {})
            t_out = self.block(t_st, then_b, f"{loc}.then.")
            e_out = self.block(dict(st), else_b, f"{loc}.else.")
            return self.merge(t_out, e_out)
        elif op == "match":
            _, var, branches = s
            info = self.lookup(st, var, loc)
            if not info:
                return st
            tname, kinds = info
            if "present" not in branches:
                self.err(loc, f"match on '{var}' has no 'present' branch")
            missing = [k for k in kinds if k not in branches]
            if missing and "_" not in branches:
                self.err(loc, f"match on '{var}' does not handle "
                              f"{_desc({k: kinds[k] for k in missing})}")
            out = None
            for key, blk in branches.items():
                b_st = dict(st)
                if key == "present":
                    b_st[var] = (tname, {})
                elif key == "_":
                    b_st[var] = (tname, {k: kinds[k] for k in missing})
                else:
                    b_st[var] = (tname, {key: kinds.get(key, f"match at {loc}")})
                out = self.merge(out, self.block(b_st, blk, f"{loc}.{key}."))
            return out
        elif op == "while_present":
            _, var, body = s
            info = self.lookup(st, var, loc)
            if not info:
                return st
            # Iterate to a fixpoint: the state after the loop must cover every number of passes.
            # The kinds only grow, so this settles; if it has not settled within the limit, the
            # loop is rejected rather than accepted on an unfinished analysis. (Until December
            # 2026 the loop stopped after 25 passes and accepted the program anyway, which was
            # unsound for long chains of copies: see tests/loop_fixpoint_test.py.)
            cur = st
            for _ in range(MAX_LOOP_PASSES):
                inside = dict(cur)
                inside[var] = (cur[var][0], {})
                after = self.block(inside, body, f"{loc}.body.")
                nxt = self.merge(cur, after)
                if repr(sorted(nxt.items())) == repr(sorted(cur.items())):
                    return cur
                cur = nxt
            self.err(loc, f"analysis of the loop on '{var}' did not settle within "
                          f"{MAX_LOOP_PASSES} passes; rejected")
            return cur
        else:
            self.err(loc, f"unknown statement {op}")
        return st

    def run(self):
        st = {p: (t.name, {k: f"parameter '{p}'" for k in t.kinds})
              for p, t in self.fn.params}
        self.block(st, self.fn.body, f"{self.fn.name}:")


def _measure(stmts, depth=0, names=None):
    """Count statements and distinct variable names; None if nested too deep."""
    if depth > MAX_DEPTH:
        return None
    names = set() if names is None else names
    count = 0
    for s in stmts:
        if not isinstance(s, (tuple, list)) or not s:
            continue
        count += 1
        if count > MAX_STATEMENTS:
            return count, len(names)
        if len(s) > 1 and isinstance(s[1], str):
            names.add(s[1])
        for part in s[2:]:
            blocks = part.values() if isinstance(part, dict) and s[0] == "match" else \
                [part] if isinstance(part, list) and part and isinstance(part[0], (tuple, list)) else []
            for b in blocks:
                r = _measure(b, depth + 1, names)
                if r is None:
                    return None
                count += r[0]
    return count, len(names)


def verify(program: Program) -> list:
    """Return a sorted list of verification errors (empty list = accepted)."""
    errors: set = set()
    for fn in program.fns.values():
        try:
            validate_policy(fn.policy)
        except PolicyError as e:
            errors.add(VError(fn.name, f"{fn.name}:policy", f"invalid policy: {e}"))
            continue
        if fn.native or fn.legacy:
            continue
        size = _measure(fn.body)
        if size is None or size[0] > MAX_STATEMENTS or size[1] > MAX_VARIABLES:
            errors.add(VError(fn.name, f"{fn.name}:limits",
                              f"function exceeds verifier limits ({MAX_STATEMENTS} statements, "
                              f"{MAX_VARIABLES} variables, nesting {MAX_DEPTH}); rejected"))
            continue
        _FnVerifier(program, fn, errors).run()
    return sorted(errors, key=lambda e: (e.loc, e.msg))
