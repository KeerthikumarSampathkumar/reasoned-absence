"""Run every example program through the verifier and both interpreters."""
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ra.verifier import verify          # noqa: E402
from ra.runtime import run              # noqa: E402
from examples.corpus import CORPUS, scenarios  # noqa: E402


def count_stmts(stmts):
    n, checks = 0, 0
    for s in stmts:
        n += 1
        if s[0] in ("match", "if_present", "while_present"):
            checks += 1
            blocks = s[2].values() if s[0] == "match" else [b for b in s[2:] if isinstance(b, list)]
            for b in blocks:
                bn, bc = count_stmts(b)
                n, checks = n + bn, checks + bc
    return n, checks


def main():
    envs = scenarios()
    rows = []
    for pid, title, purpose, expected, program in CORPUS:
        errs = verify(program)
        verdict = "accept" if not errs else "reject"
        base = Counter()
        base_sample = ""
        for env in envs:
            r = run(program, "baseline", env)
            base[r["status"]] += 1
            if r["status"] == "crash" and not base_sample:
                base_sample = r["detail"]
        ra = Counter()
        ra_samples = {}
        for env in envs:
            r = run(program, "reasoned", env)
            ra[r["status"]] += 1
            if r["status"] != "ok" or r["detail"]:
                ra_samples.setdefault(r["status"], r["detail"])
        stmts, checks = count_stmts(program.fns["main"].body)
        rows.append({
            "id": pid, "title": title, "purpose": purpose,
            "expected": expected, "verdict": verdict, "as_expected": verdict == expected,
            "verifier_errors": [str(e) for e in errs],
            "baseline": dict(base), "baseline_crash_example": base_sample,
            # In the real system rejected code never runs; we still run it
            # unverified so the quality of the error message can be compared.
            "reasoned_if_loaded": dict(ra), "reasoned_examples": ra_samples,
            "main_statements": stmts, "inline_checks": checks,
            "policy_rules": len(program.fns["main"].policy or {}),
        })

    accepted = [r for r in rows if r["verdict"] == "accept"]
    summary = {
        "programs": len(rows), "scenarios_per_program": len(envs),
        "verdicts_as_expected": sum(r["as_expected"] for r in rows),
        "accepted": len(accepted),
        "accepted_unhandled_runs": sum(r["reasoned_if_loaded"].get("unhandled", 0) for r in accepted),
        "accepted_baseline_crash_runs": sum(r["baseline"].get("crash", 0) for r in accepted),
        "rejected_that_crash_in_baseline": sum(1 for r in rows if r["verdict"] == "reject" and r["baseline"].get("crash")),
        "rejected": len(rows) - len(accepted),
    }
    os.makedirs("results", exist_ok=True)
    with open("results/corpus_results.json", "w") as f:
        json.dump({"summary": summary, "programs": rows}, f, indent=2)

    print(f"{'id':5} {'verdict':7} {'ok?':4} {'baseline (crash/ok/stop)':26} {'reasoned (unhandled/stop/ok)':30} title")
    for r in rows:
        b, a = r["baseline"], r["reasoned_if_loaded"]
        print(f"{r['id']:5} {r['verdict']:7} {'yes' if r['as_expected'] else 'NO':4} "
              f"{b.get('crash',0):>3}/{b.get('ok',0):>3}/{b.get('stop',0):>3}{'':15} "
              f"{a.get('unhandled',0):>3}/{a.get('stop',0):>3}/{a.get('ok',0):>3}{'':18} {r['title']}")
    print(json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    main()
