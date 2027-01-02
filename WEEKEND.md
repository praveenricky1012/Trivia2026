# Weekend upkeep playbook

Every other weekend (fortnightly, counting from 26 Dec 2026) the site gets a security check, a small round of
improvements and a final check, so it is in good shape for the Monday after. Two scheduled runs follow this file:
**Saturday** (check, improve, ship) and **Sunday** (verify, fix, report). Both fire every week and stop at once in
the off weeks.

## Ground rules

- Never read, type, print or change passwords, API tokens or GitHub secrets. Tests use the local password
  `ci-only-test-password` only.
- Never force-push, rewrite history, delete branches others use, or weaken a security control (headers, CSP,
  rate limits, checks in `server/`).
- Stay on Cloudflare's free plan: no paid services, no new outside hosts except fixed public trivia sources.
- Every change ships only with the full regression passing locally **and** the GitHub workflow green.
  If something can't be fully tested, leave it on its branch and report it instead of shipping.
- Keep changes small and reversible: one weekend, one branch, a few focused commits.
- Commits end with the Co-Authored-By and Claude-Session lines this session uses.

## Setup (each run starts fresh)

```
git clone https://github.com/praveenricky1012/Trivia2026.git && cd Trivia2026/source
npm ci
pip install --break-system-packages playwright && python3 -m playwright install chromium   # or set CHROME=/usr/bin/google-chrome
bash test/run-all.sh          # full regression; summary in /tmp/raxy-results.txt
```

## Saturday: check, improve, ship

1. **Security check**
   - `npm audit --audit-level=high` and `node scripts/secret-scan.mjs` (from the repo root: `node source/scripts/secret-scan.mjs`).
   - Open Dependabot pull requests: take patch and minor updates whose checks are green (re-run the regression with
     them); hold major upgrades (React, ESLint, React hooks lint) and note them.
   - GitHub security alerts for the repo, if any.
   - Live site: `/api/health` answers `{"ok":true,...}`, the question count grew during the week (nightly refresh),
     `/api/daily/info` shows today's date (India time), the home page loads.
   - Read `git log` since the last upkeep; re-read any change to `server/` with security in mind.
   - Full regression: `bash test/run-all.sh`. Fix anything that fails before doing anything else.
2. **Improve** (only after step 1 is clean): pick one or two items from the backlog below, or fix something the
   check found. Add or extend tests for each change. Keep the brand (obsidian, saffron, mint, rani pink, indigo;
   Sora, Inter, mono codes, Baloo 2) and existing button texts and class names that tests use.
3. **Ship**: branch `weekend-YYYY-MM-DD`, push, wait for the workflow to pass, fast-forward `main`, push, wait for
   the deploy job, then check the live site again. Bump the patch version in `package.json` for each release.
4. **Report**: add a dated row to the "Weekend log" section of the blueprint doc
   (https://claude.ai/artifact/UofTMMu8B729XT1A2vYi34) and finish with a short summary: what was checked, what
   changed, what is live, anything held back and why.

## Sunday: verify, fix, report

1. Check `main`'s latest workflow run is green and the live site answers as above (health, daily, home page).
2. Run the full regression on `main`. If anything fails, fix it on a branch and ship it the Saturday way.
3. Confirm last night's question refresh ran (the count grew) and today's Daily Challenge exists.
4. Report "Ready for Monday" (or what isn't, and why) in the blueprint doc's Weekend log and in the run summary.

## Adding a new game

The layout adjusts by itself: the home tiles and the organiser's game cards re-flow and re-space for any number of
games (on phones an odd last game spans the row), and the FAQ's player counts and How it works' game list are built
from the games data. What to add by hand:

1. `source/src/main.jsx`: the home tile (`HOME_GAMES`) and the organiser card (`HOSTABLE`).
2. `source/src/info.jsx`: its How to play entry in `GAMES` (players, goal, rules, points, computer and phone controls,
   a tip) and a `TOPIC_LABEL`; a line in `NEWS` for What's new.
3. `source/server/feedback.js`: its id in `TOPICS`, so the Help form can name it.
4. Optional: a sound pack and a song in `source/src/sfx.js`.

`test/browser/info52.py` fails if a home tile has no How to play section or no Help-form option, and checks the
grids with extra tiles standing in for new games.

## Improvement backlog

- ~~Daily Challenge streaks and a weekly board~~ (done 2026-12-26, branch `weekend-2026-12-26`)
- ~~Site themes and theme music~~ (done 2026-12-28, branch `themes-music-2026-12-28`)
- ~~Help page, FAQ, how-to-play guides and the organiser inbox~~ (done 2027-01-02, branch `info-help-2027-01-02`)
- Crowd Mode points that add up across games in a room
- More Devil's Door levels and Turbo Drift tracks (with the level solver / track checks)
- Trivia: picture-free "odd one out" and "order these" round types
- Organiser: export a game's results as a CSV
- Accessibility: keyboard play for Ludo and Snakes & Ladders, larger-text mode
- Performance: smaller first download (split rarely used games out of the main bundle)
