"""Measures 1-3 of ../PLAN.md from ../results/raw.json.

    python3 analyze.py

Writes ../results/summary.json (counts, coverage) and ../results/sample.json (the uncovered
alarms drawn for hand classification, with the code around each). The draw uses seed 20261228
on the uncovered alarms sorted by project, file, line and column, so it is reproducible.
"""
import json
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "..", "results")
raw = json.load(open(os.path.join(RES, "raw.json")))
RULES = ["no-absent-cast", "no-absent-in-string", "no-absent-in-unknown"]
RELATED = {"@typescript-eslint/restrict-template-expressions", "@typescript-eslint/restrict-plus-operands",
           "@typescript-eslint/no-unsafe-type-assertion"}
SEED, SAMPLE = 20261228, 30


def nonblank(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return sum(1 for line in f if line.strip())


summary = {"tools": raw["tools"], "projects": [], "rules": {}}


def real(m):
    """Drop ESLint's notices for rules named in the projects' own eslint-disable comments but not
    loaded here ("Definition for rule ... was not found"): they are not reports by either tool."""
    return not m["message"].startswith("Definition for rule")


for p in raw["projects"]:
    p["notices_dropped"] = sum(not real(m) for m in p["run_a"] + p["run_b"])
    p["run_a"] = [m for m in p["run_a"] if real(m) and m["rule"].startswith("reasoned-absence/")]
    p["run_b"] = [m for m in p["run_b"] if real(m) and m["rule"].startswith("@typescript-eslint/")]
alarms = []
for p in raw["projects"]:
    work = os.path.join(HERE, "work", p["project"])
    files = json.load(open(os.path.join(work, "tsconfig.scan.json")))["files"]
    lines = sum(nonblank(os.path.join(work, f)) for f in files)
    b_any = {(m["file"], m["line"]) for m in p["run_b"]}
    b_related = {(m["file"], m["line"]) for m in p["run_b"] if m["rule"] in RELATED}
    per_rule = {}
    for m in p["run_a"]:
        rule = m["rule"].split("/")[-1]
        key = (m["file"], m["line"])
        alarm = dict(m, rule=rule, project=p["project"], covered=key in b_any, covered_related=key in b_related,
                     b_rules_on_line=sorted({x["rule"] for x in p["run_b"] if (x["file"], x["line"]) == key}))
        alarms.append(alarm)
        per_rule[rule] = per_rule.get(rule, 0) + 1
    summary["projects"].append({"project": p["project"], "files": len(files), "nonblank_lines": lines,
                                "unresolved_imports": p["unresolved_imports"], "alarms": per_rule,
                                "notices_dropped": p["notices_dropped"],
                                "typescript_eslint_reports": len(p["run_b"])})

total_lines = sum(p["nonblank_lines"] for p in summary["projects"])
summary["total_nonblank_lines"] = total_lines
sample = {}
for rule in RULES:
    mine = [a for a in alarms if a["rule"] == rule]
    unc = sorted((a for a in mine if not a["covered"]), key=lambda a: (a["project"], a["file"], a["line"], a["column"]))
    n = len(mine)
    summary["rules"][rule] = {
        "alarms": n,
        "per_1000_lines": round(1000 * n / total_lines, 2),
        "covered_any_rule": sum(a["covered"] for a in mine),
        "covered_related_rules": sum(a["covered_related"] for a in mine),
        "uncovered": len(unc),
        "share_covered": round(sum(a["covered"] for a in mine) / n, 3) if n else None,
    }
    drawn = random.Random(SEED).sample(unc, min(SAMPLE, len(unc)))
    for a in drawn:
        src = open(os.path.join(HERE, "work", a["project"], a["file"]), encoding="utf-8").read().split("\n")
        a["context"] = "\n".join(f"{i + 1:5} {'>' if i + 1 == a['line'] else ' '} {src[i]}"
                                 for i in range(max(0, a["line"] - 6), min(len(src), a["line"] + 3)))
    sample[rule] = drawn

json.dump(summary, open(os.path.join(RES, "summary.json"), "w"), indent=1)
json.dump(sample, open(os.path.join(RES, "sample.json"), "w"), indent=1)
for rule, s in summary["rules"].items():
    print(f"{rule:22} alarms {s['alarms']:4}  per 1k lines {s['per_1000_lines']:5}  covered {s['covered_any_rule']:4} "
          f"(related rules {s['covered_related_rules']:3})  uncovered {s['uncovered']:4}  sampled {len(sample[rule])}")
print("total non-blank lines:", total_lines)
