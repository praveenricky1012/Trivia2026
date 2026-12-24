// Rules for the board games (pure functions, shared by every device and the optional backend).
// An avatar is either a preset ('e:😎') or a small JPEG photo (data URL); anything else is dropped.
export function cleanAvatar(a) {
  if (typeof a !== 'string') return null;
  if (a.startsWith('e:') && a.length <= 16) return a;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length <= 9000) return a;
  return null;
}
const first = (n) => (String(n).length <= 14 ? String(n) : String(n).split(/\s+/)[0]);   // short names stay whole
const pickOne = (arr, seed) => arr[Math.abs([...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % arr.length];
export const TURN_MS = 30000;
// Organiser moderation, shared by every game:
//  kick / unkick    remove a player (they can't rejoin) / let them back in
//  spec             move a player to the spectators (the organiser for anyone, or a player for themself)
//  admit            let a spectator, or someone who asked to join mid-game, into the game
//  vmute / vmuteAll the organiser mutes one player's voice, or everyone's
const kickedOf = (S) => (S.kicked ||= []);
const norm = (n) => String(n || '').trim().toLowerCase();
export const ROOM_EVENTS = ['kick', 'unkick', 'spec', 'admit', 'vmute', 'vmuteAll'];
const ROOM_SET = new Set(ROOM_EVENTS);
// a removed player can't come back, on a new device or under the same name, until the organiser allows it
export const isBlocked = (S, e) => kickedOf(S).includes(e.pid) || Object.values(S.kickedNames || {}).includes(norm(e.name));
// h: { remove(player, index, why), admit(pid, entry, at) → true if a seat was found }
export function moderate(S, e, h) {
  if (!ROOM_SET.has(e.t)) return false;
  S.kickedNames ||= {}; S.spect ||= {}; S.waiting ||= {}; S.vmuted ||= {};
  const say = (text, kind) => { S.events.unshift({ at: e.at, text, kind }); if (S.events.length > 12) S.events.pop(); };
  if (e.t === 'spec') {   // the organiser moves someone, or a player steps out to watch
    const target = e.byHost ? e.target : e.pid; if (typeof target !== 'string') return true;
    const i = S.players.findIndex((p) => p.pid === target);
    if (i >= 0) { const p = S.players[i]; S.players.splice(i, 1); if (S.ready) delete S.ready[target]; h.remove(p, i, 'spec'); S.spect[target] = { name: p.name, avatar: p.avatar || null, byHost: !!e.byHost }; say(`${p.name} is now watching 👁️`, 'spec'); }
    else if (S.waiting[target] && e.byHost) { S.spect[target] = { ...S.waiting[target], byHost: true }; delete S.waiting[target]; }
    return true;
  }
  if (!e.byHost || typeof (e.target || '') !== 'string') return true;
  if (e.t === 'vmute') { if (e.on) S.vmuted[e.target] = true; else delete S.vmuted[e.target]; return true; }
  if (e.t === 'vmuteAll') { S.muteAll = !!e.on; if (!e.on) S.vmuted = {}; say(e.on ? 'The organiser muted everyone 🔇' : 'Voice is open again 🎙️', 'mute'); return true; }
  if (e.t === 'admit') {
    const entry = S.spect[e.target] || S.waiting[e.target]; if (!entry || kickedOf(S).includes(e.target)) return true;
    if (h.admit(e.target, entry, e.at)) { delete S.spect[e.target]; delete S.waiting[e.target]; say(`${entry.name} joined the game ➕`, 'join'); }
    return true;
  }
  const k = kickedOf(S);
  if (e.t === 'unkick') { S.kicked = k.filter((x) => x !== e.target); delete S.kickedNames[e.target]; return true; }
  if (!k.includes(e.target)) k.push(e.target);
  for (const pool of [S.spect, S.waiting]) if (pool[e.target]) { S.kickedNames[e.target] = norm(pool[e.target].name); delete pool[e.target]; }
  const i = S.players.findIndex((p) => p.pid === e.target);
  if (i >= 0) { const p = S.players[i]; S.kickedNames[e.target] = norm(p.name); S.players.splice(i, 1); if (S.ready) delete S.ready[e.target]; h.remove(p, i, 'kick'); say(`${p.name} was removed by the organiser`, 'kick'); }
  return true;
}
// someone who can't take a seat right now (game running or full) waits for the organiser to let them in
export function wantsIn(S, e) {
  S.waiting ||= {}; S.spect ||= {};
  if (S.players.some((p) => p.pid === e.pid) || S.waiting[e.pid]) return;
  const sp = S.spect[e.pid];
  if (sp && sp.byHost) return;                    // moved to the spectators by the organiser: they decide
  delete S.spect[e.pid];
  S.waiting[e.pid] = { name: String(e.name || (sp && sp.name) || 'Player').slice(0, 24), avatar: cleanAvatar(e.avatar) || (sp && sp.avatar) || null, at: e.at };
}
// turn games: keep the turn on the right player after someone leaves; a lone survivor wins
function afterTurnKick(S, i, at, resetTurn) {
  if (S.phase === 'lobby' || S.phase === 'over') return;
  if (!S.players.length) { S.phase = 'over'; S.deadline = null; return; }
  if (S.players.length === 1) { const w = S.players[0]; S.phase = 'over'; S.winner = w.pid; S.deadline = null; S.points[w.pid] = (S.points[w.pid] || 0) + 250; S.events.unshift({ at, text: `${w.name} wins: last player standing! 🏆`, kind: 'win' }); return; }
  const turnIdx = S.turn % (S.players.length + 1);
  if (i < turnIdx) S.turn = turnIdx - 1;
  else if (i === turnIdx) { S.turn = turnIdx % S.players.length; resetTurn(); S.deadline = at + TURN_MS; }
  else S.turn = turnIdx;
}
export const GAME_TYPES = ['join', 'leave', 'roll', 'move', 'skip', 'emote', 'ready', 'spec', 'crowd'];   // 'start' is organiser-only (signed)
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; }
const die = (seed, n) => 1 + (hash(seed + ':' + n) % 6);
// The game server rolls the dice (e.r) so nobody can predict a roll; the seeded roll is only for the offline demo.
const rollOf = (e, script, n) => (Number.isInteger(e.r) && e.r >= 1 && e.r <= 6 ? e.r : die(script.seed, n));
const sorted = (log, gid) => log.filter((e) => e.gid === gid).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
export const LINES = {
  six: ['Chhakka! 🏏 Roll again', 'SIX! The crowd goes wild 🙌', 'Six! Lucky charm activated 🍀'],
  capture: ['Gotcha! Back to base 😈', 'Bye bye! 👋 Off you go', 'Captured! Revenge is sweet 🍬'],
  captured: ['Ouch! Sent home 😭', 'Betrayal! 💔', 'Back to square one 🏠'],
  home: ['Safe at home! 🏡', 'One more home 🎯'],
  snake: ['Ssssorry! 🐍 Down you go', 'Snake bite! 😱', 'Slippery slope 🐍💨'],
  ladder: ['Up you go! 🪜', 'Shortcut unlocked 🚀', 'Elevator to the top floor 🛗'],
  overshoot: ['Too far! Need the exact number 🎯', 'Overshot! Try again ⛔'],
  skip: ['Snoozed and lost the turn 😴', 'Turn skipped. Chai break? ☕'],
  win: ['Champion! 🏆', 'Undisputed winner 👑', 'Victory dance time 💃'],
};

/* ================= Ludo rules ================= */
// The board has one arm per colour: 4 arms (classic, 2 to 4 players) or 6 arms (5 or 6 players).
// Each arm adds 13 squares to the shared track; every colour has 5 home squares, then home.
export const LUDO_HEX = { red: '#ff5c6c', green: '#34d399', yellow: '#ffc83d', blue: '#3ab0ff', purple: '#b69cff', orange: '#ff8a3d' };
export const LUDO_COLORS = [
  { id: 'red', name: 'Red', hex: LUDO_HEX.red, start: 0 }, { id: 'green', name: 'Green', hex: LUDO_HEX.green, start: 13 },
  { id: 'yellow', name: 'Yellow', hex: LUDO_HEX.yellow, start: 26 }, { id: 'blue', name: 'Blue', hex: LUDO_HEX.blue, start: 39 },
];
export const LUDO_ARMS = { 4: ['red', 'green', 'yellow', 'blue'], 6: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] };
export const LUDO_MAX = 6;
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const FINISH = 56;   // classic board: 0..50 main track (51 squares), 51..55 home column, 56 home
export const ludoGeom = (arms) => ({ arms, ring: 13 * arms, lastMain: 13 * arms - 2, finish: 13 * arms + 4 });
export const isSafe = (cell) => cell % 13 === 0 || cell % 13 === 8;
const seatOrder = (n) => (n === 2 ? ['red', 'yellow'] : n === 3 ? ['red', 'green', 'yellow'] : n === 4 ? LUDO_ARMS[4] : n === 5 ? ['red', 'orange', 'yellow', 'green', 'blue'] : LUDO_ARMS[6]);
export const abs = (color, p) => (LUDO_COLORS.find((c) => c.id === color).start + p) % 52;   // classic board
export const absCell = (S, color, p) => ((S.armColors || LUDO_ARMS[4]).indexOf(color) * 13 + p) % (S.ring || 52);
export function ludoMoves(st, color, roll) {
  const fin = st.finish || FINISH;
  return st.tokens[color].map((p, k) => {
    if (p === fin) return null;
    if (p === -1) return roll === 6 ? k : null;
    return p + roll <= fin ? k : null;
  }).filter((k) => k != null);
}
export function ludo(script, logIn, now) {
  const S = { game: 'ludo', points: {}, kicked: [], ready: {}, spect: {}, waiting: {}, vmuted: {}, gid: script.gid, room: script.room, players: [], seats: {}, phase: 'lobby', turn: 0, roll: null, rolls: 0, sixes: 0, tokens: {}, events: [], winner: null, deadline: null, now, last: null, createdAt: script.createdAt,
    ...ludoGeom(4), armColors: LUDO_ARMS[4] };
  const log = sorted(logIn, script.gid);
  const say = (at, text, kind) => { S.events.unshift({ at, text, kind }); if (S.events.length > 10) S.events.pop(); };
  const cur = () => S.players[S.turn % S.players.length];
  const nextTurn = (at, extra) => { if (!extra) S.turn = (S.turn + 1) % S.players.length; S.roll = null; S.phase = 'roll'; S.deadline = at + TURN_MS; if (!extra) S.sixes = 0; };
  const seat = (pid, entry, at) => {
    if (S.phase === 'lobby') { if (S.players.length >= LUDO_MAX) return false; S.players.push({ pid, name: String(entry.name || 'Player').slice(0, 24), avatar: cleanAvatar(entry.avatar) }); S.points[pid] = S.points[pid] || 0; return true; }
    if (S.phase === 'over') return false;
    const free = S.armColors.filter((c) => !S.seats[c]); if (!free.length) return false;   // every arm on this board is taken
    const color = free[0]; S.seats[color] = pid; S.tokens[color] = [-1, -1, -1, -1];
    S.players.push({ pid, name: String(entry.name || 'Player').slice(0, 24), avatar: cleanAvatar(entry.avatar), color }); S.points[pid] = S.points[pid] || 0;
    say(at, `${entry.name} takes ${color} 🎨`); return true;
  };
  const room = {
    remove: (p, i) => { if (p.color) { delete S.tokens[p.color]; delete S.seats[p.color]; } afterTurnKick(S, i, S._at, () => { S.roll = null; S.phase = 'roll'; S.sixes = 0; }); },
    admit: seat,
  };
  for (const e of log) {
    if (e.at > now) break;
    S._at = e.at;
    if (moderate(S, e, room)) continue;
    if (e.t === 'join' && isBlocked(S, e)) continue;
    if (e.t === 'join' && S.phase === 'lobby' && !S.players.find((p) => p.pid === e.pid) && S.players.length < LUDO_MAX && !(S.spect[e.pid] && S.spect[e.pid].byHost)) { delete S.spect[e.pid]; S.players.push({ pid: e.pid, name: String(e.name || 'Player').slice(0, 24), avatar: cleanAvatar(e.avatar) }); S.points[e.pid] = 0; say(e.at, `${e.name} joined 👋`); continue; }
    if (e.t === 'join') { wantsIn(S, e); continue; }
    if (e.t === 'leave' && S.phase === 'lobby') { S.players = S.players.filter((p) => p.pid !== e.pid); continue; }
    if (e.t === 'ready' && S.phase === 'lobby') { if (S.players.find((p) => p.pid === e.pid)) (S.ready ||= {})[e.pid] = !!e.on; continue; }
    if (e.t === 'emote') { const p = S.players.find((x) => x.pid === e.pid); if (p) say(e.at, `${first(p.name)}: ${String(e.emoji).slice(0, 4)}`, 'emote'); continue; }
    if (e.t === 'start' && S.phase === 'lobby' && S.players.length >= 2 && e.byHost) {
      Object.assign(S, ludoGeom(S.players.length > 4 ? 6 : 4)); S.armColors = LUDO_ARMS[S.arms];
      const seats = seatOrder(S.players.length); S.players.forEach((p, k) => { p.color = seats[k]; S.seats[seats[k]] = p.pid; S.tokens[seats[k]] = [-1, -1, -1, -1]; });
      S.phase = 'roll'; S.turn = 0; S.deadline = e.at + TURN_MS; S.startedAt = e.at; say(e.at, `Game on! 🎲 ${S.arms === 6 ? '6-player board. ' : ''}Roll a six to leave base`); continue;
    }
    if (S.phase === 'roll' || S.phase === 'move') {
      const p = cur();
      if (e.t === 'skip' && e.turnNo === S.rolls + ':' + S.turn && e.at >= S.deadline) { say(e.at, `${first(p.name)}: ${pickOne(LINES.skip, e.id)}`, 'skip'); nextTurn(e.at); S.rolls++; continue; }
      if (e.pid !== p.pid) continue;
      if (e.t === 'roll' && S.phase === 'roll') {
        const r = rollOf(e, script, S.rolls++); S.roll = r; S.last = { pid: p.pid, roll: r, at: e.at, n: S.rolls };
        const moves = ludoMoves(S, p.color, r);
        if (r === 6) { S.sixes++; if (S.sixes === 3) { say(e.at, `${first(p.name)} rolled three sixes. Turn over! 😵`); nextTurn(e.at); continue; } }
        if (!moves.length) { say(e.at, `${first(p.name)} rolled ${r}. No moves 🤷`); nextTurn(e.at, false); continue; }
        S.phase = 'move'; S.deadline = e.at + TURN_MS; continue;
      }
      if (e.t === 'move' && S.phase === 'move') {
        const k = Number(e.token); const moves = ludoMoves(S, p.color, S.roll); if (!moves.includes(k)) continue;
        const from = S.tokens[p.color][k]; const to = from === -1 ? 0 : from + S.roll; S.tokens[p.color][k] = to;
        S.points[p.pid] += from === -1 ? 10 : S.roll;   // points: 10 for leaving base, 1 per square
        S.last = { pid: p.pid, color: p.color, token: k, from, to, at: e.at, roll: S.roll };
        let extra = S.roll === 6;
        if (to <= S.lastMain) {
          const cell = absCell(S, p.color, to);
          if (!isSafe(cell)) {
            for (const c of Object.keys(S.tokens)) if (c !== p.color) S.tokens[c].forEach((q, j) => { if (q >= 0 && q <= S.lastMain && absCell(S, c, q) === cell) { S.tokens[c][j] = -1; extra = true; S.points[p.pid] += 50; const v = S.players.find((x) => x.color === c); say(e.at, `${first(p.name)} captured ${first(v ? v.name : c)}! ${pickOne(LINES.capture, e.id)}`, 'capture'); S.last.capture = c; } });
          }
        }
        if (to === S.finish) { extra = true; S.points[p.pid] += 100; say(e.at, `${first(p.name)}: ${pickOne(LINES.home, e.id)}`, 'home'); }
        else if (S.roll === 6) say(e.at, `${first(p.name)}: ${pickOne(LINES.six, e.id)}`, 'six');
        if (S.tokens[p.color].every((q) => q === S.finish)) { S.points[p.pid] += 250; S.phase = 'over'; S.winner = p.pid; S.deadline = null; say(e.at, `${p.name} wins! ${pickOne(LINES.win, e.id)}`, 'win'); continue; }
        nextTurn(e.at, extra);
      }
    }
  }
  delete S._at;
  S.current = S.players.length && (S.phase === 'roll' || S.phase === 'move') ? cur() : null;
  return S;
}

