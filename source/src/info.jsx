// Raxy-Gaming.PK information pages: how it works, how to play each game, FAQ, what's new, help & feedback, privacy
// & safety; the "New here?" boxes at the bottom of the home page; and the site footer on every page.
// Pages are hash routes (#about, #how-to-play, #faq, #whats-new, #help, #privacy; #how-to-play:ludo jumps to a game).
import React, { useEffect, useRef, useState } from 'react';
import { api } from './auth.js';
import { sfx } from './sfx.js';
import { KINDS, TOPICS, LIMITS } from '../server/feedback.js';

export const INFO_PAGES = [
  { id: 'about', title: 'How it works', icon: '✨' },
  { id: 'how-to-play', title: 'How to play', icon: '🎮' },
  { id: 'faq', title: 'FAQ', icon: '❓' },
  { id: 'whats-new', title: "What's new", icon: '📰' },
  { id: 'help', title: 'Help & feedback', icon: '🛟' },
  { id: 'privacy', title: 'Privacy & safety', icon: '🔒' },
];
export const INFO_RE = /^#(about|how-to-play|faq|whats-new|help|privacy)(?::([a-z-]{2,20}))?$/;
export const KIND_LABEL = { problem: '🛠️ Something is broken', idea: '💡 An idea or suggestion', behaviour: '🚩 Someone behaving badly', other: '💬 Something else' };
export const KIND_SHORT = { problem: '🛠️ Problem', idea: '💡 Idea', behaviour: '🚩 Behaviour', other: '💬 Other' };
export const TOPIC_LABEL = { site: 'The whole site', trivia: 'Trivia Quiz', emoji: 'Emoji Quiz', ludo: 'Ludo', snakes: 'Snakes & Ladders', dash: 'Office Dash', devil: 'Devil’s Door', tank: 'Tank Fire', turbo: 'Turbo Drift', daily: 'Daily Challenge', voice: 'Voice & chat', app: 'The app (installed)', other: 'Something else' };
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '';

/* ---------- the content ---------- */
const JOIN_STEPS = [
  ['Get the room code', 'Your organiser shares a code (like FRIDAY-99), a link or a QR code. Open rooms also appear under Live now on the home page.'],
  ['Type it in and tap Join', 'On the home page, in any up-to-date browser or the installed app. No account, no download.'],
  ['Pick your name, face and team', 'Choose a preset face or take a photo (it is shrunk to a tiny 64×64 picture on your phone before anyone sees it). Tap I’m ready.'],
  ['Play on your phone', 'Questions, dice and controls are on your own screen. The organiser can put the room on a TV with 📺 Big screen so everyone sees the scores.'],
];

