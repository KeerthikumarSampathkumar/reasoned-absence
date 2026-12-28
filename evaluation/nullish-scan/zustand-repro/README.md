# Reproducing the two zustand real risks

This reproduces the two cases classified as real risks in the nullish-mode scan (C01 and C08 in
`../results/classification.json`). It uses a fake Redux DevTools extension that sends the
messages directly. It was run on 28 December 2026 against zustand at commit `6fd8b39`, which is
the pinned commit and was also the head of `main` that day.

```
git clone https://github.com/pmndrs/zustand.git zustand && git -C zustand checkout 6fd8b39
npm ci
NODE_ENV=development npx tsx repro.ts
```

Output on 28 December 2026:

```
case 1, state after message: null
case 2 threw: TypeError Cannot convert undefined or null to object
```