/* ================= Snakes & Ladders rules ================= */
export const SNAKES = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
export const LADDERS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
const SNAKE_COLORS = ['#ff5c6c', '#3ab0ff', '#34d399', '#ffc83d', '#b69cff', '#ff8a5b'];
export function snakes(script, logIn, now) {
  const S = { game: 'snakes', points: {}, kicked: [], ready: {}, spect: {}, waiting: {}, vmuted: {}, gid: script.gid, room: script.room, players: [], phase: 'lobby', turn: 0, rolls: 0, pos: {}, events: [], winner: null, deadline: null, now, last: null, createdAt: script.createdAt };
  const log = sorted(logIn, script.gid);
  const say = (at, text, kind) => { S.events.unshift({ at, text, kind }); if (S.events.length > 10) S.events.pop(); };
  const cur = () => S.players[S.turn % S.players.length];
  for (const e of log) {
    if (e.at > now) break;
    if (moderate(S, e, {
      remove: (p, i) => { delete S.pos[p.pid]; afterTurnKick(S, i, e.at, () => {}); },
      admit: (pid, entry) => {
        if (S.players.length >= 6 || S.phase === 'over') return false;
        const used = new Set(S.players.map((p) => p.color));
        S.players.push({ pid, name: String(entry.name || 'Player').slice(0, 24), color: SNAKE_COLORS.find((c) => !used.has(c)), avatar: cleanAvatar(entry.avatar) }); S.points[pid] = S.points[pid] || 0;
        if (S.phase !== 'lobby') S.pos[pid] = 0; return true;
      },
    })) continue;
    if (e.t === 'join' && isBlocked(S, e)) continue;
    if (e.t === 'join' && S.phase === 'lobby' && !S.players.find((p) => p.pid === e.pid) && S.players.length < 6 && !(S.spect[e.pid] && S.spect[e.pid].byHost)) { delete S.spect[e.pid]; S.players.push({ pid: e.pid, name: String(e.name || 'Player').slice(0, 24), color: SNAKE_COLORS[S.players.length], avatar: cleanAvatar(e.avatar) }); S.points[e.pid] = 0; say(e.at, `${e.name} joined 👋`); continue; }
    if (e.t === 'join') { wantsIn(S, e); continue; }
    if (e.t === 'leave' && S.phase === 'lobby') { S.players = S.players.filter((p) => p.pid !== e.pid); S.players.forEach((p, k) => { p.color = SNAKE_COLORS[k]; }); continue; }
    if (e.t === 'ready' && S.phase === 'lobby') { if (S.players.find((p) => p.pid === e.pid)) (S.ready ||= {})[e.pid] = !!e.on; continue; }
    if (e.t === 'emote') { const p = S.players.find((x) => x.pid === e.pid); if (p) say(e.at, `${first(p.name)}: ${String(e.emoji).slice(0, 4)}`, 'emote'); continue; }
    if (e.t === 'start' && S.phase === 'lobby' && S.players.length >= 2 && e.byHost) { S.players.forEach((p) => { S.pos[p.pid] = 0; }); S.phase = 'roll'; S.deadline = e.at + TURN_MS; say(e.at, 'Game on! First to 100 wins 🏁'); continue; }
    if (S.phase !== 'roll') continue;
    const p = cur();
    if (e.t === 'skip' && e.turnNo === S.rolls + ':' + S.turn && e.at >= S.deadline) { say(e.at, `${first(p.name)}: ${pickOne(LINES.skip, e.id)}`, 'skip'); S.turn = (S.turn + 1) % S.players.length; S.rolls++; S.deadline = e.at + TURN_MS; continue; }
    if (e.t !== 'roll' || e.pid !== p.pid) continue;
    const r = rollOf(e, script, S.rolls++); const from = S.pos[p.pid]; let to = from + r; let via = null;
    if (to > 100) { to = from; say(e.at, `${first(p.name)} rolled ${r}. ${pickOne(LINES.overshoot, e.id)}`, 'over'); }
    else if (SNAKES[to]) { via = { kind: 'snake', at: to }; say(e.at, `${first(p.name)} hit a snake at ${to}! ${pickOne(LINES.snake, e.id)}`, 'snake'); to = SNAKES[to]; }
    else if (LADDERS[to]) { via = { kind: 'ladder', at: to }; say(e.at, `${first(p.name)} found a ladder at ${to}! ${pickOne(LINES.ladder, e.id)}`, 'ladder'); to = LADDERS[to]; }
    S.pos[p.pid] = to; S.last = { pid: p.pid, roll: r, from, to, via, at: e.at, n: S.rolls };
    // points: 1 per square moved, ladders pay their climb, snakes cost half their drop (never below 0)
    S.points[p.pid] = Math.max(0, S.points[p.pid] + (to > from ? to - from : -Math.ceil((from - to) / 2)));
    if (to === 100) { S.points[p.pid] += 250; S.phase = 'over'; S.winner = p.pid; S.deadline = null; say(e.at, `${p.name} reached 100! ${pickOne(LINES.win, e.id)}`, 'win'); continue; }
    if (r !== 6) S.turn = (S.turn + 1) % S.players.length; else say(e.at, `${first(p.name)}: ${pickOne(LINES.six, e.id)}`, 'six');
    S.deadline = e.at + TURN_MS;
  }
  S.current = S.players.length && S.phase === 'roll' ? cur() : null;
  return S;
}

