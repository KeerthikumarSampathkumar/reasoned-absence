# Blind replication of the bug studies

Both bug studies (`../real-bugs`, `../fresh-bugs`) were converted by their author, who knew where
each bug was. This folder lets someone else repeat the conversions **without knowing where the
bugs are**. It then scores the result with exactly the tools and settings of the fresh-bug study
(reasoned-absence 0.4.0 and its type-aware rules).

## Contents

| Path | What it is |
| --- | --- |
| `kit/` | What the replicator receives: 27 cases (K01–K27) with nothing that points to the fix, [the conversion rules](kit/RULES.md), [instructions](kit/README.md) and a log template |
| `make_kit.py` | Rebuilds `kit/cases` from the two studies (fixed shuffle seed), and writes `manifest.json` |
| `manifest.json` | Which K number is which original case. **Not part of the kit.** |
| `score.mjs` | Scores a returned kit, or the author's own conversions (`--reference`) |
| `reference.json` | The author's conversions scored this way, to compare against |

## Running a replication

1. **Send the kit.** Zip the `kit` folder (without `node_modules`) and send it to the replicator,
   for example a student. Don't send the repository link, since the answers are in `evaluation/`.
2. **Wait.** The replicator converts the cases by the rules and sends the folder back with an
   `ra.ts` in each case and a filled-in `LOG.md`.
3. **Score it.** With Node.js 20 or later, from this folder, run:

   ```
   node score.mjs <path-to-returned-kit>
   ```

   The script places the bug markers in each `ra.ts`:
   - **Unchanged bug line:** placed automatically.
   - **Edited bug line:** placed on the closest line and listed for you to check.
   - **No clear match:** listed under "Place these markers by hand", and the case isn't scored.

   To place a marker by hand, add `// BUG` to the right line of the returned `ra.ts`. Add it to
   **every** bug line of that case, because a case with any marker present is left as it is. The
   original bug lines are the lines marked `// BUG` in the case's `before.ts` under `../real-bugs`
   or `../fresh-bugs` (see `manifest.json`). Then run the script again.
4. **Compare.** Results go to `replication.json`. Compare them case by case with
   `reference.json`: which bugs both caught, which only one caught, and why. The replicator's
   `LOG.md` explains the choices behind the differences.

## Reading the scores

| Label | Meaning |
| --- | --- |
| `yes` | Reasoned Absence reported a problem on the bug line, or the compiler forced a migration there |
| `yes (d)` | As `yes`, but the case relies on the adapter convention (rule 3), not on types alone. The label comes from each case's notes. Under 0.4, E6's `navigator` is in the lint rule's globals list, so that case is enforced. |
| `check` | Nothing on the bug line, but a diagnostic up to 3 lines above it. The studies credit the line where a marked expression starts, so check by hand whether it is the same expression (E1 is like this). |
| `marker?` | A bug marker still needs placing by hand |

**The author's conversions under these settings** (`node score.mjs --reference`): 9 of 27 caught,
plus E1 on the hand check. That is 10 in all: 6 of the 13 phase 3 bugs and 4 of the 14 fresh bugs,
matching the two studies.

## What a replication can show

- **Agreement:** if an independent conversion catches about the same bugs, the results don't
  depend on the author's judgement.
- **Disagreement:** each case where the two differ shows which rule is open to interpretation. The
  replicator's log says why.
- **Effort:** the minutes per case in the log are a first measure of the cost of adoption.

A replication is still not blind to everything: the projects are public, and a determined
replicator could find the fixes. The kit's instructions ask replicators not to look and to record
any accidental sighting.
