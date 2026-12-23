# Security in M&C Trivia

What protects the games, what was checked, and what you (the organiser) should do.

## What is protected

| Risk | Protection |
|---|---|
| Someone else creating or hosting rooms | Every room carries a certificate signed with the organiser key; players' devices refuse rooms without a valid one. |
| Faking organiser actions (start, end, kick, mute, spectate, let in, scores) | Every organiser action is signed (ECDSA P-256) with the room's key; unsigned or wrongly signed actions are ignored on every device. |
| Ending someone's game by sending a fake "room closed" | Only the organiser's signed close notice ends a game; blank or forged notices are ignored. |
| Faking dashboard announcements | Board posts are signed with the organiser key; forged posts are ignored. |
| Stealing the organiser password from the site | The site holds only an encrypted organiser key (AES-GCM, key derived from the password with PBKDF2-SHA-256, 600,000 rounds). The password itself is never stored anywhere public. |
| Guessing the password on the game server | 8 wrong tries from one address lock it out for 15 minutes. Logins give a 12-hour signed token. |
| Flooding the game server | Messages over 48 KB are dropped; a connection sending more than ~60 messages a second is throttled; a room's log is capped. |
| One connection pretending to be several players (game server) | A connection may act only for the first player it speaks as. |
| Players faking organiser flags inside snapshots or messages | Organiser flags are stripped from anything a player sends. |
| Code injection through names, chat, avatars, posts | All text is shown as text (React escapes it); avatars must be small JPEG/PNG/WebP images; names, chat and posts are length-limited. |
| Scripts from other sites | The live site runs under a Content Security Policy: only its own scripts run; no plugins, outside frames or form targets. |
| Listening in on voice | Voice is WebRTC, encrypted end to end between players (DTLS-SRTP). |
| Secrets in the repository | Checked on every release: no passwords, tokens or account IDs are committed. Cloudflare secrets live in GitHub Actions secrets. |
| The app | The installable app is the same site; its service worker only stores the site's own files and never touches live game traffic. |

## Things to know

- **Free relays are public.** Without the game server, room traffic (names, moves, chat text) goes through free public
  MQTT relays. Anyone who knows a room code could read that room's chat. They still can't fake organiser actions,
  create rooms, close games or post announcements. For private chat, turn on the always-on game server (Option A);
  its traffic is encrypted (TLS) and stays on your Cloudflare account.
- **Players are not individually signed in.** A determined person on the free relays could send moves pretending to
  be another player in the same room. That is a fair-play risk in a game, not a data risk. The game server limits it
  to one player per connection.
- **Someone could blank the dashboard board on the free relays** (they can't fake posts). Post again to restore it.
- The one `npm audit` warning is for esbuild's development server, which this project never runs; it is not part
  of the site.

## What you should do

1. **Use a strong organiser password.** The encrypted organiser key is in the public site, so a weak password could
   be guessed offline. Use four or more random words, e.g. `mango-river-tulip-engine`. To change it:
   `cd source && node organiser-key.mjs "your new passphrase" && npm run build`, commit, and update the
   `ORGANISER_PASSWORD` secret in GitHub (Settings → Secrets → Actions), then run the deploy workflow.
2. **Turn on the game server** (see SETUP-BACKEND.md) for private chat and the strongest protection.
3. If you add a TURN server for voice, use one with a usage cap or short-lived credentials (`config.js` is public).