// the referee skips a turn once its deadline has passed
export const autoSkip = (S, room) => (S.deadline && (S.phase === 'roll' || S.phase === 'move') && room.now() > S.deadline + 400
  ? { id: 'skip-' + S.gid + '-' + S.rolls + '-' + S.turn, t: 'skip', pid: room.pid, turnNo: S.rolls + ':' + S.turn, at: room.now(), gid: S.gid } : null);


/* ================= Office Dash: live platformer race ================= */
// Each player runs the levels on their own device; this only keeps the race: who joined, when it started,
// who finished which level in what time. Ranking: most levels finished, then lowest total time.
export const DASH_TYPES = ['join', 'leave', 'fin', 'emote', 'ready', 'spec', 'crowd'];
export const DASH_LEVELS = [
  { id: 0, name: 'Monday Morning', icon: '☕' },
  { id: 1, name: 'Deadline Rush', icon: '⏰' },
  { id: 2, name: 'Rooftop Chai Break', icon: '🏙️' },
];
const DASH_COLORS = ['#ffb020', '#22c3e6', '#ff6fa8', '#8ee05a', '#b69cff', '#ff8a5b', '#3ad1ff', '#ffd766', '#f472b6', '#34d399', '#a78bfa', '#fb7185', '#facc15', '#60a5fa', '#4ade80', '#f97316'];
export const DASH_COUNTDOWN = 3500;
const DASH_LINES = {
  level: ['cleared', 'smashed', 'sprinted through', 'nailed'],
  done: ['crossed the WEEKEND flag! 🏁', 'is off for the weekend! 🎉', 'clocked out like a legend 😎'],
};
// Office Dash points per level: 500 for finishing + speed bonus (up to 1000) + 10 per chai + 25 per bug fixed
export const dashPoints = (ms, coins, stomps) => 500 + Math.max(0, Math.round(1000 - ms / 100)) + coins * 10 + stomps * 25;
// A live race over levels, shared by Office Dash and Devil's Door: each player runs the levels on their own device;
// this keeps who joined, when it started, and who finished which level, how fast and with how many deaths.
function makeRace({ game, defs, defaultLevels, points, lines, startLine, rank }) {
  return function race(script, logIn, now) {
    const S = { game, gid: script.gid, room: script.room, players: [], phase: 'lobby', levels: script.levels || defaultLevels, limitMs: (script.limitMin || 6) * 60000,
      startAt: null, endAt: null, results: {}, events: [], rank: [], now, createdAt: script.createdAt, deadline: null, kicked: [], ready: {}, spect: {}, waiting: {}, vmuted: {}, late: {} };
    const log = sorted(logIn, script.gid);
    const say = (at, text, kind) => { S.events.unshift({ at, text, kind }); if (S.events.length > 12) S.events.pop(); };
    for (const e of log) {
      if (e.at > now) break;
      if (moderate(S, e, {
        remove: (p, i, why) => { if (why === 'kick') delete S.results[p.pid]; delete S.ready[p.pid]; },
        admit: (pid, entry, at) => {
          if (S.players.length >= 16 || (S.endAt && at >= S.endAt)) return false;
          const used = new Set(S.players.map((p) => p.color));
          S.players.push({ pid, name: String(entry.name || 'Player').slice(0, 24), color: DASH_COLORS.find((c) => !used.has(c)) || DASH_COLORS[0], avatar: cleanAvatar(entry.avatar) });
          S.results[pid] ||= { done: [], total: 0, coins: 0, points: 0, deaths: 0, finishedAt: null };
          if (S.startAt && at > S.startAt) S.late[pid] = at;    // joined a running race: their clock starts now
          return true;
        },
      })) continue;
      if (e.t === 'join' && isBlocked(S, e)) continue;
      if (e.t === 'join' && !S.startAt && !S.players.find((p) => p.pid === e.pid) && S.players.length < 16 && !(S.spect[e.pid] && S.spect[e.pid].byHost)) { delete S.spect[e.pid]; S.players.push({ pid: e.pid, name: String(e.name || 'Player').slice(0, 24), color: DASH_COLORS[S.players.length], avatar: cleanAvatar(e.avatar) }); S.results[e.pid] = { done: [], total: 0, coins: 0, points: 0, deaths: 0, finishedAt: null }; say(e.at, `${e.name} joined 👋`); continue; }
      if (e.t === 'join') { if (!S.players.find((p) => p.pid === e.pid)) wantsIn(S, e); continue; }
      if (e.t === 'leave' && !S.startAt) { S.players = S.players.filter((p) => p.pid !== e.pid); S.players.forEach((p, k) => { p.color = DASH_COLORS[k]; }); continue; }
      if (e.t === 'ready' && !S.startAt) { if (S.players.find((p) => p.pid === e.pid)) S.ready[e.pid] = !!e.on; continue; }
      if (e.t === 'emote') { const p = S.players.find((x) => x.pid === e.pid); if (p) say(e.at, `${first(p.name)}: ${String(e.emoji).slice(0, 4)}`, 'emote'); continue; }
      if (e.t === 'start' && e.byHost && !S.startAt && S.players.length >= 1) { S.startAt = e.at + DASH_COUNTDOWN; S.endAt = S.startAt + S.limitMs; say(e.at, startLine); continue; }
      if (e.t === 'end' && e.byHost && S.startAt && (!S.endAt || e.at < S.endAt)) { S.endAt = e.at; say(e.at, 'The organiser ended the race 🏁'); continue; }
      if (e.t === 'fin' && S.startAt && e.at >= S.startAt && e.at <= S.endAt + 2000) {
        const r = S.results[e.pid], p = S.players.find((x) => x.pid === e.pid); if (!r || !p) continue;
        if (Number(e.level) !== r.done.length || r.done.length >= S.levels.length) continue;
        const ms = Math.max(2000, Math.min(S.limitMs, Math.round(Number(e.ms) || 0)));
        const coins = Math.max(0, Math.min(999, Number(e.coins) || 0)), stomps = Math.max(0, Math.min(99, Number(e.stomps) || 0)), deaths = Math.max(0, Math.min(999, Number(e.deaths) || 0));
        const pts = points(ms, coins, stomps, deaths);
        r.done.push({ level: S.levels[r.done.length], ms, coins, stomps, deaths, pts }); r.total += ms; r.coins += coins; r.points += pts; r.deaths += deaths;
        const lv = defs[S.levels[r.done.length - 1]] || defs[0];
        if (r.done.length === S.levels.length) { r.finishedAt = e.at; say(e.at, `${first(p.name)} ${pickOne(lines.done, e.id)}`, 'win'); }
        else say(e.at, `${first(p.name)} ${pickOne(lines.level, e.id)} ${lv.name} in ${(ms / 1000).toFixed(1)}s${deaths ? ` (${deaths} 💀)` : ''} ${lv.icon}`, 'level');
      }
    }
    const allDone = S.players.length > 0 && S.players.every((p) => S.results[p.pid].done.length === S.levels.length);
    if (!S.startAt) S.phase = 'lobby';
    else if (now < S.startAt) S.phase = 'countdown';
    else if (now >= S.endAt || allDone || !S.players.length) S.phase = 'over';
    else S.phase = 'racing';
    S.deadline = S.phase === 'racing' ? S.endAt : null;
    S.rank = S.players.slice().sort((a, b) => rank(S.results[a.pid], S.results[b.pid]));
    S.winner = S.phase === 'over' && S.rank.length && S.results[S.rank[0].pid].done.length ? S.rank[0].pid : null;
    return S;
  };
}
export const dash = makeRace({ game: 'dash', defs: DASH_LEVELS, defaultLevels: [0, 1, 2], points: (ms, coins, stomps) => dashPoints(ms, coins, stomps), lines: DASH_LINES, startLine: 'Ready… set… DASH! 🏃💨',
  rank: (ra, rb) => rb.done.length - ra.done.length || rb.points - ra.points || ra.total - rb.total });