const GAMES = [
  { id: 'trivia', e: '🧠', name: 'Trivia Quiz', n: 'Any group, in teams', goal: 'Answer faster and better than the other teams.',
    rules: ['The organiser picks the rounds (Weird Facts, Pop-Culture Decode, Emoji Quiz, Fact or Fiction, Office Survival, Brain Teasers, Rapid Fire, Double-or-Nothing), the India / Global mix and 5 to 20 seconds per question.',
      'A right answer scores 100 points plus a speed bonus of up to 50, times the round’s multiplier. Answer right 2, 3 or 5 times in a row for ×1.2, ×1.5 or ×2.',
      'In Double-or-Nothing, tap 🎲 to risk it: right doubles your points, wrong loses up to 100.',
      'The answer is revealed when time is up. Questions are never repeated in later games.'],
    keys: [['Answer', '1–4 or A–D, or click', 'Tap an answer']], tip: 'Teams win together: talk it over in voice chat before the timer runs out.' },
  { id: 'emoji', e: '😜', name: 'Emoji Quiz', n: 'Any group', goal: 'Decode films, phrases and places written in emojis.',
    rules: ['Each puzzle is a row of emojis with four answers to choose from.', 'Scoring and speed bonus work like the Trivia Quiz. The organiser picks 5 to 20 seconds per puzzle.'],
    keys: [['Answer', '1–4 or A–D, or click', 'Tap an answer']], tip: 'Say the emojis out loud: the pun often jumps out.' },
  { id: 'ludo', e: '🎲', name: 'Ludo', n: '2 to 6 players', goal: 'Bring all four of your tokens home first.',
    rules: ['Take turns to roll. Move a token by the number rolled; land on a rival to send it back to base.', 'Two to four players use the classic board; five or six get a six-armed board.', 'Points: 10 for leaving base, 1 per square, 50 per capture, 100 per token home, 250 for the win.', 'If someone is away, their turn is skipped after a while so the game keeps moving.'],
    keys: [['Roll', 'Space or Enter, or click the dice', 'Tap the dice'], ['Move a token', '1–4, or click it', 'Tap a glowing token']], tip: 'Spread your tokens out: one token far ahead is easy to capture.' },
  { id: 'snakes', e: '🐍', name: 'Snakes & Ladders', n: '2 to 6 players', goal: 'Reach the last square first.',
    rules: ['Roll and move. Ladders carry you up; snakes slide you down.', 'Points: 1 per square, ladders pay their climb, snakes cost half the drop (never below 0), 250 for the win.'],
    keys: [['Roll', 'Space or Enter, or click the dice', 'Tap the dice']], tip: 'Pure luck, so cheer loudly: that’s half the fun.' },
  { id: 'dash', e: '🏃', name: 'Office Dash', n: 'Up to 16 racers', goal: 'Race through three office levels faster than everyone else.',
    rules: ['Everyone runs the same levels at once and sees the others as ghosts.', 'The board ranks levels finished, then points: 500 per level, a speed bonus of up to 1000, 10 per chai and 25 per bug fixed.'],
    keys: [['Move', '← → or A D', '◀ ▶ buttons'], ['Jump', 'Space, ↑ or W', 'JUMP']], tip: 'Grab a samosa: it lets you jump again in mid-air.' },
  { id: 'devil', e: '😈', name: 'Devil’s Door', n: 'Up to 16 racers', goal: 'Clear troll levels where nothing is what it seems.',
    rules: ['Floors give way, spikes pop up, the controls flip and the door runs away. Every level has been checked by a solver, so every level can be beaten.', 'The organiser picks a level set (the first 5, 10 or 15, the six Devil’s Return levels, or all 21) and a time limit.', 'Each level: 300 points plus a speed bonus of up to 300, minus 15 per death (never below 100).'],
    keys: [['Move', '← → or A D', '◀ ▶ buttons'], ['Jump', 'Space, ↑ or W', 'JUMP']], tip: 'Dying is how you learn the level. Watch where the others’ ghosts die.' },
  { id: 'tank', e: '💥', name: 'Tank Fire', n: 'Up to 8, in teams of 2', goal: 'Destroy more rival tanks than the other teams.',
    rules: ['Tanks have 100 HP. Shells do 25 and bounce off grey steel; missiles do 60; barrels explode. Destroyed tanks come back in 3 seconds.', 'Power-ups appear on glowing rings: missiles, triple shot, shield, turbo and repair.', 'Scoring: 100 per kill, 10 per crate, 25 per barrel. Most team kills wins. ❓ How to play shows the controls during the battle.'],
    keys: [['Drive', 'WASD or arrows', 'Left stick'], ['Aim and fire', 'Mouse aims; Space, F or click fires', 'Right stick (push all the way to fire)'], ['Special / reload', 'E / R', '⭐ / ⟳']], tip: 'Bounce shells off the grey steel walls to hit tanks hiding behind cover.' },
  { id: 'turbo', e: '🏎️', name: 'Turbo Drift', n: 'Up to 8, in teams of 2', goal: 'Win races for your team with drifts, nitro and gadgets.',
    rules: ['Pick a car: Comet GT (top speed), Kitsune DR (drifting fills nitro faster) or Bulldog RX (heavy rammer).', 'Hold Drift while steering to slide; the longer the slide, the bigger the boost when you let go.', 'Places score 10, 8, 6, 5, 4, 3, 2, 1 for your team, plus 2 per hit on a rival.'],
    keys: [['Drive', 'W/↑ gas, S/↓ brake, A D or ← → steer', 'Automatic gas, STEER slider, BRAKE'], ['Tricks', 'Space drift, Shift nitro, F fire, E ram', 'DRIFT, 🔥 nitro, 🎯 fire, 💥 ram']], tip: 'Save nitro for the straight after a long drift.' },
  { id: 'daily', e: '📅', name: 'Daily Challenge', n: 'Everyone, on their own', goal: 'Ten questions a day, the same for everyone. One go.',
    rules: ['Open it from the home page. New questions every day at midnight India time.', 'You have 15 seconds per question. Right answers score 100 plus up to 50 for speed.', 'Finish on days in a row to build a streak. The weekly board runs Monday to Sunday.'],
    keys: [['Answer', 'Click an answer', 'Tap an answer']], tip: 'Come back tomorrow: a missed day starts your streak again.' },
];

