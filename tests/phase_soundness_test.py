"""Regression tests: Pending fields after their phase.

Found while writing the formal core (docs/FORMAL_CORE.md). In a phase after the one that sets
a Pending field, the checker treats the field as present. Three programs reached an unhandled
absence that way:

1. code in a later phase wrote absent(Pending) into the field again (the checker allowed it);
2. the field belonged to an object nested inside a phased function's argument (the runtime's
   phase-boundary check looked only at the argument's own fields);
3. the object was returned by a call instead of passed in (the boundary check never saw it).

Now the checker rejects case 1, and the runtime checks the field when it is read, so cases 2
and 3 end in an explained stop. The rule tested: an accepted program never reaches an
unhandled absence.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ra.ir import Program, Cls, Fn, ty  # noqa: E402
from ra.verifier import verify  # noqa: E402
from ra.runtime import run  # noqa: E402

Z = [("const", "z", "int", "0"), ("return", "z")]


def rewrite_in_later_phase():
    classes = {"App": Cls("App", {"db": ty("str", until="Startup")})}
    return Program("rewrite", classes, {
        "setup": Fn("setup", [("a", ty("App"))], ty("int"),
                    [("const", "d", "str", "conn"), ("set", "a", "db", "d")] + Z, phase="Startup"),
        "handle": Fn("handle", [("a", ty("App"))], ty("int"),
                     [("absent", "x", "str", "Pending", "cleared"), ("set", "a", "db", "x"),
                      ("get", "y", "a", "db"), ("len", "n", "y"), ("return", "n")], phase="Running"),
        "main": Fn("main", [], ty("int"), [("new", "a", "App", {}), ("call", None, "setup", ["a"]),
                                           ("call", "r", "handle", ["a"]), ("return", "r")])})


def nested_object():
    classes = {"Config": Cls("Config", {"db": ty("str", until="Startup")}),
               "App": Cls("App", {"cfg": ty("Config")})}
    return Program("nested", classes, {
        "setup": Fn("setup", [("a", ty("App"))], ty("int"), list(Z), phase="Startup"),
        "handle": Fn("handle", [("a", ty("App"))], ty("int"),
                     [("get", "c", "a", "cfg"), ("get", "y", "c", "db"), ("len", "n", "y"), ("return", "n")],
                     phase="Running"),
        "main": Fn("main", [], ty("int"), [("new", "c", "Config", {}), ("new", "a", "App", {"cfg": "c"}),
                                           ("call", None, "setup", ["a"]), ("call", "r", "handle", ["a"]),
                                           ("return", "r")])})


def returned_object():
    classes = {"Config": Cls("Config", {"db": ty("str", until="Startup")})}
    return Program("returned", classes, {
        "make": Fn("make", [], ty("Config"), [("new", "c", "Config", {}), ("return", "c")], phase="Construct"),
        "handle": Fn("handle", [], ty("int"),
                     [("call", "c", "make", []), ("get", "y", "c", "db"), ("len", "n", "y"), ("return", "n")],
                     phase="Running"),
        "main": Fn("main", [], ty("int"), [("call", "r", "handle", []), ("return", "r")])})


failures = []
for name, build, expect_rejected in [("rewrite in a later phase", rewrite_in_later_phase, True),
                                     ("object nested in an argument", nested_object, False),
                                     ("object returned by a call", returned_object, False)]:
    prog = build()
    errs = verify(prog)
    status = run(prog, "reasoned", {})["status"]
    if not errs and status == "unhandled":
        failures.append(f"{name}: accepted, then reached an unhandled absence")
    if expect_rejected and not errs:
        failures.append(f"{name}: should be rejected by the checker")
    print(f"{name:30} checker: {len(errs)} error(s); run: {status}")

print("PASS" if not failures else "FAIL\n  " + "\n  ".join(failures))
sys.exit(1 if failures else 0)