/* ================= Devil's Door: troll platformer race (15 levels) ================= */
export const DEVIL_TYPES = ['join', 'leave', 'fin', 'emote', 'ready', 'spec', 'crowd'];
export const DEVIL_LEVELS = [
  { id: 0, name: 'Floor Is Lying', icon: '🕳️' }, { id: 1, name: 'Surprise Spikes', icon: '📌' }, { id: 2, name: 'Wall Ambush', icon: '🧱' },
  { id: 3, name: 'Greedy Coin', icon: '🪙' }, { id: 4, name: 'Backwards Day', icon: '🔄' }, { id: 5, name: 'Trust Issues', icon: '👻' },
  { id: 6, name: 'Shy Door', icon: '🚪' }, { id: 7, name: 'Boing Boing Ouch', icon: '🦘' }, { id: 8, name: 'Upside Down', icon: '🙃' },
  { id: 9, name: 'Vanishing Act', icon: '🫥' }, { id: 10, name: 'Saw You Coming', icon: '🪚' }, { id: 11, name: 'Slippery Slope', icon: '🧊' },
  { id: 12, name: 'Rule Change', icon: '📜' }, { id: 13, name: 'Portal Panic', icon: '🌀' }, { id: 14, name: 'The Real Door', icon: '😈' },
  { id: 15, name: 'Magnet Ceiling', icon: '🧲' }, { id: 16, name: 'Laser Rhythm', icon: '🔦' }, { id: 17, name: 'Gravity Switch', icon: '🔃' },
  { id: 18, name: 'Fake Checkpoint', icon: '🚩' }, { id: 19, name: 'Bridge Collapse', icon: '🌉' }, { id: 20, name: 'Shadow Chaser', icon: '👤' },
];
// points per level: 300 for clearing + speed bonus (up to 300) - 15 per death, never below 100
export const devilPoints = (ms, deaths) => Math.max(100, 300 + Math.max(0, Math.round(300 - ms / 100)) - deaths * 15);
const DEVIL_LINES = { level: ['escaped', 'outsmarted', 'survived', 'trolled back'], done: ['found the REAL door! 😈🚪', 'beat every trap! 🏆', 'out-deviled the devil! 🔥'] };
export const devil = makeRace({ game: 'devil', defs: DEVIL_LEVELS, defaultLevels: DEVIL_LEVELS.map((l) => l.id), points: (ms, c, s, deaths) => devilPoints(ms, deaths), lines: DEVIL_LINES, startLine: 'The doors are open… good luck 😈',
  rank: (ra, rb) => rb.done.length - ra.done.length || rb.points - ra.points || ra.deaths - rb.deaths || ra.total - rb.total });

