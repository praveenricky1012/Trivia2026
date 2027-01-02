# Raxy-Gaming.PK (formerly M&C Trivia)

Free live team games: a quiz the organiser runs while everyone plays from their own phone, plus an
Emoji Quiz, Ludo, Snakes & Ladders, Office Dash (a live platformer race) and Devil's Door (a troll platformer race), Tank Fire (a team tank arena) and Turbo Drift (team racing with combat).
Every room has live voice chat, text chat and emoji reactions.

**Play:** your Cloudflare address, `https://raxy-gaming.<your-account>.workers.dev` (see [DEPLOY.md](source/DEPLOY.md)).
Everything runs free on Cloudflare: one Worker serves the site, the API and every game room.

## What's in this repo

| Path | What it is |
| --- | --- |
| `source/src/` | The app (React), built by `source/build.mjs` into `source/site/` |
| `source/server/` | The game server: Worker router, organiser login and question bank (`auth.js`), game rooms (`room.js`), lobby chat (`lobby.js`), message checks (`schema.js`), security helpers |
| `source/data/` | The small public practice set (the real question bank lives in Cloudflare storage, not here) |
| `source/scripts/` | Password hashing, secret scan, practice-set and placeholder test-bank builders |
| `source/test/` | Unit tests and the attack suites (rooms and lobby chat) run before every deploy |
| `source/wrangler.toml` | Cloudflare settings (free plan) |
| `.github/workflows/ci-deploy.yml` | Audit, secret scan, lint, tests, attack suite, then deploy |
| `SECURITY.md` | What protects the platform, and the known limits |

## Always live, server-refereed

Each room runs on Cloudflare, not on anyone's browser. The server is the referee: it keeps the official record,
times every answer, rolls the dice, hides each trivia answer until its question ends, skips idle turns and knows
who is online. If the organiser's tab sleeps or closes, the game carries on and the results appear on time.

## The home hub (v4.1)

- **Join first:** the room-code box is the first thing on every screen size, with Watch live as a second choice.
- **Live now:** rooms the organiser opens appear instantly, ready to join or watch.
- **Lobby chat:** guests chat while they wait, no account; the organiser moderates from ⚙️ Admin → Lobby chat
  (delete, mute a player and their network, slow mode, pause, clear). No links, no posing as the organiser.
- **Pick your vibe:** every game as a tile with its mood, player count and a Live · Join button when a room is open.
- **Big screen:** 📺 in any lobby opens a TV/projector view with a huge room code, a big QR and players arriving live;
  during play the organiser's screen keeps the code in a corner for latecomers.
- **Brand:** Raxy-Gaming.PK name, logo and app icons; obsidian, saffron, mint, rani pink and indigo; Sora, Inter,
  a mono face for codes and Baloo 2 for big moments; a three-note sound logo (mute is remembered).

## New in v4.2

- **Run it back:** one tap on the final screen starts the same game again; everyone who played joins by themselves.
- **Crowd Mode:** spectators back a winner before the start (or in the first 90 s); everyone sees the crowd's
  favourite, and at the end who called it.
- **Daily Challenge:** ten questions a day, the same for everyone (India time), one go, 15 s each, scored and timed by
  the server, with a daily board, a weekly board (Monday to Sunday) and streaks for days in a row. On the home page.
- **Phone-to-phone movement:** in action games, positions travel directly between phones when every screen is linked;
  the server still checks every result and refuses impossible level and lap times.

## New questions every night (v4.3.0)

At midnight India time the server fetches fresh questions from two free public trivia sites: the Daily Challenge
gets ten questions no earlier day has used, and the organiser's bank gets up to 40 new ones (India-focused, global
and Fact or Fiction), skipping anything it already has, so live quizzes never repeat a question.

## Checked and stress-tested (v4.2.1)

A full audit, an accessibility scan and a stress test ran before release: see the Phase 5 audit table in
[SECURITY.md](SECURITY.md) and the day-to-day runbook in [DEPLOY.md](source/DEPLOY.md) (health check, rollback,
question backups, password and token rotation).

## Questions