const COUNT_WORD = { 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen', 14: 'Fourteen', 15: 'Fifteen' };
const FAQ = [
  ['Is Raxy-Gaming.PK free?', 'Yes. Every game is free to play, with no ads and no purchases.'],
  ['Do I need an account or an app?', 'No. Players just type the room code. You can install the site as an app (📲 Get the app on the home page) for a full-screen icon, but the browser works just as well. Only the organiser logs in.'],
  ['How do I join a game?', 'Ask your organiser for the room code, type it on the home page and tap Join. You can also open their invite link, scan the QR code, or tap Join under Live now.'],
  ['Who can start a game?', 'Only the organiser can open rooms. If you want a game, ask them to open one and share the code.'],
  ['How many people can play?', GAMES.filter((g) => g.id !== 'daily').map((g) => `${g.name}: ${g.n.charAt(0).toLowerCase() + g.n.slice(1)}.`).join(' ') + ' Anyone else can watch.'],   // built from the games list, so a new game shows up by itself
  ['Can we play from different places?', 'Yes. Rooms are online, so everyone with the code can join from anywhere, and every room has voice chat, text chat and reactions.'],
  ['Which devices work?', 'Phones, tablets and computers with an up-to-date browser such as Chrome, Edge, Safari or Firefox, and the installed app on Android, iPhone and computers.'],
  ['I can’t hear any sound. What should I do?', 'Tap the page once (browsers only allow sound after a tap), then check 🔊 sound effects and 🎵 music in the header, your phone’s silent switch and its volume.'],
  ['Voice chat isn’t working.', 'Allow the microphone when your browser asks. Some strict office networks block voice; you can still listen, chat and play. Voice works best with up to 8 people talking.'],
  ['My page reloaded. Did I lose my place?', 'No. Open the same room again on the same phone or computer (with the code or the link) and you are back in your place: your device remembers who you are.'],
  ['Can I just watch?', 'Yes. Tap 👁️ Just watch in a room, or 👁️ Watch next to any live room on the home page. Watchers can chat, talk and back a winner in Crowd Mode.'],
  ['Where do the quiz questions come from?', 'From the organiser’s question bank and free public trivia sites. New questions arrive every night, and a question is never repeated in later games.'],
  ['Is it suitable for children?', 'The games are made for office teams and friends. Chat and voice are live and are moderated by the organiser, not checked in advance, so younger players should play with an adult nearby.'],
  ['What if someone is rude?', 'The organiser can mute or remove anyone, and moderates the lobby chat. You can also report it on the Help page with the room code.'],
  ['How do I report a problem or suggest something?', 'Use the Help page. Tell us what happened and which game it was. Add your email if you would like a reply.'],
];

const NEWS = [
  { v: '4.7.0', date: 'January 2027', title: 'A tidier organiser dashboard', items: ['Organiser tools such as the inbox, lobby chat moderation, announcements and site controls now sit in their own ⚙️ Admin area, one section at a time.', 'The dashboard itself is just for starting games.'] },
  { v: '4.6.0', date: '2 January 2027', title: 'Maintenance notices and paused games', items: ['When the site is being worked on, players see a notice from the organiser, and How to play, FAQ and Help stay open.', 'The organiser can pause a game: its tile says so until it is back.'] },
  { v: '4.5.0', date: 'January 2027', title: 'Help, FAQ and how-to-play guides', items: ['A How to play guide for every game, an FAQ, and this What’s new page.', 'A Help page to report problems, share ideas or report bad behaviour, straight to the organiser’s inbox.', 'A footer with quick links on every page.'] },
  { v: '4.4.0', date: '2 January 2027', title: 'Themes, music and fun sounds', items: ['Pick a look with 🎨: Raxy Classic, Retro Arcade, Neon Party or Daylight.', 'Seven original chiptune tunes for the home page, quizzes, board games and every race or battle.', 'A doorbell when someone joins, sounds for reactions, and a party horn on every win.'] },
  { v: '4.3.1', date: '26 December 2026', title: 'Daily Challenge streaks', items: ['Streaks for finishing the Daily Challenge on days in a row.', 'A weekly board, Monday to Sunday.'] },
  { v: '4.3.0', date: '24 December 2026', title: 'Fresh questions every night', items: ['New questions arrive at midnight India time, and no question repeats.'] },
  { v: '4.2', date: '24 December 2026', title: 'Run it back, Crowd Mode and the Daily Challenge', items: ['One tap starts the same game again with the same players.', 'Watchers back a winner in Crowd Mode.', 'The Daily Challenge: ten questions a day, the same for everyone.'] },
  { v: '4.1', date: '24 December 2026', title: 'Raxy-Gaming.PK is here', items: ['A new name, look and home page with Live now, lobby chat and a big-screen view.'] },
  { v: '4.0', date: '24 December 2026', title: 'Every room refereed by the server', items: ['Games keep running and stay fair even if the organiser’s tab closes.'] },
  { v: '3.x', date: '23 December 2026', title: 'Voice chat, Tank Fire, Turbo Drift and the app', items: ['Voice chat, text chat and reactions in every game.', 'New games: Tank Fire and Turbo Drift; six new Devil’s Door levels.', 'Install the site as an app on Android, iPhone and computers.'] },
];

/* ---------- pieces ---------- */
const link = (page, section) => '#' + page + (section ? ':' + section : '');
function Steps() {
  return <ol className="joinsteps">{JOIN_STEPS.map(([h, p]) => <li key={h}><b>{h}</b><span>{p}</span></li>)}</ol>;
}

function About() {
  return (<>
    <p className="infolede">Raxy-Gaming.PK is a set of free party games for office teams and friends. The organiser opens a room; everyone joins from their own phone with a code and plays together, in the same room or from anywhere.</p>
    <h2>Join in four steps</h2>
    <Steps />
    <h2>What makes it different</h2>
    <ul className="ticks">
      <li><b>No sign-up, no download.</b> A room code is all a player needs. The site also installs as an app.</li>
      <li><b>Big screen + phones.</b> Each player uses their own screen; 📺 Big screen shows the room on a TV or projector.</li>
      <li><b>Always live and fair.</b> The game server keeps the score, times every answer and rolls the dice, so games carry on even if the organiser’s tab closes.</li>
      <li><b>Talk while you play.</b> Voice chat, text chat and emoji reactions in every room.</li>
      <li><b>{COUNT_WORD[GAMES.length] || GAMES.length} ways to play.</b> {GAMES.slice(0, -1).map((g) => g.name).join(', ')} and {GAMES[GAMES.length - 1].name}. See <a href={link('how-to-play')}>How to play</a>.</li>
    </ul>
    <h2>Who runs it</h2>
    <p>Raxy-Gaming.PK was developed by Praveen and runs free on Cloudflare. Only the organiser can open rooms; players never need a login. Questions or ideas? <a href={link('help', 'idea')}>Send a message</a>.</p>
  </>);
}

function HowToPlay({ section }) {
  return (<>
    <p className="infolede">Every game is played on your own phone or computer. Join with a code, then follow the game below.</p>
    <h2>Joining a room</h2>
    <Steps />
    <nav className="gamejump" aria-label="Jump to a game">{GAMES.map((g) => <a key={g.id} href={link('how-to-play', g.id)} className={section === g.id ? 'on' : ''}>{g.e} {g.name}</a>)}</nav>
    {GAMES.map((g) => (
      <section key={g.id} id={'play-' + g.id} className="gamehow card" aria-labelledby={'h-' + g.id}>
        <h2 id={'h-' + g.id}><span aria-hidden="true">{g.e}</span> {g.name}</h2>
        <p className="meta"><b>{g.n}</b> · {g.goal}</p>
        <ul>{g.rules.map((r) => <li key={r}>{r}</li>)}</ul>
        <table className="keytable"><caption className="sr">Controls for {g.name}</caption><thead><tr><th scope="col">Action</th><th scope="col">💻 Computer</th><th scope="col">📱 Phone</th></tr></thead>
          <tbody>{g.keys.map(([a, pc, ph]) => <tr key={a}><th scope="row">{a}</th><td>{pc}</td><td>{ph}</td></tr>)}</tbody></table>
        <p className="tip"><b>Tip:</b> {g.tip}</p>
      </section>
    ))}
    <h2>Watching and cheering</h2>
    <ul className="ticks">
      <li><b>👁️ Just watch</b> instead of joining, or step out with 👁️ Spectate. Watchers never count towards turns or wins.</li>
      <li><b>Crowd Mode:</b> watchers back a winner before the start; at the end everyone sees who called it.</li>
      <li><b>🎙️ Join voice</b>, 💬 chat and 😀 reactions work in every room. Hold the button or V for push-to-talk.</li>
    </ul>
  </>);
}

function Faq() {
  return (<>
    <p className="infolede">Quick answers to the questions players ask most. Still stuck? <a href={link('help')}>Ask on the Help page</a>.</p>
    <div className="faqlist">{FAQ.map(([q, a]) => <details key={q} className="faq"><summary>{q}</summary><p>{a}</p></details>)}</div>
  </>);
}

function WhatsNew() {
  return (<>
    <p className="infolede">The latest updates to Raxy-Gaming.PK, newest first.</p>
    <ol className="news">{NEWS.map((n) => (
      <li key={n.v} className="card"><p className="meta"><span className="vtag">v{n.v}</span> {n.date}</p><h2>{n.title}</h2><ul>{n.items.map((x) => <li key={x}>{x}</li>)}</ul></li>
    ))}</ol>
  </>);
}

function Privacy() {
  return (<>
    <p className="infolede">Raxy-Gaming.PK keeps as little about you as it can. There are no accounts, no ads and no tracking scripts.</p>
    <h2>Kept on your device</h2>
    <p>Your name, your face or photo, a random player id with its private key (so nobody else can play as you), and your theme and sound settings. They stay in your browser; clearing the site’s data removes them.</p>
    <h2>Kept on the game server</h2>
    <ul className="ticks">
      <li><b>In a room:</b> your name, your small 64×64 picture, your team, your moves and scores, and the room’s chat.</li>
      <li><b>Lobby chat:</b> the latest 100 messages. The organiser can delete messages.</li>
      <li><b>Daily Challenge:</b> your name, scores and streak, under your random player id.</li>
      <li><b>Help messages:</b> what you write, plus the email, room code and device note if you add them, until the organiser deletes them.</li>
      <li>Network addresses are used to stop spam and abuse. The Daily Challenge, lobby chat and Help inbox keep them only as a one-way scrambled code.</li>
    </ul>
    <h2>Voice chat</h2>
    <p>Voice goes directly between the players’ devices, not through the game server, and is not recorded. To find a route between devices, your browser asks public connection servers (Google and Cloudflare), which see your network address but not your voice.</p>
    <h2>Playing safely</h2>
    <ul className="ticks">
      <li>Only the organiser can open rooms, and the organiser can mute, move or remove anyone.</li>
      <li>Nobody can pose as the organiser, and lobby chat allows no links. Names and messages always show as plain text.</li>
      <li>Chat and voice are live, not checked in advance. Younger players should play with an adult nearby.</li>
      <li>See something wrong? <a href={link('help', 'behaviour')}>Report it</a> with the room code.</li>
    </ul>
    <p className="small">The site runs on Cloudflare, which keeps short technical logs of requests to keep the service running.</p>
  </>);
}

// a short note about the browser and screen, only if the sender agrees
function deviceNote() {
  try {
    const ua = navigator.userAgent, b = /Edg\/(\d+)/.exec(ua) ? 'Edge ' + /Edg\/(\d+)/.exec(ua)[1] : /CriOS\/(\d+)/.exec(ua) ? 'Chrome ' + /CriOS\/(\d+)/.exec(ua)[1] : /Chrome\/(\d+)/.exec(ua) ? 'Chrome ' + /Chrome\/(\d+)/.exec(ua)[1]
      : /Firefox\/(\d+)/.exec(ua) ? 'Firefox ' + /Firefox\/(\d+)/.exec(ua)[1] : /Version\/(\d+).*Safari/.exec(ua) ? 'Safari ' + /Version\/(\d+)/.exec(ua)[1] : 'Browser';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'device';
    const app = matchMedia && matchMedia('(display-mode: standalone)').matches ? ' · app' : '';
    return `${b} · ${os} · ${innerWidth}×${innerHeight}${app}${VERSION ? ' · v' + VERSION : ''}`;
  } catch { return ''; }
}
const QUICK = [
  ['No sound?', 'Tap the page once, then check 🔊 and 🎵 in the header.'],
  ['Can’t join?', 'Check the code with your organiser; codes are letters, numbers and dashes.'],
  ['Stuck or frozen?', 'Reload the page: you come back to your place in the room.'],
];
export function HelpForm({ start }) {
  const t0 = useRef(Date.now());
  const [kind, setKind] = useState(KINDS.includes(start) ? start : 'problem'), [topic, setTopic] = useState('site');
  const [text, setText] = useState(''), [contact, setContact] = useState(''), [room, setRoom] = useState(''), [hp, setHp] = useState('');
  const [withDevice, setWithDevice] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sent, setSent] = useState(false);
  const note = deviceNote(), left = LIMITS.MAX_TEXT - text.length;
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (text.trim().length < LIMITS.MIN_TEXT) { setErr('Tell us a little more (at least 10 characters).'); return; }
    setBusy(true);
    const r = await api('/api/feedback', { method: 'POST', body: { kind, topic, text, contact: contact.trim(), room: room.trim(), device: withDevice ? note : '', hp, ms: Date.now() - t0.current } });
    setBusy(false);
    if (r.ok) { setSent(true); sfx('ui', 'sparkle'); } else { setErr(r.data.error || 'Could not send. Check your connection and try again.'); sfx('ui', 'boing'); }
  };
  if (sent) return (
    <div className="card sentnote" role="status"><h2>Thanks! Your message is on its way 📬</h2>
      <p>It went straight to the organiser’s inbox.{contact.trim() ? ' If they need to, they will reply to ' + contact.trim() + '.' : ''}</p>
      <button type="button" className="b" onClick={() => { setSent(false); setText(''); setRoom(''); t0.current = Date.now(); }}>Send another message</button></div>
  );
  return (
    <form className="card helpform" onSubmit={submit} noValidate>
      <fieldset className="kinds"><legend>What is it about?</legend>
        {KINDS.map((k) => <label key={k} className={'fbkind' + (kind === k ? ' on' : '')}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />{KIND_LABEL[k]}</label>)}
      </fieldset>
      <label className="lbl" htmlFor="fb-topic">Which part of the site?</label>
      <select id="fb-topic" className="in" value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}</select>
      <label className="lbl" htmlFor="fb-text">{kind === 'idea' ? 'Your idea' : kind === 'behaviour' ? 'What happened, and who was it?' : 'What happened?'}</label>
      <textarea id="fb-text" className="in" rows={6} maxLength={LIMITS.MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="fb-count"
        placeholder={kind === 'idea' ? 'A new game, a round type, something to make it better…' : 'What were you doing, what did you expect, and what happened instead?'} />
      <p id="fb-count" className={'small count' + (left < 80 ? ' low' : '')}>{left} characters left</p>
      <div className="row2">
        <div><label className="lbl" htmlFor="fb-room">Room code <span className="optl">(optional)</span></label>
          <input id="fb-room" className="in code" maxLength={12} value={room} onChange={(e) => setRoom(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))} placeholder="FRIDAY-99" autoComplete="off" spellCheck={false} /></div>
        <div><label className="lbl" htmlFor="fb-mail">Your email <span className="optl">(optional, for a reply)</span></label>
          <input id="fb-mail" className="in" type="email" maxLength={LIMITS.MAX_CONTACT} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
      </div>
      <label className="check"><input type="checkbox" checked={withDevice} onChange={(e) => setWithDevice(e.target.checked)} /> Add my browser and screen size (helps fix problems){withDevice && note ? <small> {note}</small> : null}</label>
      <div className="hpfield" aria-hidden="true"><label htmlFor="fb-web">Leave this empty</label><input id="fb-web" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></div>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="b go big" disabled={busy || __PREVIEW__}>{busy ? 'Sending…' : 'Send message'}</button>
      <p className="small">Only the organiser can read messages. Please don’t include passwords or private details.</p>
      {__PREVIEW__ && <p className="note">This preview can’t send messages. The live site can.</p>}
    </form>
  );
}
function Help({ section }) {
  return (<>
    <p className="infolede">Found a problem, have an idea, or need to report someone? Send it here. It goes straight to the organiser’s inbox.</p>
    <div className="quick">{QUICK.map(([h, p]) => <div key={h} className="card"><b>{h}</b><span>{p}</span></div>)}</div>
    <p className="small">More answers in the <a href={link('faq')}>FAQ</a>.</p>
    <h2>Send a message</h2>
    <HelpForm start={section} key={section || 'form'} />
  </>);
}

