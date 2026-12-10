# Security policy

This repository is a research prototype and is not intended for production use. Even so,
weaknesses in the security model are important findings.

## Reporting a problem

Please report security problems privately, either through GitHub's "Report a vulnerability"
option on this repository's Security tab, or by email to derer07@gmail.com. Do not open a public
issue.

Useful reports include:

- a program the checker accepts that reaches an unhandled absence at run time;
- a policy file that passes validation but can trigger behaviour beyond the three allowed actions;
- a forged certificate or release signature that the loader accepts;
- input that crashes the checker or makes it run far longer than its size limits should allow.

Please include the smallest example that reproduces the problem. You will receive a reply,
and credit in the fix if you would like it.
