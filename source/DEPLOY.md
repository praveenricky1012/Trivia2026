# Deploying Raxy-Gaming.PK (free)

Everything runs on Cloudflare's free plan: one Worker serves the site, the API and every game room.
Your address will be `https://raxy-gaming.<your-account>.workers.dev`. No card, no paid plan.

## One-time setup (about 10 minutes)

1. **Create a free Cloudflare account** at dash.cloudflare.com/sign-up.
2. **Pick your workers.dev name.** In the dashboard open *Workers & Pages*. The first time, Cloudflare asks you to
   choose a subdomain (for example `raxy`). Your site will then be `raxy-gaming.raxy.workers.dev`.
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

Update the `ORGANISER_PASSWORD` secret in GitHub and run the workflow again. Changing the password also signs
out every organiser session on every device at once.

## What the workflow checks before every deploy

- installs exactly the locked dependencies (`npm ci`) and fails on high-severity `npm audit` findings
- scans the repository for anything that looks like a secret
- lint and unit tests
- starts the real Worker and runs the attack suite (`test/attack.mjs`): forged moves, stolen ids, cross-site
  requests, CSRF, floods, oversized and malformed messages, hidden answers, security headers
- runs the lobby chat attack suite (`test/lobby37.mjs`): links, impersonation, hidden characters, slow mode,
  mutes, guests trying organiser controls, floods and per-network limits

## The question bank

The questions live in Cloudflare storage, not in this repo. On the organiser dashboard (Trivia setup):
**Add questions from a file** imports a JSON list (duplicates and near-duplicates are skipped) and
**Download a backup** saves the whole bank as a private file. Keep backups private: they contain the answers.

## Free-plan limits worth knowing

- 100,000 requests a day for Worker code and 100,000 for game rooms (messages players send count); static files
  are free and unlimited. Limits reset at 05:30 India time.
- The lobby chat opens its connection only when a guest taps Open chat, and idle connections sleep for free.
- A 30-player trivia game uses a few thousand requests. Fast action games (Turbo Drift, Tank Fire) send many
  movement messages; Phase 4 moves those to direct phone-to-phone links so they don't count.

## Running it on your own computer

```
cd source
npm ci
cp .dev.vars.example .dev.vars        # then put a hash in it:
ORGANISER_PASSWORD='your-local-password' node scripts/hash-password.mjs
node build.mjs
npx wrangler dev                      # open http://localhost:8787
```
