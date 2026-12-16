# M&C Trivia

A live team quiz for the office. The organiser runs the game from one browser; everyone else plays from their own phone or laptop.

**Play:** https://praveenricky1012.github.io/team-tamasha/

## What's in this repo

| Path | What it is |
| --- | --- |
| `index.html` | The whole game (one file, works on GitHub Pages or opened from disk) |
| `quiz_bank.js` | The quiz bank: 169 questions across 7 rounds, Easy / Moderate / Hard |
| `quiz-bank-tools/` | Import new questions with duplicate checks (see its README) |
| `source/` | Source code. `cd source && npm install && npm run build` rebuilds `index.html` |

## Rounds

Funny Trivia & Weird Facts · Emoji, Meme & Pop-Culture Decode · Fact or Fiction: Work & Tech MythBusters · Office Survival & Workplace Scenarios · Brain Teasers, Logic & Lateral Thinking · Rapid Fire Lightning Round · Double-or-Nothing Risk Round. Up to 20 questions per round.

## Rules the game enforces

- A question is never repeated, within a game or in later games, until the organiser presses **Reset history**. Nothing resets by itself.
- Played questions are remembered in the organiser's browser (`playedQuizIds`).

## Organiser controls

**Shuffle Questions**, **Fetch New Questions Online** (The Trivia API and Open Trivia DB, with duplicate checks), and **Add Player / Team**, which also works mid-game without stopping the timer.

The organiser password is set at build time. To change it, run `ORGANISER_PW=newpassword npm run build`.

Developed by Praveen😉