- Never repeated, within a game or in later games.
- **Reset & load fresh questions** deletes played questions for good and fetches new ones online.
- The bank lives in Cloudflare storage. Organisers add questions from a file and download private backups from the dashboard.
- Question focus: India-focused, Global, 50/50 (default) or a custom mix, shown on screen as "Generating: …".
- Time limit: choose 5, 10, 15 or 20 seconds per question for each round (and for Emoji Quiz) in the game setup.
- Rounds: Weird Facts · Pop-Culture Decode · Emoji Quiz · Fact or Fiction · Office Survival · Brain Teasers ·
  Rapid Fire · Double-or-Nothing. Up to 20 questions per round.

## Office Dash

An original 2D platformer race (3 levels: Monday Morning, Deadline Rush, Rooftop Chai Break). Everyone races the
same levels at once on their own device, sees the others as ghosts, and the live board ranks levels finished, then
points. Phones get on-screen buttons; laptops use the arrow keys / A D and Space. The game fills its box, has a
⛶ Full screen button, and draws sharply on HiDPI screens. Each racer's character wears their avatar with a name tag.

## Devil's Door

An original troll platformer: 15 short levels where nothing is what it seems. Floors give way, spikes pop up,
walls charge, the coin is a trap, the controls flip, the door runs away. The organiser picks 5, 10 or 15 levels and
a time limit; everyone races at once with ghosts of the others on screen. The live board ranks levels cleared, then
points, then fewest deaths. Points per level: 300, a speed bonus up to 300, minus 15 per death (never below 100).
Every level is checked by an automatic solver so all 15 can be beaten.

