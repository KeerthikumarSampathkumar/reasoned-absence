"""Regression test: loop analysis must reach a fixpoint or reject.

Found while writing the formal core (docs/FORMAL_CORE.md): the checker analysed a
while_present loop for at most 25 passes and then accepted the program even if its analysis
had not settled. An absence that spreads one variable further on each pass, through a chain of
more than 25 copies, was therefore missed: the program was accepted and then reached an
unhandled absence when run. The randomised soundness test never generated such a chain.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ra.ir import Program, Cls, Fn, ty  # noqa: E402
from ra.verifier import verify, MAX_LOOP_PASSES  # noqa: E402
from ra.runtime import run  # noqa: E402


def chain_program(n: int, guard_use: bool) -> Program:
    """A loop over a list of n+2 nodes that moves a planted absence one copy further per pass."""
    classes = {"Node": Cls("Node", {"next": ty("Node", "End")})}
    body = [("absent", "last", "Node", "End", "end of list")]
    prev = "last"
    for i in range(n + 2):
        body.append(("new", f"n{i}", "Node", {"next": prev}))
        prev = f"n{i}"
    body += [("copy", "cur", prev)] + [("const", f"y{i}", "str", "ok") for i in range(n + 1)]
    loop = [("copy", f"y{i}", f"y{i-1}") for i in range(n, 0, -1)]
    loop += [("absent", "y0", "str", "NotFound", "planted"), ("get", "cur", "cur", "next")]
    body.append(("while_present", "cur", loop))
    if guard_use:
        body.append(("if_present", f"y{n}", [("len", "out", f"y{n}"), ("return", "out")],
                     [("const", "z", "int", "0"), ("return", "z")]))
    else:
        body += [("len", "out", f"y{n}"), ("return", "out")]
    return Program(f"chain{n}", classes, {"main": Fn("main", [], ty("int"), body)})


failures = []
for n in (5, 24, 30, 60):
    unsafe = chain_program(n, guard_use=False)
    errs = verify(unsafe)
    outcome = run(unsafe, "reasoned", {})["status"]
    # Soundness: an accepted program must never reach an unhandled absence.
    if not errs and outcome == "unhandled":
        failures.append(f"n={n}: accepted, then reached an unhandled absence")
    if not errs:
        failures.append(f"n={n}: unsafe use after the loop was accepted")
    safe = chain_program(n, guard_use=True)
    safe_errs = verify(safe)
    if n < MAX_LOOP_PASSES - 2 and safe_errs:
        failures.append(f"n={n}: guarded program rejected: {safe_errs[0]}")
    print(f"n={n:3}  unsafe: {len(errs)} error(s), runs to '{outcome}';  guarded: {len(safe_errs)} error(s)")

print("PASS" if not failures else "FAIL\n  " + "\n  ".join(failures))
sys.exit(1 if failures else 0)