/* ================= Tank Fire: team arena (up to 4 teams × 2) ================= */
// Each player drives their own tank on their device and shares its position several times a second (not logged).
// The log keeps what decides the match: who joined which team, kills (reported by the tank that was destroyed),
// broken crates, exploded barrels and claimed power-ups. Most kills wins; ties go to fewer deaths.
export const TANK_TYPES = ['join', 'leave', 'team', 'pair', 'pairOk', 'pairNo', 'ready', 'spec', 'emote', 'kill', 'crate', 'boom', 'pick', 'crowd'];
export const TANK_TEAMS = [
  { id: 'A', name: 'Red Rhinos', color: '#ff5c6c' }, { id: 'B', name: 'Blue Bolts', color: '#3ab0ff' },
  { id: 'C', name: 'Green Geckos', color: '#34d399' }, { id: 'D', name: 'Gold Griffins', color: '#ffc83d' },
];
export const TANK_PER_TEAM = 2, TANK_COUNTDOWN = 3500, PICK_FIRST = 6000, PICK_EVERY = 18000;
export const TANK_ITEMS = ['missile', 'triple', 'shield', 'speed', 'repair'];
export const tankItem = (seed, k, n) => TANK_ITEMS[hash(`${seed}:${k}:${n}`) % TANK_ITEMS.length];
const KILL_LINES = { 2: 'double kill! 💥💥', 3: 'is on a rampage! 🔥', 5: 'is UNSTOPPABLE! 👑' };
export function tank(script, logIn, now) {
  const teamCount = Math.max(2, Math.min(4, Number(script.teams) || 2));
  const teams = TANK_TEAMS.slice(0, teamCount);
  const S = { game: 'tank', gid: script.gid, room: script.room, seed: script.seed, arena: Number(script.arena) || 0, limitMs: Math.max(5, Math.min(10, Number(script.limitMin) || 6)) * 60000,
    ff: !!script.ff, storm: script.storm !== false, teams, max: teamCount * TANK_PER_TEAM, players: [], phase: 'lobby', startAt: null, endAt: null, deadline: null, now, createdAt: script.createdAt,
    kills: {}, deaths: {}, points: {}, streak: {}, teamKills: Object.fromEntries(teams.map((t) => [t.id, 0])), broken: {}, booms: {}, pickN: {}, pickAt: {}, got: {}, lastKill: {},
    events: [], ready: {}, kicked: [], spect: {}, waiting: {}, vmuted: {}, pairs: {}, winner: null, rank: [] };
  const log = sorted(logIn, script.gid);
  const say = (at, text, kind) => { S.events.unshift({ at, text, kind }); if (S.events.length > 14) S.events.pop(); };
  const members = (t) => S.players.filter((p) => p.team === t);
  const smallest = () => teams.map((t) => t.id).filter((t) => members(t).length < TANK_PER_TEAM).sort((a, b) => members(a).length - members(b).length || (a < b ? -1 : 1))[0] || null;
  const P = (pid) => S.players.find((p) => p.pid === pid);
  const tName = (id) => (teams.find((t) => t.id === id) || { name: id }).name;
  const live = () => S.startAt && S.phase !== 'over';
  const add = (pid, name, avatar, want) => {
    const team = teams.some((t) => t.id === want) && members(want).length < TANK_PER_TEAM ? want : smallest(); if (!team) return false;
    S.players.push({ pid, name: String(name || 'Player').slice(0, 24), avatar: cleanAvatar(avatar), team });
    S.kills[pid] ||= 0; S.deaths[pid] ||= 0; S.points[pid] ||= 0; return true;
  };
  for (const e of log) {
    if (e.at > now) break;
    if (S.startAt && e.at >= S.startAt && S.phase === 'countdown') S.phase = 'battle';
    if (S.endAt && e.at >= S.endAt) S.phase = 'over';
    if (moderate(S, e, { remove: () => {}, admit: (pid, entry) => S.phase !== 'over' && S.players.length < S.max && add(pid, entry.name, entry.avatar) })) continue;
    if (e.t === 'join') {
      if (isBlocked(S, e) || P(e.pid)) continue;
      if (S.phase === 'lobby' && S.players.length < S.max && !(S.spect[e.pid] && S.spect[e.pid].byHost)) { delete S.spect[e.pid]; if (add(e.pid, e.name, e.avatar, e.team)) say(e.at, `${String(e.name).slice(0, 24)} joined ${tName(P(e.pid).team)} 👋`); continue; }
      wantsIn(S, e); continue;
    }
    if (S.phase === 'lobby') {
      const p = P(e.pid);
      if (e.t === 'leave') { S.players = S.players.filter((x) => x.pid !== e.pid); continue; }
      if (e.t === 'ready') { if (p) S.ready[e.pid] = !!e.on; continue; }
      if (e.t === 'team') { if (p && teams.some((t) => t.id === e.team) && members(e.team).length < TANK_PER_TEAM) p.team = e.team; continue; }
      if (e.t === 'pair') { if (p && P(e.to) && e.to !== e.pid && P(e.to).team !== p.team) S.pairs[e.pid] = e.to; continue; }
      if (e.t === 'pairNo') { if (S.pairs[e.from] === e.pid) delete S.pairs[e.from]; continue; }
      if (e.t === 'pairOk') {
        const from = P(e.from); if (!p || !from || S.pairs[e.from] !== e.pid) continue; delete S.pairs[e.from];
        if (members(from.team).length < TANK_PER_TEAM) p.team = from.team;
        else if (members(p.team).length < TANK_PER_TEAM) from.team = p.team;
        else { const t = teams.map((x) => x.id).find((id) => members(id).filter((m) => m.pid !== p.pid && m.pid !== from.pid).length === 0); if (t) { p.team = t; from.team = t; } }
        say(e.at, from.team === p.team ? `${first(from.name)} and ${first(p.name)} teamed up in ${tName(p.team)} 🤝` : `No team has room for ${first(from.name)} and ${first(p.name)}`, 'pair');
        continue;
      }
      if (e.t === 'start' && e.byHost && S.players.length >= 2) {
        S.startAt = e.at + TANK_COUNTDOWN; S.endAt = S.startAt + S.limitMs; S.phase = 'countdown';
        for (let k = 0; k < 4; k++) { S.pickN[k] = 0; S.pickAt[k] = S.startAt + PICK_FIRST; }
        say(e.at, 'Tanks rolling out! 💥', 'start'); continue;
      }
    }
    if (e.t === 'emote') { const p = P(e.pid); if (p) say(e.at, `${first(p.name)}: ${String(e.emoji).slice(0, 4)}`, 'emote'); continue; }
    if (e.t === 'end' && e.byHost && live()) { S.endAt = Math.max(S.startAt, e.at); S.phase = 'over'; say(e.at, 'The organiser ended the match 🏁'); continue; }
    if (S.phase !== 'battle') continue;
    const p = P(e.pid); if (!p) continue;
    if (e.t === 'kill') {   // reported by the tank that was destroyed
      if (S.lastKill[e.pid] && e.at - S.lastKill[e.pid] < 2500) continue; S.lastKill[e.pid] = e.at;
      S.deaths[e.pid]++; S.streak[e.pid] = 0;
      const k = typeof e.by === 'string' && e.by !== e.pid ? P(e.by) : null;
      const how = { missile: '🚀', boom: '🛢️', storm: '🌀' }[e.w] || '💥';
      if (!k) { say(e.at, e.w === 'storm' ? `${first(p.name)} was caught by the storm 🌀` : `${first(p.name)} blew themselves up 🤦`, 'kill'); continue; }
      if (k.team === p.team) { S.points[k.pid] -= 50; say(e.at, `${first(k.name)} ${how} ${first(p.name)} (friendly fire! −50)`, 'kill'); continue; }
      S.kills[k.pid]++; S.points[k.pid] += 100; S.teamKills[k.team]++; S.streak[k.pid] = (S.streak[k.pid] || 0) + 1;
      say(e.at, `${first(k.name)} ${how} ${first(p.name)}`, 'kill');
      if (KILL_LINES[S.streak[k.pid]]) say(e.at, `${first(k.name)} ${KILL_LINES[S.streak[k.pid]]}`, 'streak');
      continue;
    }
    if (e.t === 'crate') { const id = Number(e.id); if (Number.isInteger(id) && !S.broken[id]) { S.broken[id] = e.at; S.points[p.pid] += 10; } continue; }
    if (e.t === 'boom') { const id = Number(e.id); if (Number.isInteger(id) && !S.booms[id]) { const by = typeof e.by === 'string' && P(e.by) ? e.by : p.pid; S.booms[id] = { at: e.at, by }; S.points[by] += 25; } continue; }
    if (e.t === 'pick') {
      const k = Number(e.k), n = Number(e.n); if (!(k >= 0 && k < 4) || n !== S.pickN[k] || e.at < S.pickAt[k]) continue;
      const kind = tankItem(script.seed, k, n); S.pickN[k] = n + 1; S.pickAt[k] = e.at + PICK_EVERY;
      (S.got[p.pid] ||= []).push({ kind, at: e.at, id: `${k}:${n}` }); continue;
    }
  }
  if (!S.startAt) S.phase = 'lobby'; else if (now < S.startAt) S.phase = 'countdown'; else if (now >= S.endAt) S.phase = 'over'; else S.phase = 'battle';
  S.deadline = S.phase === 'battle' ? S.endAt : null;
  const tdeaths = (t) => members(t).reduce((a, m) => a + (S.deaths[m.pid] || 0), 0);
  S.rank = teams.filter((t) => members(t.id).length).map((t) => ({ ...t, kills: S.teamKills[t.id], deaths: tdeaths(t.id), points: members(t.id).reduce((a, m) => a + (S.points[m.pid] || 0), 0) }))
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.points - a.points);
  const top = S.rank[0], next = S.rank[1];
  S.winner = S.phase === 'over' && top && (!next || top.kills !== next.kills || top.deaths !== next.deaths) ? top.id : null;
  S.mvp = S.players.slice().sort((a, b) => (S.points[b.pid] || 0) - (S.points[a.pid] || 0))[0] || null;
  return S;
}
// the safe zone: shrinks from 40% of the match to its last 20 seconds (only when the storm is on)
export function tankStorm(S, now, w, h) {
  if (!S.storm || !S.startAt) return null;
  const t0 = S.startAt + S.limitMs * 0.4, t1 = Math.max(t0 + 1, S.endAt - 20000), R0 = Math.hypot(w, h) / 2 + 20, R1 = 150;
  const k = Math.max(0, Math.min(1, (now - t0) / (t1 - t0)));
  return { x: w / 2, y: h / 2, r: R0 + (R1 - R0) * k, on: now > t0 };
}

