"""Build the blind replication kit from the 27 cases of the two bug studies.

The kit holds each case's code as it was before the fix, with everything that points to the
fix removed: the bug markers, the header comment (project, commit, file and notes on what was
kept) and the case folder name. Cases get neutral ids K01..K27 in a shuffled order. The mapping
back to the original cases is written to manifest.json, which is NOT part of the kit.

Run from this folder:  python3 make_kit.py
"""
import json, os, random, re, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
EVAL = os.path.dirname(HERE)
KIT = os.path.join(HERE, "kit")
SEED = 20261217  # fixed, so the kit can be rebuilt identically

def strip(src: str) -> str:
    lines = src.split("\n")
    # Drop the leading header comment block (provenance), keep eslint directives.
    i = 0
    while i < len(lines) and lines[i].startswith("//") and "eslint-disable" not in lines[i]:
        i += 1
    lines = lines[i:]
    while lines and not lines[0].strip():
        lines.pop(0)
    out = [re.sub(r"\s*// BUG\b.*$", "", l) for l in lines]
    # Extractor notes that describe where the problem lies (developers' own comments are kept).
    out = [l.replace(" // React.DragEvent types dataTransfer as present", "") for l in out]
    return "\n".join(out)

cases = []
for study in ("real-bugs", "fresh-bugs"):
    root = os.path.join(EVAL, study, "cases")
    for name in sorted(d for d in os.listdir(root) if os.path.isdir(os.path.join(root, d))):
        cases.append((study, name))

rng = random.Random(SEED)
rng.shuffle(cases)

if os.path.isdir(os.path.join(KIT, "cases")):
    shutil.rmtree(os.path.join(KIT, "cases"))
manifest = {}
for n, (study, name) in enumerate(cases, 1):
    kid = f"K{n:02d}"
    src = open(os.path.join(EVAL, study, "cases", name, "before.ts"), encoding="utf-8").read()
    os.makedirs(os.path.join(KIT, "cases", kid))
    with open(os.path.join(KIT, "cases", kid, "before.ts"), "w", encoding="utf-8") as f:
        f.write(f"// Case {kid}. Code extracted from an open-source TypeScript project.\n" + strip(src))
    manifest[kid] = f"{study}/cases/{name}"

with open(os.path.join(HERE, "manifest.json"), "w") as f:
    json.dump({"seed": SEED, "cases": manifest}, f, indent=1)
print(f"{len(manifest)} cases written to kit/cases; mapping in manifest.json")
