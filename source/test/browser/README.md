# Browser tests

Each file drives real browsers (Playwright) against the local Worker started by `test/run-all.sh`.
They log in with the local test password from `PW` (default `ci-only-test-password`, never the real one).
Set `CHROME=/path/to/chrome` to use an installed Chrome; otherwise Playwright's Chromium is used.
Run one: `PW=... python3 test/browser/chat38.py` (with the local Worker already running).
