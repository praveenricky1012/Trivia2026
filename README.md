# M&C Trivia

Live team games for the office: a quiz the organiser runs while everyone plays from their own phone, plus an
Emoji Quiz, Ludo, Snakes & Ladders and Office Dash (a live platformer race).

**Play:** https://praveenricky1012.github.io/Trivia2026/

## What's in this repo

| Path | What it is |
| --- | --- |
| `index.html` | The whole game (one file, works on GitHub Pages or opened from disk) |
| `quiz_bank.js` | The quiz bank: 344 questions (162 India, 182 global), 8 round types, Easy / Moderate / Hard |
| `config.js` | Settings. Leave `server: null` for the free relays, or add your game server address |
| `quiz-bank-tools/` | Import new questions with duplicate checks (see its README) |
| `source/` | Source code. `cd source && npm install && npm run build` rebuilds `index.html` |
| `source/server/` | Optional always-on backend (Cloudflare). See `SETUP-BACKEND.md` |

## Always live

The quiz runs on a shared schedule, not on the organiser's browser. If the organiser's tab sleeps or closes,
every phone keeps moving through the questions, one phone takes over refereeing, and the final results appear
automatically. With the optional game server, the answers also stay hidden on the server until each reveal.

## Questions

- Never repeated, within a game or in later games.
- **Reset & load fresh questions** deletes played questions for good and fetches new ones online.
- Question focus: India-focused, Global, 50/50 (default) or a custom mix, shown on screen as "Generating: …".
- Time limit: choose 5, 10, 15 or 20 seconds per question for each round (and for Emoji Quiz) in the game setup.
- Rounds: Weird Facts · Pop-Culture Decode · Emoji Quiz · Fact or Fiction · Office Survival · Brain Teasers ·
  Rapid Fire · Double-or-Nothing. Up to 20 questions per round.

## Office Dash

An original 2D platformer race (3 levels: Monday Morning, Deadline Rush, Rooftop Chai Break). Everyone races the
same levels at once on their own device, sees the others as ghosts, and the live board ranks levels finished, then
points. Phones get on-screen buttons; laptops use the arrow keys / A D and Space. The game fills its box, has a
⛶ Full screen button, and draws sharply on HiDPI screens. Each racer's character wears their avatar with a name tag.

## Avatars, sound and points

- **Avatars:** when joining any game, players pick a preset face or upload a photo. The photo is cropped and shrunk on
  their own device to 64×64 (about 2 KB) before it is shared with the room. It shows on their Office Dash character,
  Ludo and Snakes tokens, and every leaderboard. Each device remembers the choice.
- **Sound:** every sound and the Office Dash music are synthesized in the browser with the Web Audio API (original
  chiptune, no audio files to break). Each game has its own pack: quiz ticks, correct/wrong buzzers and fanfares;
  dice rolls, steps, captures, ladders and snakes; jumps, chai chimes, power-ups, level-up and finish fanfares.
  🔊 turns effects on or off and 🎵 turns the music on or off; both are remembered on each device.
- **Points:** Ludo: 10 for leaving base, 1 per square, 50 per capture, 100 per token home, 250 for the win.
  Snakes & Ladders: 1 per square, ladders pay their climb, snakes cost half the drop (never below 0), 250 for the win.
  Office Dash: 500 per level, speed bonus up to 1000, 10 per chai and 25 per bug fixed.

## Who can host

Only the organiser. The home page is for players: they type a room code to join any Trivia, Emoji Quiz, Ludo,
Snakes & Ladders or Office Dash room. Rooms are created from the organiser dashboard after login. Each room carries a certificate
signed with the organiser's key (which only the password unlocks), and players' devices refuse rooms without one.
With the game server, the server also refuses rooms from anyone not logged in as the organiser.

## Organiser controls

Shuffle Questions, Fetch New Questions Online, and Add Player / Team (works mid-game). To change the organiser
password: `cd source && node organiser-key.mjs NEWPASSWORD && npm run build` (see SETUP-BACKEND.md for the server).

Developed by Praveen😉

## Version history

- **2.1.0** (22 Dec 2026): the organiser picks a time limit per question for each Trivia round and for Emoji Quiz: 5, 10, 15 or 20 seconds (remembered for next time).
- **2.0.0** (22 Dec 2026): Office Dash in full screen with bright 3D-style art and a bigger hero; player avatars (a preset face or a photo) on characters, tokens and leaderboards; original music and a sound pack for each game, with sound and music toggles; points for Ludo, Snakes & Ladders and Office Dash; checkpoint fix.
- **1.x**: M&C Trivia quiz, Emoji Quiz, Ludo, Snakes & Ladders, Office Dash, organiser-only hosting, always-live rooms.