/* ================= Turbo Drift Arena: team racing + combat (up to 4 teams × 2) ================= */
// Each player drives their own car and shares its position several times a second (not logged). The log keeps the
// race: teams and car classes, every finished lap (with its three sector times), weapon boxes taken, and hits taken
// (reported by the car that was hit). Finishing places score for the team: 10, 8, 6, 5, 4, 3, 2, 1.
export const TURBO_TYPES = ['join', 'leave', 'team', 'pair', 'pairOk', 'pairNo', 'ready', 'spec', 'emote', 'car', 'lap', 'pick', 'hit', 'crowd'];
export const TURBO_CLASSES = ['speed', 'drift', 'ram'];
export const TURBO_ITEMS = ['missile', 'trap', 'shield', 'nitro'];
export const TURBO_PLACE_PTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const TURBO_COUNTDOWN = 3500, BOX_EVERY = 6000, MIN_LAP_MS = 9000;
export const turboItem = (seed, k, n) => TURBO_ITEMS[hash(`${seed}:box:${k}:${n}`) % TURBO_ITEMS.length];
export function turbo(script, logIn, now) {
  const teamCount = Math.max(2, Math.min(4, Number(script.teams) || 2)), teams = TANK_TEAMS.slice(0, teamCount);
  const S = { game: 'turbo', gid: script.gid, room: script.room, seed: script.seed, track: Number(script.track) || 0, laps: Math.max(1, Math.min(12, Number(script.laps) || 5)),
    limitMs: Math.max(5, Math.min(10, Number(script.limitMin) || 6)) * 60000, weapons: script.weapons !== false, teams, max: teamCount * TANK_PER_TEAM,
    players: [], phase: 'lobby', startAt: null, endAt: null, deadline: null, now, createdAt: script.createdAt, res: {}, order: [], pickN: {}, pickAt: {}, got: {}, lastHit: {},
    events: [], ready: {}, kicked: [], spect: {}, waiting: {}, vmuted: {}, pairs: {}, rank: [], teamRank: [], winner: null };
  const log = sorted(logIn, script.gid);
  const say = (at, text, kind) => { S.events.unshift({ at, text, kind }); if (S.events.length > 14) S.events.pop(); };
  const members = (t) => S.players.filter((p) => p.team === t);
  const smallest = () => teams.map((t) => t.id).filter((t) => members(t).length < TANK_PER_TEAM).sort((a, b) => members(a).length - members(b).length || (a < b ? -1 : 1))[0] || null;
  const P = (pid) => S.players.find((p) => p.pid === pid);
  const tName = (id) => (teams.find((t) => t.id === id) || { name: id }).name;
  const add = (pid, name, avatar, want, cls) => {
    const team = teams.some((t) => t.id === want) && members(want).length < TANK_PER_TEAM ? want : smallest(); if (!team) return false;
    S.players.push({ pid, name: String(name || 'Player').slice(0, 24), avatar: cleanAvatar(avatar), team, cls: TURBO_CLASSES.includes(cls) ? cls : 'speed' });
    S.res[pid] ||= { laps: [], sectors: [], total: 0, best: null, finishedAt: null, hits: 0, hitBy: 0 }; return true;
  };
  const allDone = () => S.players.length > 0 && S.players.every((p) => S.res[p.pid].finishedAt);
  for (const e of log) {
    if (e.at > now) break;
    if (S.phase === 'countdown' && e.at >= S.startAt) S.phase = 'racing';
    if (S.endAt && e.at >= S.endAt) S.phase = 'over';
    if (moderate(S, e, { remove: () => {}, admit: (pid, entry) => S.phase !== 'over' && S.players.length < S.max && add(pid, entry.name, entry.avatar) })) continue;
    if (e.t === 'join') {
      if (isBlocked(S, e) || P(e.pid)) continue;
      if (S.phase === 'lobby' && S.players.length < S.max && !(S.spect[e.pid] && S.spect[e.pid].byHost)) { delete S.spect[e.pid]; if (add(e.pid, e.name, e.avatar, e.team, e.cls)) say(e.at, `${String(e.name).slice(0, 24)} joined ${tName(P(e.pid).team)} 👋`); continue; }
      wantsIn(S, e); continue;
    }
    if (S.phase === 'lobby') {
      const p = P(e.pid);
      if (e.t === 'leave') { S.players = S.players.filter((x) => x.pid !== e.pid); continue; }
      if (e.t === 'ready') { if (p) S.ready[e.pid] = !!e.on; continue; }
      if (e.t === 'car') { if (p && TURBO_CLASSES.includes(e.cls)) p.cls = e.cls; continue; }
      if (e.t === 'team') { if (p && teams.some((t) => t.id === e.team) && members(e.team).length < TANK_PER_TEAM) p.team = e.team; continue; }
      if (e.t === 'pair') { if (p && P(e.to) && e.to !== e.pid && P(e.to).team !== p.team) S.pairs[e.pid] = e.to; continue; }
      if (e.t === 'pairNo') { if (S.pairs[e.from] === e.pid) delete S.pairs[e.from]; continue; }
      if (e.t === 'pairOk') {
        const from = P(e.from); if (!p || !from || S.pairs[e.from] !== e.pid) continue; delete S.pairs[e.from];
        if (members(from.team).length < TANK_PER_TEAM) p.team = from.team; else if (members(p.team).length < TANK_PER_TEAM) from.team = p.team;
        else { const t = teams.map((x) => x.id).find((id) => members(id).filter((m) => m.pid !== p.pid && m.pid !== from.pid).length === 0); if (t) { p.team = t; from.team = t; } }
        say(e.at, from.team === p.team ? `${first(from.name)} and ${first(p.name)} teamed up in ${tName(p.team)} 🤝` : `No team has room for ${first(from.name)} and ${first(p.name)}`, 'pair'); continue;
      }
      if (e.t === 'start' && e.byHost && S.players.length >= 1) { S.startAt = e.at + TURBO_COUNTDOWN; S.endAt = S.startAt + S.limitMs; S.phase = 'countdown'; say(e.at, 'Engines on… 🏎️💨', 'start'); continue; }
    }
    if (e.t === 'emote') { const p = P(e.pid); if (p) say(e.at, `${first(p.name)}: ${String(e.emoji).slice(0, 4)}`, 'emote'); continue; }
    if (e.t === 'end' && e.byHost && S.startAt && S.phase !== 'over') { S.endAt = Math.max(S.startAt, e.at); S.phase = 'over'; say(e.at, 'The organiser ended the race 🏁'); continue; }
    if (S.phase !== 'racing') continue;
    const p = P(e.pid); if (!p) continue; const r = S.res[e.pid];
    if (e.t === 'lap') {
      if (r.finishedAt || Number(e.lap) !== r.laps.length + 1) continue;
      const ms = Math.round(Number(e.ms) || 0); if (ms < MIN_LAP_MS || ms > S.limitMs) continue;
      const sec = Array.isArray(e.sec) ? e.sec.slice(0, 3).map((x) => Math.max(0, Math.round(Number(x) || 0))) : [];
      r.laps.push(ms); r.sectors.push(sec); r.total += ms; r.lastAt = e.at; const pb = r.best == null || ms < r.best; if (pb) r.best = ms;
      if (r.laps.length === S.laps) { r.finishedAt = e.at; S.order.push(p.pid); say(e.at, `🏁 ${first(p.name)} finishes ${['1st', '2nd', '3rd'][S.order.length - 1] || S.order.length + 'th'}! (${(r.total / 1000).toFixed(1)}s)`, 'finish'); }
      else say(e.at, `${first(p.name)} lap ${r.laps.length}: ${(ms / 1000).toFixed(2)}s${pb && r.laps.length > 1 ? ' ⚡ best' : ''}`, 'lap');
      if (allDone()) { S.endAt = e.at; S.phase = 'over'; }
      continue;
    }
    if (e.t === 'pick' && S.weapons) {
      const k = Number(e.k), n = Number(e.n); if (!(k >= 0 && k < 32)) continue;
      S.pickN[k] ??= 0; S.pickAt[k] ??= S.startAt; if (n !== S.pickN[k] || e.at < S.pickAt[k]) continue;
      const kind = turboItem(script.seed, k, n); S.pickN[k] = n + 1; S.pickAt[k] = e.at + BOX_EVERY; (S.got[p.pid] ||= []).push({ kind, at: e.at, id: `${k}:${n}` }); continue;
    }
    if (e.t === 'hit') {   // reported by the car that was hit
      const by = typeof e.by === 'string' && e.by !== e.pid ? P(e.by) : null; if (!by) continue;
      const key = e.pid + '<' + by.pid; if (S.lastHit[key] && e.at - S.lastHit[key] < 1500) continue; S.lastHit[key] = e.at;
      S.res[by.pid].hits++; r.hitBy++;
      say(e.at, `${first(by.name)} ${{ missile: '🚀', trap: '⚡', ram: '💥' }[e.w] || '💥'} ${first(p.name)}`, 'hit'); continue;
    }
  }
  if (!S.startAt) S.phase = 'lobby'; else if (now < S.startAt) S.phase = 'countdown'; else if (now >= S.endAt || allDone()) S.phase = 'over'; else S.phase = 'racing';
  S.deadline = S.phase === 'racing' ? S.endAt : null;
  // places: finishers by finishing time, then the rest by laps done, then who completed their last lap first
  S.rank = S.players.slice().sort((a, b) => {
    const ra = S.res[a.pid], rb = S.res[b.pid];
    if (ra.finishedAt && rb.finishedAt) return ra.finishedAt - rb.finishedAt;
    if (!!ra.finishedAt !== !!rb.finishedAt) return ra.finishedAt ? -1 : 1;
    return rb.laps.length - ra.laps.length || (ra.lastAt || Infinity) - (rb.lastAt || Infinity) || rb.hits - ra.hits;
  });
  S.points = {}; S.rank.forEach((p, i) => { S.points[p.pid] = (S.res[p.pid].laps.length ? TURBO_PLACE_PTS[i] || 0 : 0) + S.res[p.pid].hits * 2; });
  S.teamRank = teams.filter((t) => members(t.id).length).map((t) => ({ ...t, points: members(t.id).reduce((a, m) => a + S.points[m.pid], 0), best: Math.min(...members(t.id).map((m) => S.rank.indexOf(m))) }))
    .sort((a, b) => b.points - a.points || a.best - b.best);
  S.winner = S.phase === 'over' && S.teamRank.length && S.rank.some((p) => S.res[p.pid].laps.length) ? S.teamRank[0].id : null;
  S.fastest = S.players.filter((p) => S.res[p.pid].best).sort((a, b) => S.res[a.pid].best - S.res[b.pid].best)[0] || null;
  return S;
}
