#!/bin/bash
# The full regression, run from source/: builds, starts a local Worker (with a stand-in for the trivia sites),
# loads the placeholder bank, then runs the unit tests, the attack suites and every browser test.
# Needs: npm ci; pip install playwright && python3 -m playwright install chromium (or set CHROME=/path/to/chrome).
# Summary in /tmp/raxy-results.txt; screenshots in /tmp/raxy-shots/.
cd "$(dirname "$0")/.." || exit 1
export PW="${PW:-ci-only-test-password}" BASE=http://localhost:8787
OUT=/tmp/raxy-results.txt; : > $OUT; mkdir -p /tmp/raxy-shots; for i in $(seq 1 60); do mkdir -p /tmp/raxy-shots/$i; done
node build.mjs >/dev/null 2>&1 && PREVIEW=1 node build.mjs >/dev/null 2>&1 || { echo "BUILD FAILED" >> $OUT; exit 1; }
pkill -f "wrangler dev --port 8787" 2>/dev/null; pkill -f trivia_mock.py 2>/dev/null; pkill -f "http.server 8771" 2>/dev/null; sleep 1
echo "ORGANISER_PASSWORD_HASH=$(ORGANISER_PASSWORD="$PW" node scripts/hash-password.mjs)" > .dev.vars
printf 'TRIVIA_TAPI=http://127.0.0.1:8899\nTRIVIA_OTDB=http://127.0.0.1:8899\n' >> .dev.vars
rm -rf .wrangler/state
(python3 test/fixtures/trivia_mock.py >/dev/null 2>&1 &); (python3 -m http.server 8771 --directory preview >/dev/null 2>&1 &)
(npx wrangler dev --port 8787 --ip 127.0.0.1 --test-scheduled > /tmp/raxy-wrangler.log 2>&1 &)
for i in $(seq 1 60); do curl -s -m 2 $BASE/api/health >/dev/null && break; sleep 2; done
node test/seed-local.mjs >> $OUT
for t in rules3 points10 rules17 tank21 turbo26 tankmaps turbomaps devilnew28 plausible44 refresh47 streak49 music50; do echo "$t: $(timeout 200 node test/$t.mjs 2>&1 | grep -c '^FAIL') fails" >> $OUT; done
for t in attack lobby37 crowd40 daily42 nightly48 inbox51 account53; do echo "$t: $(timeout 300 node test/$t.mjs 2>&1 | grep -E 'ALL PASS|FAILED' | tail -1)" >> $OUT; done
for f in test/browser/*.py; do t=$(basename $f .py)
  r=$(timeout 420 python3 $f 2>&1); echo "$t: $(echo "$r" | grep -E 'passed|failed|FAILS' | tail -1) [$(echo "$r" | grep -c '^FAIL ') FAIL lines]" >> $OUT
  echo "$r" | grep -E "^FAIL |Error:" | head -3 | sed 's/^/    /' >> $OUT
done
echo "idle35: $(timeout 220 node test/idle35.mjs 2>&1 | grep -c '^PASS') of 2 pass" >> $OUT
pkill -f "wrangler dev --port 8787"; pkill -f trivia_mock.py; pkill -f "http.server 8771"; rm -f .dev.vars
echo DONE >> $OUT; cat $OUT
