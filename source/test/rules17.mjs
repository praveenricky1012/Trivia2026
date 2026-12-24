// v3.1 rules: 6-player Ludo, spectators, letting people in mid-game, organiser voice mute, quiz team-up, room codes
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /^mqtt$/ }, () => ({ path: 'mqtt', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export default {}' })); } };
const load = async (f) => { const o = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'node', define: { __ORG_KEY__: 'null' }, plugins: [stub] }); return import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64')); };
const B = await load('src/boards.js'), C = await load('src/core.js'), K = await load('src/board.js'), V = await load('src/comms.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let n = 0; const ev = (t, at, x = {}) => ({ id: 'e' + (++n), t, at, gid: 'g', ...x });
const host = (t, at, x) => ({ ...ev(t, at, x), byHost: true });

/* ---- 6-player Ludo: play a whole game with random legal moves */
const sc = { gid: 'g', room: 'R', seed: 'six', createdAt: 0, type: 'ludo' };
let log = []; let t = 1000;
const P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
for (const p of P) log.push(ev('join', t++, { pid: p, name: p.toUpperCase() }));
log.push(host('start', t++));
let S = B.ludo(sc, log, t);
ok(S.arms === 6 && S.ring === 78 && S.finish === 82 && S.players.length === 6, '6 players start on the 6-arm board (78-square track)');
ok(new Set(S.players.map((p) => p.color)).size === 6, 'every player has their own colour');
let guard = 0, captures = 0;
while (S.phase !== 'over' && guard++ < 20000) {
  const cur = S.current;
  if (S.phase === 'roll') log.push(ev('roll', t += 10, { pid: cur.pid }));
  else { const mv = B.ludoMoves(S, cur.color, S.roll); log.push(ev('move', t += 10, { pid: cur.pid, token: mv[Math.floor(Math.random() * mv.length)] })); }
  const before = S.events.length && S.events[0].at;
  S = B.ludo(sc, log, t + 1);
  if (S.events[0] && S.events[0].kind === 'capture' && S.events[0].at !== before) captures++;
}
ok(S.phase === 'over' && S.winner && S.tokens[S.players.find((p) => p.pid === S.winner).color].every((q) => q === 82), `6-player game ends with a winner (${guard} actions, ${captures} captures)`);
// four players: still the classic board
let l4 = []; for (const p of P.slice(0, 4)) l4.push(ev('join', 10, { pid: p, name: p })); l4.push(host('start', 20));
const S4 = B.ludo(sc, l4, 30); ok(S4.arms === 4 && S4.finish === 56, '2 to 4 players keep the classic board');
// 7th player can't join the lobby; waits instead; kicked mid-game: turn moves on, tokens of others untouched
let l7 = []; for (const p of [...P, 'p7']) l7.push(ev('join', 10, { pid: p, name: p }));
let S7 = B.ludo(sc, l7, 20); ok(S7.players.length === 6 && S7.waiting.p7, 'a 7th Ludo player waits to be let in');
/* ---- mid-game kick, spectate and admit on a 5-player board (one free arm) */
let l5 = []; for (const p of P.slice(0, 5)) l5.push(ev('join', 10, { pid: p, name: p })); l5.push(host('start', 20));
let S5 = B.ludo(sc, l5, 30); ok(S5.arms === 6 && S5.armColors.filter((c) => !S5.seats[c]).length === 1, '5 players: 6-arm board with one free seat');
l5.push(ev('join', 40, { pid: 'late', name: 'Late Lata' }));
S5 = B.ludo(sc, l5, 50); ok(S5.waiting.late && S5.players.length === 5, 'a late arrival is listed as waiting');
l5.push(host('admit', 60, { target: 'late' }));
S5 = B.ludo(sc, l5, 70); const lateP = S5.players.find((p) => p.pid === 'late');
ok(lateP && lateP.color && S5.tokens[lateP.color].every((q) => q === -1) && !S5.waiting.late, 'organiser lets them in: they take the free colour, tokens at base');
const curPid = S5.current.pid; l5.push(host('spec', 80, { target: curPid }));
S5 = B.ludo(sc, l5, 90); ok(S5.spect[curPid] && !S5.players.some((p) => p.pid === curPid) && S5.current.pid !== curPid && S5.phase === 'roll', 'current player moved to spectators: turn passes on');
l5.push(ev('join', 100, { pid: curPid, name: curPid }));
S5 = B.ludo(sc, l5, 110); ok(!S5.players.some((p) => p.pid === curPid) && !S5.waiting[curPid], 'a spectator moved by the organiser cannot rejoin on their own');
l5.push(host('admit', 120, { target: curPid }));
S5 = B.ludo(sc, l5, 130); ok(S5.players.some((p) => p.pid === curPid), 'organiser lets the spectator play again (free seat)');
l5.push(host('kick', 140, { target: 'late' })); l5.push(ev('join', 150, { pid: 'late', name: 'Late Lata' }));
S5 = B.ludo(sc, l5, 160); ok(!S5.players.some((p) => p.pid === 'late') && !S5.waiting.late && S5.kicked.includes('late'), 'removed player is out and cannot ask again');
/* ---- voice mute events */
l5.push(host('vmute', 170, { target: 'p2', on: true })); S5 = B.ludo(sc, l5, 180); ok(S5.vmuted.p2 && !S5.muteAll, 'organiser mutes one player');
l5.push(host('vmuteAll', 190, { on: true })); S5 = B.ludo(sc, l5, 200); ok(S5.muteAll, 'organiser mutes everyone');
l5.push(host('vmuteAll', 210, { on: false })); S5 = B.ludo(sc, l5, 220); ok(!S5.muteAll && !Object.keys(S5.vmuted).length, 'unmute all clears every mute');
l5.push(ev('vmute', 230, { target: 'p3', on: true })); S5 = B.ludo(sc, l5, 240); ok(!S5.vmuted.p3, 'a player cannot mute others');
l5.push(ev('spec', 250, { target: 'p3' })); S5 = B.ludo(sc, l5, 260); ok(S5.players.some((p) => p.pid === 'p3'), 'a player cannot move someone else to the spectators');
/* ---- snakes + race spectate / admit */
const ss = { gid: 'g', room: 'R', seed: 's', createdAt: 0 };
let ls = [ev('join', 1, { pid: 'a', name: 'A' }), ev('join', 2, { pid: 'b', name: 'B' }), ev('join', 3, { pid: 'c', name: 'C' }), host('start', 4), ev('spec', 5, { pid: 'a' })];
let SS = B.snakes(ss, ls, 6); ok(SS.spect.a && SS.players.length === 2 && SS.current.pid === 'b', 'Snakes: the current player steps out to watch, next player rolls');
ls.push(ev('join', 7, { pid: 'a', name: 'A' })); SS = B.snakes(ss, ls, 8); ok(SS.waiting.a && !SS.spect.a, 'Snakes: a self-spectator can ask to join again');
ls.push(host('admit', 9, { target: 'a' })); SS = B.snakes(ss, ls, 10); ok(SS.players.some((p) => p.pid === 'a') && SS.pos.a === 0, 'Snakes: let back in at the start square');
const ds = { gid: 'g', room: 'R', createdAt: 0, levels: [0, 1], limitMin: 5 };
let ld = [ev('join', 1, { pid: 'a', name: 'A' }), host('start', 2), ev('join', 9000, { pid: 'z', name: 'Zed' })];
let D = B.devil(ds, ld, 9100); ok(D.waiting.z && D.players.length === 1, 'race: someone arriving mid-race waits');
ld.push(host('admit', 9200, { target: 'z' })); D = B.devil(ds, ld, 9300); ok(D.players.some((p) => p.pid === 'z') && D.late.z === 9200 && D.results.z, 'race: let in with their own start time');
ld.push(ev('fin', 9400, { pid: 'a', level: 0, ms: 5000, deaths: 2 }), ev('spec', 9500, { pid: 'a' })); D = B.devil(ds, ld, 9600);
ok(D.spect.a && D.results.a.done.length === 1 && D.phase === 'racing', 'race: a racer can switch to watching; their results are kept');
/* ---- quiz: spectators don't count, team-up */
const qs = { gid: 'g', room: 'R', title: 'Q', teams: [{ id: 'A', name: 'Alpha' }, { id: 'B', name: 'Beta' }], teamMode: 'choose', maxPlayers: 8, roster: [], qs: [{ id: 'q1', round: 'fun', secs: 10, mult: 1, pub: { prompt: 'x', options: ['a', 'b'] } }], key: { q1: { index: 0, show: 'a' } }, revealMs: 3000, createdAt: 0 };
let lq = [ev('join', 1, { pid: 'u', name: 'Uma', team: 'A' }), ev('join', 2, { pid: 'v', name: 'Vik', team: 'B' }), ev('join', 3, { pid: 'w', name: 'Wes', team: 'B' })];
lq.push(ev('pair', 4, { pid: 'u', to: 'v' })); let Q = C.compute(qs, lq, 5); ok(Q.pairs.u === 'v', 'quiz: Uma asks Vik to team up');
lq.push(ev('pairOk', 6, { pid: 'w', from: 'u' })); Q = C.compute(qs, lq, 7); ok(Q.players.w.team === 'B' && Q.pairs.u === 'v', 'quiz: only the person asked can accept');
lq.push(ev('pairOk', 8, { pid: 'v', from: 'u' })); Q = C.compute(qs, lq, 9); ok(Q.players.u.team === Q.players.v.team && !Q.pairs.u, 'quiz: accepted, both on the same team');
lq.push(host('spec', 10, { target: 'w' }), host('start', 20));
lq.push(ev('ans', 20 + 3800 + 500, { pid: 'w', qid: 'q1', a: 0 }), ev('ans', 20 + 3800 + 600, { pid: 'u', qid: 'q1', a: 0 }));
Q = C.compute(qs, lq, 20 + 3800 + 10000 + 100);
ok(Q.players.w.spect && !Q.reveal.correct.includes('w') && Q.reveal.correct.includes('u'), 'quiz: a spectator\u2019s answer does not count');
lq.push(host('admit', 20 + 3800 + 10500, { target: 'w' })); Q = C.compute(qs, lq, 20 + 3800 + 10600); ok(!Q.players.w.spect, 'quiz: organiser lets the spectator play again');
/* ---- room codes */
ok(K.validCode('FRIDAY-99') && K.validCode('TANKWAR') && K.validCode('Q7K2MA'), 'custom codes like FRIDAY-99 and TANKWAR are valid');
ok(!K.validCode('AB') && !K.validCode('-ABC') && !K.validCode('ABC-') && !K.validCode('MCT-BOARD') && !K.validCode('THIRTEENCHARS'), 'bad or reserved codes are refused');
ok(K.cleanCode('friday 99!') === 'FRIDAY99' && K.cleanCode('a--b') === 'A-B', 'codes are cleaned as you type');
ok(K.validCode(K.funCode()), 'suggested codes are valid');
ok(K.cleanPost({ text: 'x'.repeat(500), code: 'tankwar' }).code === 'TANKWAR' && K.cleanPost({ text: 'x'.repeat(500) }).text.length === 200 && K.cleanPost({ code: '<b>' }) === null && K.cleanPost({ code: '<script>' }).code === 'SCRIPT', 'board posts are trimmed and checked');
/* ---- voice: Opus HD settings */
const sdp = V.tuneOpus('v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n');
ok(/useinbandfec=1/.test(sdp) && /usedtx=1/.test(sdp) && /maxplaybackrate=48000/.test(sdp) && /a=ptime:20/.test(sdp), 'Opus: 48 kHz full band, FEC, DTX, 20 ms frames');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
