# Turn on the always-on game server (Option A)

M&C Trivia already keeps running when the organiser's tab sleeps or closes (Option B: every phone follows the
same schedule and any phone can take over as referee). The game server adds:

- answers stay on the server until each reveal, so nobody can peek;
- the quiz keeps running even if **every** browser is closed, and anyone opening the room later sees the results;
- "Reset & load fresh questions" deletes played questions from the server's question store for good, and your
  play history follows you to any device.

It runs on Cloudflare's free plan. About 10 minutes, once.

## 1. Cloudflare account and keys

1. Sign up (free) at https://dash.cloudflare.com/sign-up.
2. Open **Workers & Pages** once. If it asks you to choose a `workers.dev` subdomain, pick one (e.g. `praveen`).
3. Copy your **Account ID**: on the Workers & Pages overview it's in the right-hand column.
4. Create an API token: profile icon → **My Profile** → **API Tokens** → **Create Token** → use the template
   **Edit Cloudflare Workers** → **Continue to summary** → **Create Token**. Copy the token (it's shown once).

## 2. Give the keys to GitHub (you type them, nobody else sees them)

In this repo: **Settings → Secrets and variables → Actions → New repository secret**, three times:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from step 1.4 |
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from step 1.3 |
| `ORGANISER_PASSWORD` | your organiser password (the same one you log in with) |

## 3. Deploy

**Actions** tab → **Deploy game server (Option A)** → **Run workflow**. When it turns green, open the run, click
**Deploy to Cloudflare** and find the address it printed, like `https://mc-trivia.praveen.workers.dev`.
Open `https://mc-trivia.praveen.workers.dev/health`: it should say `"ok": true`.

## 4. Point the game at it

Edit **config.js** at the top of this repo (pencil icon on GitHub) so it reads:

```js
window.MCT_CONFIG = { server: 'https://mc-trivia.praveen.workers.dev' };
```

Commit. After a minute the site shows "⚡ Connected to the always-on game server" on the home page.

To switch back to the free relays, set `server: null`. To test without changing the file, add `?server=off`
to the page address.

## Changing the organiser password

1. Site: in `source/`, run `node organiser-key.mjs NEWPASSWORD`, then `npm run build`, and commit. This re-locks the
   organiser key with the new password (rooms are certified with that key, so only the organiser can create them).
2. Game server (if you use one): update the `ORGANISER_PASSWORD` secret and run the deploy workflow again.

## Voice chat: optional TURN server

Voice chat needs no server of its own. Devices find each other through the room (the free relays or the game
server above) and then talk directly, using Google's and Cloudflare's free public STUN servers. Most home, mobile
and office networks work like this.

If people on one network show in voice but can't hear each other (often strict corporate Wi-Fi), add a TURN relay
in `config.js`. Use any provider (Cloudflare Calls TURN, Twilio, Metered) or your own coturn server:

```js
window.MCT_CONFIG = {
  server: null,
  turn: [{ urls: ['turn:turn.example.com:3478', 'turns:turn.example.com:5349'], username: 'USER', credential: 'PASS' }],
};
```

`config.js` is public, so anyone who opens the site can read these details. Use a TURN account with a usage cap or
short-lived credentials, never a password you use anywhere else.

## Deployment and testing checklist

1. Push to `main`; GitHub Pages serves `index.html`, `quiz_bank.js` and `config.js` within a minute or two.
2. Open the site on a laptop, log in as organiser, host a room, and scan the QR code with two phones.
3. On each phone press 🎙️ Join voice and allow the microphone: everyone should appear in the voice bar with a ping,
   and the speaker should glow. Try mute, push-to-talk and deafen.
4. Send a chat message and a reaction; check they appear on the other screens.
5. Tap I'm ready on the phones; the organiser sees the ✓ marks.
6. Start the game, then remove one player from 👥 Players: they see the removed screen, drop out of voice, and the
   game carries on. Reload their phone to confirm they can't rejoin; press Allow back to let them in again.
7. If someone can't hear others on office Wi-Fi, add a TURN server (above) and test again.
