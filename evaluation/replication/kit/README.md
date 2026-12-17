# Reasoned Absence: blind replication kit

Thank you for helping. This kit lets you repeat the conversion step of two small studies of
Reasoned Absence without knowing the answers, so the results don't depend on one person's
judgement.

**Time needed:** roughly 4–8 hours for all 27 cases. Doing a subset is also useful: K01 to K10
is a good first batch.

## What you're doing

Each folder in `cases/` (K01 to K27) holds a short piece of real TypeScript, taken from an
open-source project. Each piece is from just before a bug in it was fixed. Your job is to
**convert each file to use the `reasoned-absence` library by following [RULES.md](RULES.md)**,
and nothing else.

- You're **not** asked to find the bug, and you shouldn't try. Convert the whole file by the
  rules, exactly as written, including code that looks wrong.
- Afterwards, a script checks whether the converted code would have caught the bug. It
  compares your conversions with the author's.

## Keep it blind

Please don't look at the following until you've finished and sent your results back:

- the `evaluation/` folder of the Reasoned Absence repository on GitHub;
- the projects' commit histories or issue trackers.

Those contain the answers. If you see one by accident, note which cases in `LOG.md`. That's
fine, it just needs recording.

## Steps

1. Install Node.js 20 or later.
2. In this folder, run `npm install`.
3. For each case, copy `cases/Kxx/before.ts` to `cases/Kxx/ra.ts`, then convert `ra.ts` using
   [RULES.md](RULES.md). Leave `before.ts` unchanged.
4. Run `npm run check`. Apply rule 7 (the migration step) where it applies. Any other TypeScript
   errors in `ra.ts` are expected results, so leave them.
5. Fill in [LOG.md](LOG.md) as you go: rough minutes per case, which rules you used, and anything
   you were unsure about.
6. Zip the whole folder (you can leave out `node_modules`) and send it back.

## Questions

If a rule is unclear, choose what seems most reasonable, write your choice in `LOG.md` and carry
on. Please don't ask the author about specific cases, because that would break the blinding.
General questions about the library are fine.

## Credit

With your permission, you'll be named in the acknowledgements of any write-up that uses your
conversions. You can also choose to stay anonymous.