const BODY = { about: About, 'how-to-play': HowToPlay, faq: Faq, 'whats-new': WhatsNew, help: Help, privacy: Privacy };
export function InfoPage({ page, section, onExit }) {
  const p = INFO_PAGES.find((x) => x.id === page) || INFO_PAGES[0], Body = BODY[p.id];
  const top = useRef(null);
  useEffect(() => {   // land at the top of the page, or at the game the link pointed to
    const el = section && document.getElementById('play-' + section);
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
    if (top.current) top.current.focus({ preventScroll: true });
  }, [page, section]);
  return (
    <div className="infopage">
      <nav className="infotabs" aria-label="Information pages">{INFO_PAGES.map((x) => <a key={x.id} href={link(x.id)} className={x.id === p.id ? 'on' : ''} aria-current={x.id === p.id ? 'page' : undefined}><span aria-hidden="true">{x.icon}</span> {x.title}</a>)}</nav>
      <article className="infobody">
        <h1 ref={top} tabIndex={-1}><span aria-hidden="true">{p.icon}</span> {p.title}</h1>
        <Body section={section} />
        <p className="backhome"><button type="button" className="link" onClick={onExit}>← Back to the games</button></p>
      </article>
    </div>
  );
}

// the boxes at the bottom of the home page
export function InfoHub() {
  return (
    <section className="infohub" aria-labelledby="infoh">
      <div className="shelfhead"><h2 id="infoh">New here? Start with these</h2><p className="small">How it works, how to play each game, and where to get help.</p></div>
      <div className="hubcards">
        <div className="card"><h3>✨ How it works</h3><ol className="ministeps">{JOIN_STEPS.slice(0, 3).map(([h]) => <li key={h}>{h}</li>)}<li>Play on your phone</li></ol>
          <a className="b sm" href={link('how-to-play')}>How to play each game</a></div>
        <div className="card"><h3>📰 What’s new</h3><p className="small"><span className="vtag">v{NEWS[0].v}</span> {NEWS[0].title}</p><p className="small"><span className="vtag">v{NEWS[1].v}</span> {NEWS[1].title}</p>
          <a className="b sm" href={link('whats-new')}>All updates</a></div>
        <div className="card"><h3>🛟 Need help?</h3><p className="small">Quick answers in the FAQ, or send a problem or an idea to the organiser.</p>
          <div className="hubbtns"><a className="b sm" href={link('faq')}>FAQ</a><a className="b sm go" href={link('help')}>Help & feedback</a></div></div>
      </div>
    </section>
  );
}

// the footer on every page
export function SiteFooter({ onHome }) {
  const col = (h, items) => <div className="fcol"><h2>{h}</h2><ul>{items.map(([t, href, fn]) => <li key={t}>{fn ? <button type="button" className="link" onClick={fn}>{t}</button> : <a href={href}>{t}</a>}</li>)}</ul></div>;
  return (
    <footer className="foot sitefoot">
      <nav className="fcols" aria-label="Site links">
        {col('Play', [['Join a game', null, onHome], ['Daily Challenge', '#daily'], ['Watch live games', null, onHome]])}
        {col('Learn', [['How it works', link('about')], ['How to play', link('how-to-play')], ['FAQ', link('faq')], ['What’s new', link('whats-new')]])}
        {col('Help', [['Report a problem', link('help', 'problem')], ['Send an idea', link('help', 'idea')], ['Report bad behaviour', link('help', 'behaviour')], ['Privacy & safety', link('privacy')]])}
      </nav>
      <p className="fbottom"><span>Raxy-Gaming.PK · free party games, no sign-up{VERSION ? ' · v' + VERSION : ''}</span><span>Developed by Praveen😉</span></p>
    </footer>
  );
}