**Devil's Return: 6 new levels (16–21),** each with a trap the first 15 never used:
🧲 **Magnet Ceiling** (magnets hum on a rhythm and yank you into the spikes) · 🔦 **Laser Rhythm** (beams fire in a
wave, cross on the beat) · 🔃 **Gravity Switch** (pads flip gravity: walk the ceiling over a spike pit) ·
🚩 **Fake Checkpoint** (a real flag saves your spot; its twin kills you) · 🌉 **Bridge Collapse** (planks fall behind
you, don't stop) · 👤 **Shadow Chaser** (your shadow replays your path a moment later: stand still and it catches you).
The organiser picks levels 1–5, 1–10, the classic 1–15, Devil's Return, or all 21. The level checker proves every level
can be beaten, and that none of the new ones can be won by just holding Right.

## Play in the app or the browser

M&C Trivia installs on phones and computers as an app (its own icon, full screen, no browser bar) straight from the
site, with no app store: on the home page tap **📲 Get the app**.
- **Android:** Chrome → menu ⋮ → **Install app** (or the Install button on the home page).
- **iPhone / iPad:** Safari → Share ⬆️ → **Add to Home Screen**.
- **Computer:** the install icon at the right of the address bar in Chrome or Edge.

The app *is* the site, so app players and browser players join the same rooms with the same codes and links, and
everything (moves, scores, chat, voice) stays in sync. The app keeps its own files on the phone so it opens instantly,
even on a weak connection, and updates itself whenever the site is updated.

## Talk and chat

- **Voice:** press 🎙️ Join voice in any lobby or game. Voice goes straight between devices (WebRTC) with echo
  cancellation, noise suppression and auto volume; the game data never waits on it. Controls: mute, push-to-talk (hold
  the button or the V key), deafen, and leave. Whoever is speaking glows, and each person shows their ping. Best for up
  to 8 people in voice at once.
- **No microphone or permission blocked?** You still join to listen, and the game works as normal.
- **Strict office Wi-Fi?** Voice uses free public STUN servers. If people can see each other in voice but can't hear,
  add a TURN server in `config.js` (instructions inside the file).
- **Chat and reactions:** 💬 opens room chat (unread count on the button); 😀 sends a reaction that floats across
  everyone's screen.

## Tank Fire

A top-down team tank battle for up to 4 teams of 2 (8 players). The organiser picks one of 8 arenas (Desert Outpost,
Steel Factory, Mud Swamp, Crate Yard, Barrel Depot, Fortress, Storm Island, Neon Maze), 2 to 4 teams, 5 to 10 minutes,
the shrinking storm and friendly fire. Players pick a team or ask a teammate with 🤝 in the lobby.

- **Rules:** 100 HP; shells do 25 (5 per load, then a 1.6 s reload) and bounce twice off grey steel; missiles 60;
  barrel blasts up to 70 and set off nearby barrels; crates break after 3 hits; mud slows; water blocks tanks, not
  shells; green pads heal. Destroyed tanks are back in 3 s with a 2 s shield.
- **Power-ups** every 18 s on the glowing rings: missiles, triple shot, shield, turbo, repair.
- **Scoring:** kill 100, crate 10, barrel 25; most team kills wins (ties: fewer deaths). Friendly fire, when on,
  costs 50. MVP and team podium at the end.
- Spectators follow any tank; the organiser can mute, move to spectators, let in and remove players mid-battle.
- Smooth play: each device drives its own tank at a fixed 60 steps a second and draws the others between their last
  two updates; shots are shared with their send time so they line up on every screen.

## Turbo Drift Arena

Top-down team racing with combat for up to 4 teams of 2 (8 drivers). The organiser picks one of 6 tracks (City Circuit,
Desert Canyon, Harbour Sprint, Neon Night, Snow Peak, Grand Prix), 2 to 4 teams, 3 to 12 laps, a 5 to 10 minute limit
and whether weapon boxes are on. Players pick a team, ask a teammate with 🤝, and choose a car:
**Comet GT** (top speed), **Kitsune DR** (drifting builds nitro faster) or **Bulldog RX** (heavy rammer, spins less).

- **Driving:** hold Drift while steering to slide through corners; the longer the slide, the bigger the mini-turbo
  when you let go, and it fills your nitro. Asphalt grips, dirt slows, Snow Peak slides everywhere.
- **Track:** boost pads, jump ramps (airborne with a shadow, small boost on landing), oil slicks (spin-out),
  moving roadblocks, barriers you slide along.
- **Weapons** (boxes refill every 6 s): homing missile at the car ahead, shock trap dropped behind, shield (blocks one
  hit), nitro. **Ram dash** makes cars you hit spin out.
- **Scoring:** places score 10, 8, 6, 5, 4, 3, 2, 1 for the team, +2 per hit on a rival; best team total wins.
  Live board: position, lap, last and best lap, and the three sector splits (purple = your best). Fastest-lap award.
- Finished drivers watch the others live; spectators switch cameras between cars.

| Turbo Drift | Computer | Phone |
|---|---|---|
| Drive | W/↑ gas, S/↓ brake, A D or ← → steer | auto-gas, STEER slider, BRAKE |
| Tricks | Space drift, Shift/N nitro, F/Enter fire, E ram, M minimap | DRIFT, 🔥 nitro, 🎯 fire, 💥 ram |

## Controls on computer and phone

| Game | Computer | Phone |
|---|---|---|
| Quiz / Emoji Quiz | keys 1–4 or A–D, or click | tap |
| Ludo / Snakes & Ladders | Space or Enter rolls, 1–4 moves a Ludo token, or click | tap |
| Office Dash / Devil's Door | arrows or A D move, Space / ↑ / W jump | ◀ ▶ JUMP buttons |
| Turbo Drift | W/↑ gas, S/↓ brake, A D steer, Space drift, Shift nitro, F fire, E ram; on-screen bar | auto-gas, STEER slider, DRIFT · BRAKE · 🔥 · 🎯 · 💥 |
| Tank Fire | WASD or arrows move, mouse aims, Space / F / click fires, E special, R reload, M minimap; on-screen FIRE · ⭐ · ⟳ bar | left stick moves, right stick aims (push all the way to fire), FIRE · ⭐ · ⟳ |

Tank Fire's ❓ How to play button shows these controls and the rules during the battle.

**On phones, Tank Fire, Turbo Drift, Office Dash and Devil's Door fill the whole screen by themselves when the match
starts.** That works on iPhones (Safari and the installed app) as well as Android. On Android the browser bars also
hide on your first touch. Held upright, the controls sit under the track; turned sideways, they sit in the corners.
The voice and chat buttons move to a small bar at the side. Tap **✕ Exit full screen** to see the page again
(Leave, Spectate, the live board), and **⛶ Full screen** to go back. Every game's full-screen button now works on
iPhones too.

## Home page announcements, custom codes and invite links

- **Announcements:** in ⚙️ Admin → Announcements, post a note and (optionally) a room code. Everyone on the home page sees
  it live under 📣 Live from the organiser and joins with one tap. Inside a room, **📣 Post to dashboard** posts that
  room. Closing a room takes its post down. Only the organiser can post (posts are signed with the organiser key).
- **Custom room codes:** type your own code before opening a room (4 to 12 letters, numbers or dashes, e.g.
  `FRIDAY-99`, `TANKWAR`), tap ✨ Suggest, or leave it on Automatic.
- **Invite links:** `…/Trivia2026/?room=FRIDAY-99` opens that room and joins straight away; `#watch-FRIDAY-99` opens it to watch.

## Spectating

- Anyone can tap **👁️ Just watch** instead of joining, and players can tap **👁️ Spectate** to step out. Spectators see the
  live game, can chat and talk, and never count towards turns, answers, timers or wins.
- In races, anyone who has finished automatically watches the others live (pick who to follow, with their death count).
- On the home page, every live room on the board has **👁️ Watch** next to **Join**, and the code box has
  **👁️ Watch live instead**, for anyone who can't join (game full or already running).
- When your match ends, **👀 Watch other live games** lists the other rooms posted on the dashboard: one tap to watch.
- The organiser can move any player to the spectators and back (**👁️** / **Let play** in 👥 Players), before, during
  or after a match. Someone arriving mid-game can **✋ Ask to join**; the organiser taps **Let in** (Ludo: if a seat is free).

## Organiser voice control

In 👥 Players the organiser can mute or unmute anyone (🔇 / 🎙️) and **Mute all**. A muted player's mic is switched off and
everyone else's device also silences them. Voice uses HD Opus: 48 kHz, 20 ms frames, error correction (FEC) and
silence suppression (DTX).

## Teaming up (Trivia, "Players (balanced)" teams)

In the lobby, players can pick **🤝 Team up with** someone; when they accept, both land on the same team (if it has room).

## Ludo for up to 6 players

2 to 4 players use the classic board; 5 or 6 players get a six-armed board. Removed or spectating players' turns are
skipped and everyone else's tokens stay where they are.

## Lobbies and removing players

- Each room shows a **QR code** and invite link with Copy and Share, so phones can scan to join.
- Players tap **I'm ready**; the organiser sees a ✓ next to each ready player.
- The organiser can remove anyone at any time: ✕ in the lobby, or **👥 Players** during a game, with a confirm step.
  The removed player sees "You were removed by the host", is cut from voice and chat, and can't rejoin by reloading or
  by using the same name, unless the organiser presses **Allow back**.
- The game carries on: in the quiz, a question ends as soon as everyone left has answered; in Ludo and Snakes the turn
  moves to the next player, and the last player standing wins; races keep running.
- If the organiser's tab closes, the room keeps going on its own (another device takes over refereeing). Organiser
  controls stay with the organiser login, so they can't be taken over by a player.

## Avatars, sound and points

- **Avatars:** when joining any game, players pick a preset face or upload a photo. The photo is cropped and shrunk on
  their own device to 64×64 (about 2 KB) before it is shared with the room. It shows on their Office Dash character,
  Ludo and Snakes tokens, and every leaderboard. Each device remembers the choice.
- **Sound:** every sound and all the music are synthesized in the browser with the Web Audio API (original
  chiptune written for Raxy-Gaming.PK, no audio files to break). Seven tunes: Party Starter on the home page and in
  lobbies, Brain Buzz in trivia and the Daily Challenge, Dice Day in Ludo and Snakes & Ladders, and one per race or
  battle (Office Sprint, Sneaky Steps, Iron March, Nitro Lines). Each game has its own sound pack: quiz ticks,
  correct/wrong buzzers and fanfares; dice rolls, steps, captures, ladders and snakes; jumps, chai chimes, power-ups,
  level-up and finish fanfares with a party horn; a doorbell when someone joins the organiser's room, a whoosh between
  screens, and a sound for every talk-bar reaction. Nothing plays until the first tap on the page. 🔊 turns effects
  on or off and 🎵 turns the music on or off (both in the header on every page); both are remembered on each device.
- **Help, FAQ and guides:** every page ends with a footer (Play, Learn, Help) and the home page with "New here?"
  boxes. Pages: How it works, How to play (every game: rules, points, controls on computer and phone, a tip), FAQ,
  What's new, Help & feedback and Privacy & safety (`#about`, `#how-to-play`, `#faq`, `#whats-new`, `#help`,
  `#privacy`; `#how-to-play:ludo` jumps to a game, and each game tile has a How to play link).
