# Contributing

Thank you for your interest. This is an early research prototype, so the most valuable
contributions right now are feedback and evidence rather than new features.

## Ways to help

- **Point out prior work.** If part of this idea already exists, please open an issue with a link.
- **Share real bugs.** A null or undefined bug from a real project (with a link to the issue or
  commit) that this approach would or would not have caught.
- **Challenge the design.** Cases where the checker should reject a program but does not, or
  rejects a safe program, are especially useful.
- **Report problems in the tests or results.**

## Before opening a pull request

Open an issue first to discuss the change. Pull requests should:

1. keep all existing tests passing (`python3 tests/run_corpus.py`, `python3 tests/fuzz_soundness.py 50000`,
   `python3 tests/security_tests.py`);
2. add a test for any new checker rule or bug fix;
3. never include private or company code, customer data or credentials, even in examples.

By contributing, you agree that your contributions are licensed under the Apache License 2.0
(code) or CC BY 4.0 (documentation), as for the rest of the repository.

## Security issues

Please do not report security problems in public issues. See [SECURITY.md](SECURITY.md).
