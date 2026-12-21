# M&C Trivia

Live team games for the office: a quiz the organiser runs while everyone plays from their own phone, plus an
Emoji Quiz, Ludo and Snakes & Ladders.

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
- Rounds: Weird Facts · Pop-Culture Decode · Emoji Quiz · Fact or Fiction · Office Survival · Brain Teasers ·
  Rapid Fire · Double-or-Nothing. Up to 20 questions per round.

## Organiser controls

Shuffle Questions, Fetch New Questions Online, and Add Player / Team (works mid-game). The organiser password is
set at build time: `ORGANISER_PW=newpassword npm run build`.

Developed by Praveen😉