- **Organiser admin area:** **⚙️ Admin** at the top of the organiser dashboard opens a separate area with its own
  menu, one section per page: 🏠 Overview (a tile per section with its state: new messages, maintenance, backup
  password, today's sign-ins), 📬 Inbox, 💬 Lobby chat, 📣 Announcements, 🛠️ Site controls, 🔐 Security and
  📊 Activity log. The menu sits down the side on a computer and as a swipeable row on a phone; "← Back to the
  dashboard" returns to the games. The dashboard itself is just for starting and resuming games.
- **Help inbox:** the Help page sends problems, ideas and reports of bad behaviour (with the game, an optional room
  code, an optional email for a reply and, if the sender agrees, their browser and screen size) to ⚙️ Admin →
  **📬 Inbox** (the dashboard shows a chip when new ones arrive): New / Done / All, Mark done, Move to New, Delete
  (with a confirm), Reply by email.
- **Organiser account:** ⚙️ Admin → 🔐 Security: change the organiser password, set a backup password and hint
  ("Forgot password?" on the login page shows the hint; a backup sign-in can set a new password). ⚙️ Admin →
  📊 Activity log: each sign-in with the password used, device, time spent and what was done, time spent per day,
  password changes and wrong tries. Passwords are never shown: only one-way hashes are kept.
- **Site controls:** ⚙️ Admin → 🛠️ Site controls: maintenance mode (players see a notice with your message; help pages stay open) and an
  Active / Paused switch for every game (paused tiles say so and their rooms turn players away). The organiser
  always keeps full access.
- **Themes:** 🎨 in the header picks the look of the whole site on that device: Raxy Classic (the original), Retro
  Arcade (8-bit pixel titles and chunky buttons), Neon Party (glowing pink and cyan) or Daylight (a light page for
  bright rooms and projectors). Every theme is checked for readable text by the test suite.
- **Points:** Ludo: 10 for leaving base, 1 per square, 50 per capture, 100 per token home, 250 for the win.
  Snakes & Ladders: 1 per square, ladders pay their climb, snakes cost half the drop (never below 0), 250 for the win.
  Office Dash: 500 per level, speed bonus up to 1000, 10 per chai and 25 per bug fixed.

## Who can host

Only the organiser. The home page is for players: they type a room code (or tap a link) to join any Trivia, Emoji
Quiz, Ludo, Snakes & Ladders, Office Dash, Devil's Door, Tank Fire or Turbo Drift room, with no account. The
organiser logs in with a password; the server accepts new rooms, organiser actions and answer keys only from that
signed-in session (an HttpOnly cookie). Each player's device proves its player id with a private key it keeps, so
nobody can play as someone else.

See [SECURITY.md](SECURITY.md) for what protects the games and data and the known limits.

## Organiser controls

Shuffle Questions, Fetch New Questions Online, and Add Player / Team (works mid-game). To change the organiser
password, update the `ORGANISER_PASSWORD` secret in GitHub and run the deploy workflow (see
[DEPLOY.md](source/DEPLOY.md)); every old session ends at once.

Developed by Praveen😉

## Version history

- **4.7.0** (Jan 2027): a separate ⚙️ Admin area for the organiser with a menu of sections (Overview, Inbox,
  Lobby chat, Announcements, Site controls, Security, Activity log), one per page; the dashboard keeps only the games.
- **4.6.0** (Jan 2027): organiser account: change the password from the dashboard, a backup password with an optional
  hint (Forgot password?), and an activity log (sign-ins, password used, time spent per session and per day, actions,
  password changes, wrong tries); site controls: maintenance mode and Active / Paused switches for every game.
- **4.5.0** (Jan 2027): How it works, How to play for every game, FAQ, What's new, Privacy & safety and a Help
  page whose messages land in the organiser's 📬 Inbox; "New here?" boxes on the home page and a footer on every
  page; fluid layout that adjusts its sections and spacing to every screen.
- **4.4.0** (28 Dec 2026): site themes (Raxy Classic, Retro Arcade, Neon Party, Daylight) picked from 🎨 in the
  header; six new original chiptune tunes (home and lobbies, trivia, board games, Devil's Door, Tank Fire, Turbo Drift)
  on every device behind the 🎵 switch; fun sounds for joins, screen changes, reactions and wins.
- **4.0.0** (24 Dec 2026), Phase 2 of the Raxy-Gaming.PK upgrade: zero-trust core. One Cloudflare Worker serves
  site, API and rooms (free plan). Server-authoritative rooms (official time, server dice, answers hidden on the
  server, schema check on every message, private player keys). Organiser login with a hashed password, HttpOnly
  SameSite=Strict session cookie, CSRF tokens and lockout. Question bank no longer on the website. Strict CSP with
  no inline scripts, frame and permissions headers. Public relays retired. CI with npm audit, secret scan, lint,
  unit tests and an attack suite before every deploy. Online question fetch goes through the server.
- **3.6.0** (23 Dec 2026): security hardening: only the organiser's signed "room closed" ends a game; the game
  server locks out password guessing (8 tries, 15 minutes), drops oversized and flooding messages, and lets each
  connection act for one player only; the site blocks outside scripts (Content Security Policy). New SECURITY.md.
  Phones: races and battles fill the screen by themselves (iPhone included), controls never cover the track or each
  other, the voice bar moves aside, the full-screen button works on iPhones, compact car cards in the lobby.
- **3.5.0** (23 Dec 2026): installable app for Android, iPhone and computers (app icon, full screen, offline start, auto-updates); app and browser players share the same rooms.
- **3.4.0** (23 Dec 2026): Devil's Door: Devil's Return, 6 new levels (magnets, laser rhythm, gravity switches, real and fake checkpoints, collapsing bridge, shadow chaser); level sets in setup.
- **3.3.0** (23 Dec 2026): new game Turbo Drift Arena (6 tracks, 3 car classes, drift mini-turbos, nitro, ramps, oil, boost pads, roadblocks, missiles, traps, shields, ram dash, team scoring, live lap and sector board, spectating); phone layout fixes for Tank Fire.
- **3.2.0** (23 Dec 2026): new game Tank Fire (team arena, 8 arenas, up to 4 teams of 2, power-ups, storm, spectate, organiser controls); keyboard controls for the quiz, Ludo and Snakes & Ladders; Watch buttons on the home page.
- **3.1.0** (23 Dec 2026): home-page announcement board with one-tap join; custom room codes and `?room=` links; spectate mode in every game (watch live after your match, watch other live games); organiser mute / mute all; ask-to-join and let-in mid-game; quiz team-up requests; 6-player Ludo; HD Opus voice.
- **3.0.0** (23 Dec 2026): voice chat, text chat and floating reactions in every game; the organiser can remove players (confirm, removed screen, no rejoin, Allow back) with live recalculation; QR invites and ready checks; new game Devil's Door (15 troll levels, multiplayer race, deaths board); glass look and mobile layout touches.
- **2.1.0** (22 Dec 2026): the organiser picks a time limit per question for each Trivia round and for Emoji Quiz: 5, 10, 15 or 20 seconds (remembered for next time).
- **2.0.0** (22 Dec 2026): Office Dash in full screen with bright 3D-style art and a bigger hero; player avatars (a preset face or a photo) on characters, tokens and leaderboards; original music and a sound pack for each game, with sound and music toggles; points for Ludo, Snakes & Ladders and Office Dash; checkpoint fix.
- **1.x**: M&C Trivia quiz, Emoji Quiz, Ludo, Snakes & Ladders, Office Dash, organiser-only hosting, always-live rooms.
