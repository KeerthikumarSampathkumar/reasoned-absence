# Phase 3 cases

Each folder is one real, already-fixed bug.

- `case.json`: project, fix commit, link, what went wrong.
- `before.ts`: the code as it was just before the fix, extracted with its real types
  (simplified only where noted). The line that went wrong ends with `// BUG`.
- `ra.ts`: the same code converted to Reasoned Absence using the fixed conversion rules
  in ../METHOD.md. Developer overrides (`!`, `as`) are kept as written.
