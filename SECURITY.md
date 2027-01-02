# Security in Raxy-Gaming.PK

Zero trust: every browser is treated as possibly hostile. The game server on Cloudflare is the referee and the
only writer of every game's record. Phase 2 (version 4.0.0) built this; `test/attack.mjs` attacks each row below
before every deploy.

## How it is built

- **One origin.** One Cloudflare Worker serves the site, the API (`/api/*`) and game sockets (`/ws/room/CODE`).
- **Server-authoritative rooms.** Each room is a Durable Object. Only it writes the event log. It stamps the
  official time on every move, fills in who sent it, rolls the dice, keeps trivia answers until each question
  ends, skips idle turns and knows who is online. Browsers show only what the server accepted.
- **Organiser-only accounts.** Players never log in. The organiser password is stored on Cloudflare only as a
  PBKDF2-SHA-256 hash (100,000 rounds, the maximum Workers allow, random salt).

## Threats and controls

| Threat | Control |
|---|---|
| A player sends moves as someone else | Each device has a private player key (made in the browser, never shown). The server ties the player id to that key on first use and rejects anyone else using the id. The server sets the sender on every message. |
| Faked scores, timers, winners or dice | Only the server's log counts. It replaces any timestamp with its own clock and rolls every die itself (secure random). Player-sent turn skips are ignored. |
| Reading trivia answers | The question bank is not on the website or in the public repo: it lives in Cloudflare storage (the login Durable Object) and the organiser loads it after login (`/api/qbank`), adds to it from a file and can download a private backup. Tests use a placeholder bank with no real questions. Game scripts carry no answers; the server reveals each answer only when its question ends. The practice demo uses its own small public set, which real games never use. |
| Guessing the organiser password | Hash compare in constant time; 8 wrong tries from one address lock it for 15 minutes (kept in the database, so restarts don't reset it). |
| Forgotten or leaked organiser password | The password can be changed from the dashboard (re-entering the current one; 10+ characters); every other session ends at once. An optional backup password (8+ characters, different from the organiser password) also signs in and can set a new organiser password; it shares the login lockout, and a backup session must re-enter the backup password for any change and cannot remove the backup. Both are stored only as PBKDF2 hashes in the login Durable Object, never in GitHub or the code, and are never shown. The hint is the organiser's own text, public on the login page; the dashboard warns if it gives characters away or the backup is digits only. If both are forgotten, changing the GitHub secret and redeploying takes over again. |
| Maintenance and paused games | Enforced by the server, not just hidden: during maintenance the Worker turns guests away from rooms (a clear "paused" message, then the socket closes), lobby chat and Daily Challenge starts; a paused game's rooms turn guests away. The organiser's session always gets in. Only the signed-in organiser (with the CSRF token) can change the switches; unknown games are ignored. |
| Stolen organiser session | `__Host-` cookie, `HttpOnly`, `Secure`, `SameSite=Strict`, 2-hour sliding sessions (12 h maximum), stored on the server as a hash. Logout ends it on the server. Changing the password ends every session. Page scripts never see the session. |
| Cross-site request forgery | `SameSite=Strict`, an Origin check on every API call and socket, and a CSRF token (kept only in memory) on every organiser change. |
| Script injection (XSS) | React escapes all text. No inline scripts or event handlers on the page; the CSP sends `script-src 'self'`. Avatars must be small JPEG, PNG or WebP images; names, chat and posts are length-limited. |
| Malformed or malicious messages | Every socket message passes a schema: allowed types per game, plain field names only (no `__proto__`), no nested objects except fixed voice shapes, size and range limits. Database queries use bound parameters only. |
| Players faking organiser actions | Only sockets with a valid organiser session may publish a game script, organiser events or the answer key. Chat can't be marked as the organiser's. |
| Clickjacking | `X-Frame-Options: DENY` and `frame-ancestors 'none'`. |
| Microphone or camera misuse | `Permissions-Policy: microphone=(self), camera=()`; the mic opens only after the player taps Join voice. |
| Flooding and denial of service | 16 KB message cap; ~40 messages a second per socket (bursts to 120); 150 sockets per room and 80 per network; 30,000 events per game; silent sockets closed after 75 s; keep-alives answered without waking the room. |
| Abuse in the lobby chat | Guests prove their player id with their device key, like in rooms. Every line is cleaned on the server (control, zero-width and direction-flipping characters removed), limited to 280 characters, and refused if it has a link or a name posing as the organiser. Rate limit per socket, slow mode per player (default 3 s), 12 sockets per network, 400 in all. Guests never see player ids. The organiser can delete lines, mute a player and their network, remove everything they wrote, set slow mode, pause or clear the chat. Only the last 100 lines are kept. |
| Faked race results | Office Dash and Devil's Door level times and Turbo Drift lap times are checked by the server: none can be faster than the game's physics allow (with every boost counted) or longer than the time that has actually passed. Impossible results are refused and logged. |
| Forged movement between phones | Positions travel phone to phone over encrypted WebRTC data channels when every screen in the room is linked. Each message passes the same checks the server uses; the sender is always the phone at the other end of the link; only movement types are accepted (results always go through the server); frames over 8 KB are dropped. Link set-up messages go through the server to one recipient only. Rooms with more than 12 screens stay on the server. |
| Crowd Mode cheating | Only spectators can back a winner (never players or the organiser), only real options, only until 90 s after the start; the server sets the sender and time; names are cleaned. |
| Daily Challenge cheating | The answer key stays on the server; each question is sent only after the previous one is answered; the server times every answer (15 s plus a short allowance for the network); one run per player id per day and at most 6 per network per day; ids are proven with the device key; the daily and weekly boards show names and scores only (your own row is marked without sending any ids). Questions come from a public trivia site (or the public practice set), never the organiser's private bank. |
| Bad content from the trivia sites | The nightly job fetches from two fixed public addresses only (never one a visitor supplies). Every question is cleaned (control characters removed, lengths capped, 4 distinct options or Fact/Fiction) and shown as text, never HTML. At most 40 are added a night; near-duplicates of anything in the bank, played or not, are skipped, and nothing the Daily Challenge has shown goes into the bank. |
| Abuse of the Help form | Anyone can send a message, only the organiser can read them (session checked by the Worker, which builds every request to the inbox itself, so its organiser header can't come from outside; marking and deleting also need the CSRF token). Messages are plain text (10 to 1000 characters) with control, zero-width and direction-override characters removed, shown as text, never HTML; an optional email is checked and the reply link is URL-encoded. Each network can send 3 messages in 10 minutes and 10 a day, the whole site 100 an hour; a repeat of the same text is kept once; a hidden field and a minimum time on the form quietly drop bots. At most 1000 messages are kept: finished ones make room, unread ones are never pushed out. Networks are kept only as a salted hash. |
| Other sites using the API | No CORS headers at all; Origin must be this site. |
| Secrets in git | Secrets live only in GitHub Actions secrets and on Cloudflare. A secret scan runs before every deploy. `.dev.vars` and `.env` are ignored by git. |
| A poisoned npm package | `npm ci` from the lockfile, `npm audit --audit-level=high` in CI, actions pinned to commits, Dependabot alerts. Runtime dependencies: React and a QR library only. |
| Eavesdropping on voice | WebRTC voice is encrypted end to end between players (DTLS-SRTP). Voice set-up messages go only to their one recipient. |
| Cached private data | The installable app's offline cache never stores `/api/` or `/ws/` traffic. |

## Known limits

- **Movement in action games** is reported by each player's device. The server checks every message's shape
  and rate, and refuses level and lap times that beat the physics or the clock, but it does not replay movement.
  Hits in Tank Fire and Turbo Drift are reported by the player who was hit, so a cheater can only hurt themselves.
- **Direct links share network addresses.** When phones link for movement (and for voice), each browser learns
  the other players' network addresses, as with any video call. Set `window.MCT_CONFIG = { mesh: false }` in
  `data/config.js` to keep movement on the server instead (voice still links directly when someone joins it).
- **Old copies in git history.** Commits before the Phase 3 release still contain the question bank, and commits
  before 4.0.0 an encrypted organiser key (unused now). Removing them needs a history rewrite and a force push;
  use a new, long organiser password either way. The repository must stay public for the old github.io address
  to keep forwarding.
- **Per-network limits** slow down one attacker; many addresses at once are left to Cloudflare's own protection.
- **No relay (TURN) server.** On very strict networks, voice may not connect and movement falls back to the server.

## Phase 5 audit (25 Dec 2026)

| Check | Result |
|---|---|
| `npm audit --audit-level=high` | 0 vulnerabilities |
| Secret scan of every tracked file | clean |
| Room attack suite (`test/attack.mjs`) | all pass: headers, CSP, login lockout, cookies, CSRF, Origin, forged senders, hidden answers, floods |
| Lobby chat, Crowd Mode, Daily Challenge suites | 40, 11 and 31 checks, all pass |
| Plausibility limits match the games | pass (`test/plausible44.mjs`) |
| Direct links under the real CSP | pass (`test/mesh45csp.py`): links form, forged senders and results are dropped |
| Accessibility scan (axe, WCAG 2 A/AA) of home, login, dashboard, Daily Challenge | no violations |
| Stress: 96 racers in 8 rooms at 4 positions/s through the server, 80 chat sockets, one flooder | 99.95% delivered, p95 89 ms, p99 105 ms on one small local machine; the flooder got 1.7% of its 200 messages/s through |

## Reporting a problem

Open a private security advisory on the repository (Security → Report a vulnerability).
