# Deploying Raxy-Gaming.PK (free)

Everything runs on Cloudflare's free plan: one Worker serves the site, the API and every game room.
Your address will be `https://raxy-gaming.<your-account>.workers.dev`. No card, no paid plan.

## One-time setup (about 10 minutes)

1. **Create a free Cloudflare account** at dash.cloudflare.com/sign-up.
2. **Note your workers.dev name.** Cloudflare gives every account a free `<name>.workers.dev` address
   automatically; it shows in *Workers & Pages*. Your site will be `raxy-gaming.<name>.workers.dev`.
3. **Copy your Account ID.** It is on the right side of *Workers & Pages* (or any domain's overview page).
4. **Make an API token.** *My Profile → API Tokens → Create Token →* use the **"Edit Cloudflare Workers"**
   template → *Continue → Create Token*. Copy it once; Cloudflare won't show it again.
5. **Add three secrets to GitHub.** In the repository: *Settings → Secrets and variables → Actions →
   New repository secret*:

   | Name | Value |
   |---|---|
   | `CLOUDFLARE_API_TOKEN` | the token from step 4 |
   | `CLOUDFLARE_ACCOUNT_ID` | the ID from step 3 |
   | `ORGANISER_PASSWORD` | a **new, long** organiser password (4+ random words) |

   Type them in GitHub yourself; never paste them into a chat, an issue or a file.
6. **Deploy.** Merge the work into `main` (or open *Actions → Verify and deploy → Run workflow*). The workflow
   checks everything, deploys, and stores only a PBKDF2 hash of your password on Cloudflare.

Open your workers.dev address. Players join with a room code or a link; you log in with the new password.

## Why a new password

Older versions shipped an encrypted organiser key inside the public repository. It is no longer used, but its
copy in git history could be used to test password guesses offline. A new, long password makes that useless.

## Changing the password later

- **From the dashboard (easiest):** 🔐 Account & security → Organiser password. Type the current password and the
  new one (10+ characters). You stay signed in on that device; every other device is signed out. From then on the
  dashboard password is the one that works, not the GitHub one.
- **Backup password:** set one in Account & security (8+ characters, different from the organiser password, an
  optional hint that anyone can read on the login page). It signs in too, and a backup sign-in can set a new
  organiser password. It is stored only as a one-way hash in Cloudflare storage, never in GitHub or the code.
- **Forgot both?** Update the `ORGANISER_PASSWORD` secret in GitHub and run the workflow again. The server notices
  the GitHub password really changed (the deploy hash is repeatable for the same password) and it takes over again,
  replacing any dashboard password. Every session ends.

Passwords are never shown anywhere, not even to the organiser: only one-way hashes are kept.

## Site controls and the account log

🛠️ Site controls on the dashboard: **maintenance mode** (players see a notice with your message instead of the home
page; rooms, the Daily Challenge and lobby chat are closed to them; How to play, FAQ and Help still work) and an
**Active / Paused** switch per game (a paused game's tile says "Paused by the organiser" and its rooms turn players
away). The organiser always keeps full access, and games already running are not cut off. 📊 Activity in Account &
security lists each sign-in (organiser or backup password, device, time spent, what was done), time spent per day,
password changes and wrong tries (without the tried password or the network address).

## What the workflow checks before every deploy

- installs exactly the locked dependencies (`npm ci`) and fails on high-severity `npm audit` findings
- scans the repository for anything that looks like a secret
- lint and unit tests
- starts the real Worker and runs the attack suite (`test/attack.mjs`): forged moves, stolen ids, cross-site
  requests, CSRF, floods, oversized and malformed messages, hidden answers, security headers
- runs the Crowd Mode, Daily Challenge and plausibility checks (`test/crowd40.mjs`, `test/daily42.mjs`,
  `test/plausible44.mjs`)
- runs the Help inbox checks (`test/inbox51.mjs`): bad input, other sites, bots, floods, faked organiser headers,
  guests trying to read, mark or delete messages
- runs the lobby chat attack suite (`test/lobby37.mjs`): links, impersonation, hidden characters, slow mode,
  mutes, guests trying organiser controls, floods and per-network limits

## The question bank

The questions live in Cloudflare storage, not in this repo. Every night at 00:01 India time a scheduled job
(a free Cloudflare cron trigger) adds up to 40 fresh questions from The Trivia API and Open Trivia DB, skipping
anything already in the bank, and prepares a Daily Challenge set that no earlier day has used. The organiser
dashboard shows how many arrived last night. On the organiser dashboard (Trivia setup):
**Add questions from a file** imports a JSON list (duplicates and near-duplicates are skipped) and
**Download a backup** saves the whole bank as a private file. Keep backups private: they contain the answers.

## Free-plan limits worth knowing

- 100,000 requests a day for Worker code and 100,000 for game rooms (messages players send count); static files
  are free and unlimited. Limits reset at 05:30 India time.
- Action games send movement phone to phone when every screen is linked, so a race costs the server only its
  results. Strict networks that block direct links fall back to the server automatically.
- The Daily Challenge costs about 21 requests per player per day; its questions are fetched once a day.
- The lobby chat opens its connection only when a guest taps Open chat, and idle connections sleep for free.
- A 30-player trivia game uses a few thousand requests. Fast action games (Turbo Drift, Tank Fire) send many
  movement messages; Phase 4 moves those to direct phone-to-phone links so they don't count.

## Running it day to day

| Task | How |
|---|---|
| See if it's healthy | Open `/api/health` on your address: it shows `{"ok":true,"questions":N}` (a count only). |
| Watch errors and refused results | Cloudflare dashboard → *Workers & Pages → raxy-gaming → Logs* (observability is on). Refused race results show as `refused fin …` or `refused lap …`. |
| Undo a bad release | Cloudflare dashboard → *raxy-gaming → Deployments* → pick the previous version → *Rollback* (instant). Then fix forward with a new commit. |
| Back up the questions | Organiser dashboard → Trivia setup → **Download a backup**. Do it after every big import. |
| Restore questions | **Add questions from a file** with a backup; duplicates are skipped, so it is safe to re-import. |
| Rotate the organiser password | Change the `ORGANISER_PASSWORD` secret in GitHub and re-run the workflow. Every session ends. |
| Rotate the Cloudflare token | Make a new token (same template), update `CLOUDFLARE_API_TOKEN`, then delete the old token in Cloudflare. |
| Something is being abused | The organiser can mute or remove people in the lobby chat and in rooms. For a flood, every socket is rate-limited and capped per network automatically. |
| Free plan running out | Daily limits reset at 05:30 India time. The dashboard's *Metrics* tab shows requests and Durable Object usage. |

## What the stress test showed

`test/stress46.mjs` runs several races with every racer sending positions through the server (the worst case,
when phones can't link directly), a busy lobby chat, Daily Challenge traffic and one client flooding a room.
Results are in the Phase 5 report of the blueprint doc. Run it against your local copy:

```
BASE=http://localhost:8787 PW=your-local-password ROOMS=4 PLAYERS=8 SECS=30 node test/stress46.mjs
```

## Running it on your own computer

```
cd source
npm ci
cp .dev.vars.example .dev.vars        # then put a hash in it:
ORGANISER_PASSWORD='your-local-password' node scripts/hash-password.mjs
node build.mjs
npx wrangler dev                      # open http://localhost:8787
```
