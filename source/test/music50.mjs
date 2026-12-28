// The music: every song is well formed (8 bars of 8 steps, real chords, notes in a pleasant range), the songs are all
// different, each step plays sensible notes, and the song a screen asks for wins by level (site < room < game in progress),
// with the newest request breaking a tie and the song underneath coming back when a screen lets go.
import { SONGS, chordNotes, songStep, pushMusic, currentSong } from '../src/sfx.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const ids = Object.keys(SONGS);
ok(['party', 'quiz', 'board', 'dash', 'troll', 'battle', 'race'].every((k) => ids.includes(k)), `seven songs: ${ids.join(', ')}`);
for (const [id, s] of Object.entries(SONGS)) {
  const bad = [];
  if (!s.name) bad.push('no name');
  if (!(s.tempo >= 90 && s.tempo <= 180)) bad.push('tempo ' + s.tempo);
  if (s.lead.length !== 64) bad.push('lead has ' + s.lead.length + ' steps');
  if (s.chords.length !== 8) bad.push(s.chords.length + ' chords');
  try { s.chords.forEach(chordNotes); } catch (e) { bad.push(e.message); }
  if (s.lead[0] === -1) bad.push('starts on a hold');
  s.lead.forEach((m, i) => { if (!(m === 0 || m === -1 || (m >= 55 && m <= 96))) bad.push(`step ${i}: note ${m}`); if (m === -1 && s.lead[i - 1] === 0) bad.push(`step ${i}: holds a rest`); });
  if (s.lead.filter((m) => m > 0).length < 24) bad.push('too few notes');
  if (s.vol != null && !(s.vol > 0 && s.vol <= 1)) bad.push('volume ' + s.vol);
  ok(!bad.length, `${id} (“${s.name}”, ${s.tempo} bpm) is well formed ${bad.length ? bad.join('; ') : ''}`);
}
ok(new Set(ids.map((k) => SONGS[k].name)).size === ids.length, 'every song has its own name');
// no two songs share a bar of melody, so each screen really sounds different
const bars = new Map(); let shared = [];
for (const [id, s] of Object.entries(SONGS)) for (let b = 0; b < 8; b++) { const key = s.lead.slice(b * 8, b * 8 + 8).join(','); if (bars.has(key) && bars.get(key) !== id) shared.push(`${bars.get(key)}/${id}`); bars.set(key, id); }
ok(!shared.length, `no bar of melody is shared between songs ${shared.join(' ')}`);

const ch = chordNotes('Am');
ok(ch.root === 9 && ch.notes.join() === '69,72,76', 'Am is A C E'); ok(chordNotes('Bb').notes.join() === '70,74,77', 'Bb is B♭ D F');
let thrown = false; try { chordNotes('H7'); } catch { thrown = true; } ok(thrown, 'an unknown chord is refused');

// what each step plays
let stepBad = [];
for (const [id, s] of Object.entries(SONGS)) for (let i = 0; i < 64; i++) {
  const st = songStep(s, i);
  for (const x of st.notes) if (!(Number.isFinite(x.m) && x.m >= 29 && x.m <= 100 && x.len > 0 && x.len <= 8 && x.vol > 0 && x.vol <= 0.2)) stepBad.push(`${id}@${i}:${JSON.stringify(x)}`);
  if (s.lead[i] > 0 && !st.notes.some((x) => x.voice === 'lead' && x.m === s.lead[i])) stepBad.push(`${id}@${i}: lead note missing`);
}
ok(!stepBad.length, `every step plays notes in range at safe volumes ${stepBad.slice(0, 3).join(' ')}`);
const held = songStep(SONGS.party, 8).notes.find((x) => x.voice === 'lead');
ok(held && held.len === 2, 'a held note lasts until the next note (party, bar 2: 2 steps)');
ok(songStep(SONGS.dash, 0).notes.some((x) => x.voice === 'bass' && x.m === 36) && songStep(SONGS.dash, 8).notes.some((x) => x.voice === 'bass' && x.m === 33), 'Office Dash keeps its original bass line (C2, then A1)');
const beats = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => songStep(SONGS.party, i));
ok(beats[0].kick && beats[4].kick && beats[2].snare && beats[6].snare && beats.every((b) => b.hat), 'party drums: kick on 1 and 3, snare on 2 and 4, hats on every step');

// which song plays
ok(currentSong() === null, 'nothing plays before a screen asks');
const site = pushMusic('party', 0); ok(currentSong() === 'party', 'the site plays the party song');
const room = pushMusic('quiz', 1); ok(currentSong() === 'quiz', 'a trivia room plays its own song');
const late = pushMusic('party', 0); ok(currentSong() === 'quiz', 'the site asking again later does not drown out the room (a room opened from an invite link)');
late();
const race = pushMusic('race', 2); ok(currentSong() === 'race', 'a race in progress plays over the room');
const room2 = pushMusic('board', 1); ok(currentSong() === 'race', 'a room opening during a race does not interrupt it');
race(); ok(currentSong() === 'board', 'when the race ends, the newest room song comes back');
room2(); ok(currentSong() === 'quiz', 'closing that room brings back the one underneath');
room(); ok(currentSong() === 'party', 'leaving the room brings back the party song');
const none = pushMusic('nope', 1); ok(currentSong() === null, 'an unknown song plays nothing'); none();
site(); ok(currentSong() === null, 'nothing plays once every screen has let go');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
