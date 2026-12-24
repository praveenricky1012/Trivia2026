// Tank Fire rules + shell physics
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /sfx\.js$/ }, () => ({ path: 'sfx', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const sfx=()=>{};export const startMusic=()=>{};export const stopMusic=()=>{};' })); } };
const load = async (f) => { const o = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub] }); return import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64')); };
const B = await load('src/boards.js'), T = await load('src/tank.js'), M = await load('src/tankmaps.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let n = 0; const ev = (t, at, x = {}) => ({ id: 'e' + (++n), t, at, gid: 'g', ...x }); const host = (t, at, x) => ({ ...ev(t, at, x), byHost: true });
const sc = { gid: 'g', room: 'R', seed: 'tk', createdAt: 0, type: 'tank', arena: 1, teams: 2, limitMin: 5, ff: false, storm: true };
const log = ['a', 'b', 'c', 'd'].map((p, i) => ev('join', i + 1, { pid: p, name: p.toUpperCase() }));
let S = B.tank(sc, log, 10);
ok(S.players.length === 4 && S.players.filter((p) => p.team === 'A').length === 2 && S.players.filter((p) => p.team === 'B').length === 2, '4 players fill 2 teams of 2');
log.push(ev('join', 11, { pid: 'e', name: 'E' })); S = B.tank(sc, log, 12); ok(S.waiting.e && S.players.length === 4, 'a 5th player waits: 2 teams × 2 is full');
log.push(ev('team', 13, { pid: 'a', team: 'B' })); S = B.tank(sc, log, 14); ok(S.players.find((p) => p.pid === 'a').team === 'A', 'cannot switch to a full team');
const t1 = (pid) => S.players.find((p) => p.pid === pid).team;
const aTeam = t1('a'), other = S.players.find((p) => p.team !== aTeam).pid;
log.push(ev('pair', 15, { pid: 'a', to: other }), ev('pairOk', 16, { pid: other, from: 'a' })); S = B.tank(sc, log, 17);
ok(S.events.some((e) => e.kind === 'pair'), 'team-up request answered (full teams: told there is no room)');
log.push(host('start', 100)); S = B.tank(sc, log, 200); ok(S.phase === 'countdown', 'start → countdown');
const t0 = 100 + B.TANK_COUNTDOWN; S = B.tank(sc, log, t0 + 10); ok(S.phase === 'battle' && S.endAt === t0 + 300000, 'battle for 5 minutes');
const A = S.players.filter((p) => p.team === 'A').map((p) => p.pid), Bt = S.players.filter((p) => p.team === 'B').map((p) => p.pid);
log.push(ev('kill', t0 + 1000, { pid: Bt[0], by: A[0], w: 'shell' })); S = B.tank(sc, log, t0 + 1100);
ok(S.kills[A[0]] === 1 && S.deaths[Bt[0]] === 1 && S.teamKills.A === 1 && S.points[A[0]] === 100, 'kill scores for the killer\u2019s team');
log.push(ev('kill', t0 + 1500, { pid: Bt[0], by: A[0] })); S = B.tank(sc, log, t0 + 1600); ok(S.kills[A[0]] === 1, 'duplicate kill reports within 2.5 s are ignored');
log.push(ev('kill', t0 + 5000, { pid: A[1], by: A[0] })); S = B.tank(sc, log, t0 + 5100); ok(S.kills[A[0]] === 1 && S.points[A[0]] === 50 && S.teamKills.A === 1, 'friendly fire costs 50 and scores nothing');
log.push(ev('kill', t0 + 9000, { pid: Bt[1], by: A[0] })); S = B.tank(sc, log, t0 + 9100); ok(S.events.some((e) => e.kind === 'streak'), 'two kills in a row: double kill!');
log.push(ev('kill', t0 + 12000, { pid: Bt[0], by: 'ghost' })); S = B.tank(sc, log, t0 + 12100); ok(S.deaths[Bt[0]] === 2 && S.teamKills.A === 2, 'unknown killer: counts as a death only');
log.push(ev('kill', 50, { pid: 'a', by: 'b' })); S = B.tank(sc, log, t0 + 12200); ok(S.teamKills.A === 2 && S.teamKills.B === 0, 'kills before the battle are ignored');
log.push(ev('crate', t0 + 13000, { pid: Bt[1], id: 99 }), ev('crate', t0 + 13001, { pid: A[0], id: 99 })); S = B.tank(sc, log, t0 + 13100); ok(S.broken[99] && S.points[Bt[1]] === 10, 'crate broken once, first player scores');
log.push(ev('boom', t0 + 14000, { pid: Bt[1], id: 77, by: Bt[1] }), ev('boom', t0 + 14100, { pid: A[1], id: 77, by: A[1] })); S = B.tank(sc, log, t0 + 14200); ok(S.booms[77].by === Bt[1], 'barrel explodes once, credited to who lit it');
// power-ups
log.push(ev('pick', t0 + 3000, { pid: A[0], k: 0, n: 0 })); S = B.tank(sc, log, t0 + 14300); ok(!S.got[A[0]], 'a power-up before it appears cannot be taken');
log.push(ev('pick', t0 + 7000, { pid: A[0], k: 0, n: 0 }), ev('pick', t0 + 7001, { pid: Bt[0], k: 0, n: 0 })); S = B.tank(sc, log, t0 + 14400);
ok(S.got[A[0]] && S.got[A[0]].length === 1 && !S.got[Bt[0]] && S.pickN[0] === 1 && S.pickAt[0] === t0 + 7000 + B.PICK_EVERY, 'first to reach the power-up gets it; next one in 18 s');
ok(B.TANK_ITEMS.includes(S.got[A[0]][0].kind), 'power-up kind is one of missile/triple/shield/speed/repair');
// winner
S = B.tank(sc, log, t0 + 300001); ok(S.phase === 'over' && S.winner === 'A' && S.rank[0].id === 'A' && S.mvp.pid === A[0], 'clock runs out: most kills wins, MVP named');
const st = B.tankStorm(S, t0 + 299000, 960, 576), st0 = B.tankStorm(S, t0 + 1000, 960, 576);
ok(st0 && !st0.on && st.on && st.r < 200, 'storm starts at 40% and shrinks towards the centre');
// organiser admits a late player into a free seat mid-battle, kick recalculates
const log2 = [...log.filter((e) => e.at < t0 + 20000)]; log2.push(host('kick', t0 + 20000, { target: Bt[1] }), host('admit', t0 + 21000, { target: 'e' }));
S = B.tank(sc, log2, t0 + 22000); ok(S.players.some((p) => p.pid === 'e' && p.team === 'B') && !S.players.some((p) => p.pid === Bt[1]), 'kicked mid-battle; the waiting player takes the free seat');
// 4 teams
const sc4 = { ...sc, teams: 4 }; const l4 = Array.from({ length: 9 }, (_, i) => ev('join', i + 1, { pid: 'p' + i, name: 'P' + i })); const S4 = B.tank(sc4, l4, 20);
ok(S4.players.length === 8 && ['A', 'B', 'C', 'D'].every((t) => S4.players.filter((p) => p.team === t).length === 2) && S4.waiting.p8, '4 teams × 2 = 8 players, 9th waits');
// shells: steel ricochet, walls stop, crates and barrels report
const A1 = M.buildArena(1);
let sy = -1, sx = -1; for (let y = 0; y < 24 && sy < 0; y++) for (let x = 1; x < 39; x++) if (A1.grid[y][x] === 'S' && A1.grid[y][x - 1] === '.' && A1.grid[y][x - 2] === '.') { sy = y; sx = x; break; }
const b = { x: (sx - 2) * 24 + 12, y: sy * 24 + 12, vx: 6, vy: 0, bounces: 0, kind: 'shell' }; let r = null; for (let i = 0; i < 20 && !r; i++) r = T.stepShell(A1, {}, {}, b);
ok(r && r.bounce && b.vx < 0, 'shell ricochets off steel');
const bm = { x: (sx - 2) * 24 + 12, y: sy * 24 + 12, vx: 6, vy: 0, bounces: 0, kind: 'missile' }; r = null; for (let i = 0; i < 20 && !r; i++) r = T.stepShell(A1, {}, {}, bm);
ok(r && r.k === 'steel' && !r.bounce, 'missiles do not ricochet');
const A0 = M.buildArena(0), cid = A0.crates[0], cx = (cid % 40) * 24 + 12, cy = Math.floor(cid / 40) * 24 + 12;
const bc = { x: cx - 30, y: cy, vx: 6, vy: 0, bounces: 0 }; r = null; for (let i = 0; i < 20 && !r; i++) r = T.stepShell(A0, {}, {}, bc);
ok(r && (r.k === 'crate' || r.k === 'wall' || r.k === 'steel'), 'shell stops at the first solid tile (' + (r && r.k) + ')');
ok(T.tankHits(A0, {}, {}, 0, 0) && !T.tankHits(A0, {}, {}, A0.spawns.A[0].x, A0.spawns.A[0].y), 'tanks fit at their spawn, not inside walls');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
