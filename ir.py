"""Reasoned Absence: a small intermediate representation (IR) for experiments.

A program is a set of classes and functions. Function bodies are lists of
statements (tuples). The same IR is run by two interpreters:

* baseline  - ordinary null semantics: every absence is a plain null, and using
              a null crashes with a NullPointerException-style error.
* reasoned  - Reasoned Absence semantics: absence carries a reason ("kind") and
              an origin, and boundary policies decide what happens.

Statements
----------
("const",  dst, tname, value)            dst := literal
("absent", dst, tname, kind, msg)        dst := absent(kind)
("copy",   dst, src)                     dst := src
("new",    dst, cls, {field: var})       dst := new object
("get",    dst, obj, field)              dst := obj.field          (uses obj)
("set",    obj, field, src)              obj.field := src          (uses obj)
("len",    dst, src)                     dst := length of string   (uses src)
("add",    dst, a, b)                    dst := a + b              (uses a, b)
("call",   dst, fname, [args])           dst := fname(args)  (dst may be None)
("if_present", var, then_block, else_block)
("match",  var, {"present": blk, kind: blk, ..., "_": blk})
("while_present", var, body)
("return", var)
"""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Callable, Optional
import hashlib
import json

# The standard, cross-language set of reasons a value can be absent.
STANDARD_KINDS = frozenset({
    "NotFound",       # looked for it, it does not exist
    "Pending",        # will be set in a later, named phase
    "NotApplicable",  # legitimately has no value
    "End",            # structural terminator (end of list, leaf)
    "Unavailable",    # exists elsewhere but could not be loaded
    "Withheld",       # exists but hidden (permissions, privacy)
    "Released",       # was present, deliberately cleared
    "Failed",         # producing it went wrong
    "Unknown",        # came from unchecked / legacy code as a plain null
})


@dataclass(frozen=True)
class T:
    """A type: a name plus the set of reasons it may be absent.

    kinds == frozenset() means "always present" (non-null)."""
    name: str
    kinds: frozenset = frozenset()
    pending_until: Optional[str] = None   # phase after which a Pending field is set


def ty(name: str, *kinds: str, until: Optional[str] = None) -> T:
    ks = frozenset(kinds)
    if until:
        ks = ks | {"Pending"}
    bad = ks - STANDARD_KINDS
    if bad:
        raise ValueError(f"unknown absence kinds {sorted(bad)}")
    return T(name, ks, until)


@dataclass
class Cls:
    name: str
    fields: dict  # field name -> T


@dataclass
class Fn:
    name: str
    params: list            # list of (name, T)
    ret: T
    body: list = field(default_factory=list)
    policy: Optional[dict] = None   # kind -> {"action": ..., ...}; see policy.py
    phase: Optional[str] = None     # lifecycle phase this function runs in
    legacy: bool = False            # unchecked code: may return a plain null
    native: Optional[Callable] = None  # Python implementation (env, rt, *args)


@dataclass
class Program:
    name: str
    classes: dict
    fns: dict
    entry: str = "main"
    phases: list = field(default_factory=lambda: ["Construct", "Startup", "Running"])

    def phase_index(self, p: Optional[str]) -> int:
        return self.phases.index(p) if p in self.phases else 0


def canonical(program: Program) -> str:
    """Canonical text of a program's checked code, used for hashing."""
    def t(x: T):
        return [x.name, sorted(x.kinds), x.pending_until]

    data = {
        "classes": {c: {f: t(ft) for f, ft in cl.fields.items()}
                    for c, cl in sorted(program.classes.items())},
        "fns": {n: {"params": [[p, t(pt)] for p, pt in f.params],
                    "ret": t(f.ret), "body": f.body, "policy": f.policy,
                    "phase": f.phase, "legacy": f.legacy,
                    "native": bool(f.native)}
                for n, f in sorted(program.fns.items())},
        "entry": program.entry, "phases": program.phases,
    }
    return json.dumps(data, sort_keys=True, default=list)


def program_hash(program: Program) -> str:
    return hashlib.sha256(canonical(program).encode()).hexdigest()
