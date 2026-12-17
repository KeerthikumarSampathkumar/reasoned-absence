"""Interpreters for the IR.

mode="baseline"  ordinary null semantics (like Java, C#, JavaScript):
                 every absence is a plain null; using it crashes.
mode="reasoned"  Reasoned Absence semantics: absent values carry a reason and
                 an origin; boundary policies decide what happens; legacy code
                 is wrapped by a boundary adapter; phase boundaries are checked.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from .ir import Program, Fn


@dataclass
class Obj:
    cls: str
    fields: dict = field(default_factory=dict)

    def __repr__(self):
        return f"{self.cls}{self.fields}"


@dataclass
class Absent:
    kind: str
    origin: str
    msg: str = ""

    def __repr__(self):
        return f"absent({self.kind})"


class NullCrash(Exception):          # baseline: a NullPointerException
    pass


class UnhandledAbsence(Exception):   # reasoned: would be a soundness bug
    pass


class ControlledStop(Exception):     # reasoned: a deliberate, explained stop
    pass


class _Return(Exception):
    def __init__(self, value):
        self.value = value


class StepLimit(Exception):
    pass


class Runtime:
    def __init__(self, program: Program, mode: str, env: dict, max_steps=20000):
        assert mode in ("baseline", "reasoned")
        self.p, self.mode, self.env = program, mode, env
        self.steps, self.max_steps = 0, max_steps
        self._native_ctx = ""

    # ---- helpers for native functions ---------------------------------
    def absent(self, kind, msg=""):
        a = Absent(kind, self._native_ctx, msg)
        return None if self.mode == "baseline" else a

    def obj(self, cls, **fields):
        o = Obj(cls)
        for k, v in fields.items():
            if isinstance(v, Absent):
                v.origin = v.origin or self._native_ctx
            o.fields[k] = v
        return o

    # ---- core ------------------------------------------------------------
    def is_absent(self, v):
        return v is None if self.mode == "baseline" else isinstance(v, Absent)

    def use(self, fn: Fn, v, var, loc, default_ok):
        """Use (dereference) v. Returns (present_value, default_value_or_None)."""
        if not self.is_absent(v):
            return v, None
        if self.mode == "baseline":
            raise NullCrash(f"NullPointerException at {loc}: '{var}' is null")
        rule = (fn.policy or {}).get(v.kind)
        where = f"absent({v.kind}) from {v.origin}" + (f" ({v.msg})" if v.msg else "")
        if rule is None:
            raise UnhandledAbsence(f"unhandled use of '{var}' at {loc}: {where}")
        action = rule["action"]
        if action == "default":
            if not default_ok:
                raise UnhandledAbsence(f"default cannot apply at {loc}: {where}")
            return None, rule["value"]
        if action == "propagate":
            raise _Return(Absent(v.kind, f"{v.origin} -> propagated by {fn.name}", v.msg))
        raise ControlledStop(f"stopped deliberately at {loc}: {rule['message']} [{where}]")

    def call(self, fname, args, loc):
        fn = self.p.fns[fname]
        if self.mode == "reasoned" and fn.phase:
            self.check_phase(fn, args, loc)
        if fn.native:
            self._native_ctx = f"{fname}() called at {loc}"
            res = fn.native(self.env, self, *args)
            if fn.legacy and res is None and self.mode == "reasoned":
                # boundary adapter: a plain null from unchecked code becomes an
                # explained absence instead of an anonymous null
                res = Absent("Unknown", f"unchecked function {fname}() returned null at {loc}")
            return res
        frame = {p: a for (p, _), a in zip(fn.params, args)}
        try:
            self.block(fn, frame, fn.body, f"{fname}:")
        except _Return as r:
            return r.value
        return "()"

    def check_phase(self, fn, args, loc):
        """Fail early at a phase boundary if a Pending field was never set."""
        idx = self.p.phase_index(fn.phase)
        for a in args:
            if not isinstance(a, Obj):
                continue
            for f, ft in self.p.classes[a.cls].fields.items():
                if ft.pending_until and idx > self.p.phase_index(ft.pending_until):
                    v = a.fields.get(f)
                    if isinstance(v, Absent) and v.kind == "Pending":
                        raise ControlledStop(
                            f"stopped at phase boundary before {fn.name} ({fn.phase}): "
                            f"{a.cls}.{f} was never set during {ft.pending_until} "
                            f"[absent(Pending) from {v.origin}]")

    def check_pending_read(self, fn, obj, f, v, loc):
        """Read barrier: a field Pending until a phase that has passed must have been set.

        The checker treats such a field as present in later phases. The phase-boundary check
        above only looks at the direct fields of a phased function's arguments, so an object
        reached another way (nested inside another, or returned by a call) is checked here,
        when the field is read. A missing value becomes an explained stop, never an unhandled
        absence. (Added December 2026, found while writing docs/FORMAL_CORE.md.)"""
        ft = self.p.classes[obj.cls].fields[f]
        if not ft.pending_until or not isinstance(v, Absent) or v.kind != "Pending":
            return
        if self.p.phase_index(fn.phase) > self.p.phase_index(ft.pending_until):
            raise ControlledStop(
                f"stopped at {loc}: {obj.cls}.{f} was never set during {ft.pending_until} "
                f"[absent(Pending) from {v.origin}]")

    def block(self, fn, env, stmts, prefix):
        for i, s in enumerate(stmts):
            self.stmt(fn, env, s, f"{prefix}{i}")

    def stmt(self, fn, env, s, loc):
        self.steps += 1
        if self.steps > self.max_steps:
            raise StepLimit()
        op = s[0]
        if op == "const":
            env[s[1]] = s[3]
        elif op == "absent":
            env[s[1]] = None if self.mode == "baseline" else Absent(s[3], f"absent at {loc}", s[4])
        elif op == "copy":
            env[s[1]] = env[s[2]]
        elif op == "new":
            _, dst, cname, vals = s
            o = Obj(cname)
            for f, ft in self.p.classes[cname].fields.items():
                if f in vals:
                    o.fields[f] = env[vals[f]]
                else:
                    # Past the phase that sets a Pending field, it can no longer start Pending
                    # (the checker then requires NotApplicable): see docs/FORMAL_CORE.md, section 4.
                    past = ft.pending_until and \
                        self.p.phase_index(fn.phase) > self.p.phase_index(ft.pending_until)
                    kind = "Pending" if "Pending" in ft.kinds and not past else "NotApplicable"
                    o.fields[f] = None if self.mode == "baseline" else \
                        Absent(kind, f"new {cname} at {loc}", f"field {f} not set")
            env[dst] = o
        elif op == "get":
            _, dst, obj, f = s
            ftype = self.p.classes[self._cls_of(env[obj], obj, fn, f)].fields[f].name \
                if not self.is_absent(env[obj]) else self._field_type_guess(f)
            val, dflt = self.use(fn, env[obj], obj, loc, ftype == "str")
            env[dst] = dflt if val is None else val.fields[f]
            if val is not None and self.mode == "reasoned":
                self.check_pending_read(fn, val, f, env[dst], loc)
        elif op == "set":
            _, obj, f, src = s
            val, dflt = self.use(fn, env[obj], obj, loc, True)
            if val is not None:
                val.fields[f] = env[src]
        elif op == "len":
            _, dst, src = s
            val, dflt = self.use(fn, env[src], src, loc, True)
            env[dst] = len(dflt if val is None else val)
        elif op == "add":
            _, dst, a, b = s
            va, _ = self.use(fn, env[a], a, loc, False)
            vb, _ = self.use(fn, env[b], b, loc, False)
            env[dst] = va + vb
        elif op == "call":
            _, dst, fname, args = s
            res = self.call(fname, [env[a] for a in args], loc)
            if dst:
                env[dst] = res
        elif op == "return":
            raise _Return(env[s[1]])
        elif op == "if_present":
            _, var, then_b, else_b = s
            if not self.is_absent(env[var]):
                self.block(fn, env, then_b, f"{loc}.then.")
            else:
                self.block(fn, env, else_b, f"{loc}.else.")
        elif op == "match":
            _, var, branches = s
            v = env[var]
            if not self.is_absent(v):
                key = "present"
            elif self.mode == "baseline":
                # a plain null cannot say why it is null: take the generic branch
                others = [k for k in branches if k != "present"]
                if "_" in branches:
                    key = "_"
                elif others:
                    key = others[0]
                else:
                    return          # behaves like `if (x != null) { ... }`
            else:
                key = v.kind if v.kind in branches else "_"
                if key not in branches:
                    raise UnhandledAbsence(f"match at {loc} has no branch for absent({v.kind})")
            self.block(fn, env, branches[key], f"{loc}.{key}.")
        elif op == "while_present":
            _, var, body = s
            while not self.is_absent(env[var]):
                self.block(fn, env, body, f"{loc}.body.")
        else:
            raise ValueError(op)

    def _cls_of(self, v, name, fn, f):
        if not isinstance(v, Obj):
            raise TypeError(f"'{name}' is not an object")
        return v.cls

    def _field_type_guess(self, f):
        for c in self.p.classes.values():
            if f in c.fields:
                return c.fields[f].name
        return "?"


def run(program: Program, mode: str, env: dict) -> dict:
    rt = Runtime(program, mode, env)
    try:
        value = rt.call(program.entry, [], "start")
        if isinstance(value, Absent):
            return {"status": "ok", "value": repr(value), "detail": f"returned absent({value.kind}) from {value.origin}"}
        return {"status": "ok", "value": value, "detail": ""}
    except NullCrash as e:
        return {"status": "crash", "value": None, "detail": str(e)}
    except UnhandledAbsence as e:
        return {"status": "unhandled", "value": None, "detail": str(e)}
    except ControlledStop as e:
        return {"status": "stop", "value": None, "detail": str(e)}
    except StepLimit:
        return {"status": "timeout", "value": None, "detail": "step limit"}
