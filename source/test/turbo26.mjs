// Turbo Drift: race rules + car physics (an autopilot laps every track with each car class)
import { build } from 'esbuild';
const stub = { name: 'stub', setup(b) { b.onResolve({ filter: /sfx\.js$/ }, () => ({ path: 'sfx', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const sfx=()=>{};export const engineSound=()=>({set(){},stop(){}});export const startMusic=()=>{};export const stopMusic=()=>{};' })); } };
const load = async (f) => { const o = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stub] }); return import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64')); };
const B = await load('src/boards.js'), G = await load('src/turbo.js'), M = await load('src/turbomaps.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let n = 0; const ev = (t, at, x = {}) => ({ id: 'e' + (++n), t, at, gid: 'g', ...x }); const host = (t, at, x) => ({ ...ev(t, at, x), byHost: true });
const sc = { gid: 'g', room: 'R', seed: 'tb', createdAt: 0, type: 'turbo', track: 0, laps: 2, limitMin: 5, teams: 2, weapons: true };
const log = [ev('join', 1, { pid: 'a', name: 'A', cls: 'drift' }), ev('join', 2, { pid: 'b', name: 'B', cls: 'nope' }), ev('join', 3, { pid: 'c', name: 'C' }), ev('join', 4, { pid: 'd', name: 'D', cls: 'ram' })];
let S = B.turbo(sc, log, 10);
ok(S.players.length === 4 && S.players.find((p) => p.pid === 'a').cls === 'drift' && S.players.find((p) => p.pid === 'b').cls === 'speed', '4 drivers, car classes kept (unknown → Speed)');
log.push(ev('car', 11, { pid: 'b', cls: 'ram' })); S = B.turbo(sc, log, 12); ok(S.players.find((p) => p.pid === 'b').cls === 'ram', 'change car in the lobby');
log.push(host('start', 100)); const t0 = 100 + B.TURBO_COUNTDOWN; S = B.turbo(sc, log, t0 + 1); ok(S.phase === 'racing' && S.endAt === t0 + 300000, 'race on, 5 minute limit');
const tA = S.players.find((p) => p.pid === 'a').team, mate = S.players.find((p) => p.team === tA && p.pid !== 'a').pid, rivals = S.players.filter((p) => p.team !== tA).map((p) => p.pid);
log.push(ev('lap', t0 + 5000, { pid: 'a', lap: 1, ms: 5000 })); S = B.turbo(sc, log, t0 + 5001); ok(!S.res.a.laps.length, 'impossibly fast laps are refused');
log.push(ev('lap', t0 + 30000, { pid: 'a', lap: 2, ms: 30000 })); S = B.turbo(sc, log, t0 + 30001); ok(!S.res.a.laps.length, 'laps must come in order');
log.push(ev('lap', t0 + 30000, { pid: 'a', lap: 1, ms: 30000, sec: [9000, 10000, 11000] }), ev('lap', t0 + 31000, { pid: rivals[0], lap: 1, ms: 31000, sec: [9500, 10500, 11000] }));
log.push(ev('lap', t0 + 58000, { pid: 'a', lap: 2, ms: 28000, sec: [8000, 9000, 11000] })); S = B.turbo(sc, log, t0 + 58001);
ok(S.res.a.finishedAt && S.res.a.best === 28000 && S.order[0] === 'a' && S.res.a.sectors[1][0] === 8000, 'two laps: finished first, best lap and sector times kept');
log.push(ev('hit', t0 + 40000, { pid: rivals[0], by: mate, w: 'missile' }), ev('hit', t0 + 40500, { pid: rivals[0], by: mate, w: 'missile' })); S = B.turbo(sc, log, t0 + 58002);
ok(S.res[mate].hits === 1 && S.events.some((e) => e.kind === 'hit'), 'a hit counts once per 1.5 s and shows in the feed');
log.push(ev('pick', t0 + 1000, { pid: 'a', k: 0, n: 0 }), ev('pick', t0 + 1001, { pid: mate, k: 0, n: 0 }), ev('pick', t0 + 2000, { pid: mate, k: 0, n: 1 })); S = B.turbo(sc, log, t0 + 58003);
ok(S.got.a && S.got.a.length === 1 && !S.got[mate] && B.TURBO_ITEMS.includes(S.got.a[0].kind), 'weapon box: first car gets it, refills in 6 s');
for (const [i, p] of [mate, ...rivals].entries()) log.push(ev('lap', t0 + 70000 + i * 1000, { pid: p, lap: (S.res[p].laps.length) + 1, ms: 40000 + i }), ev('lap', t0 + 110000 + i * 1000, { pid: p, lap: S.res[p].laps.length + 2, ms: 40000 + i }));
S = B.turbo(sc, log, t0 + 200000);
ok(S.phase === 'over' && S.order.length === 4, 'everyone finished: race over early');
ok(S.points.a === 10 && S.winner === tA, `places score for the team (10/8/6/5): ${S.teamRank.map((t) => t.id + ' ' + t.points).join(', ')}`);
ok(S.fastest.pid === 'a', 'fastest lap award');
const S2 = B.turbo({ ...sc, teams: 4 }, Array.from({ length: 9 }, (_, i) => ev('join', i + 1, { pid: 'p' + i, name: 'P' + i })), 20);
ok(S2.players.length === 8 && S2.waiting.p8, '4 teams × 2 = 8 drivers; the 9th waits');
// physics: an autopilot steering at a point ahead on the centre line laps every track with each class
for (const tr of M.TRACKS) {
  const T = M.buildTrack(tr.id), res = [];
  for (const cls of ['speed', 'drift', 'ram']) {
    const car = { x: T.pts[0][0], y: T.pts[0][1], h: Math.atan2(T.ty[0], T.tx[0]), vx: 0, vy: 0, z: 0, vz: 0, spin: 0, drifting: false, charge: 0, nitro: 0, nitroOn: false, boostT: 0, dashT: 0, ni: 0 };
    let dist = 0, prev = 0, steps = 0, walls = 0, offs = 0, maxZ = 0;
    while (dist < T.L && steps < 60 * 90) {
      const look = (car.ni + 22) % T.N, [tx, ty] = T.pts[look], want = Math.atan2(ty - car.y, tx - car.x);
      let d = want - car.h; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      const sp = Math.hypot(car.vx, car.vy);
      const evs = G.carStep(T, car, { thr: sp < 6.2 || Math.abs(d) < 0.25, brk: Math.abs(d) > 0.5 && sp > 4, steer: Math.max(-1, Math.min(1, d * 3)), drift: false, nitro: false }, cls);
      if (evs.includes('wall')) walls++; if (car.off) offs++; maxZ = Math.max(maxZ, car.z);
      let ds = car.s - prev; if (ds < -T.L / 2) ds += T.L; if (ds > T.L / 2) ds -= T.L; dist += ds; prev = car.s; steps++;
    }
    res.push({ cls, secs: steps / 60, walls, offs, maxZ });
  }
  const good = res.every((r) => r.secs < 75);
  ok(good, `${tr.name}: autopilot laps in ${res.map((r) => `${r.cls} ${r.secs.toFixed(1)}s${r.maxZ > 0 ? ' (jumped)' : ''}`).join(' · ')}`);
}
// drifting charges a mini-turbo
const T = M.buildTrack(0); const car = { x: T.pts[0][0], y: T.pts[0][1], h: Math.atan2(T.ty[0], T.tx[0]), vx: Math.cos(Math.atan2(T.ty[0], T.tx[0])) * 6, vy: Math.sin(Math.atan2(T.ty[0], T.tx[0])) * 6, z: 0, vz: 0, spin: 0, drifting: false, charge: 0, nitro: 0, nitroOn: false, boostT: 0, dashT: 0, ni: 0 };
for (let i = 0; i < 18; i++) G.carStep(T, car, { thr: true, steer: 0.7, drift: true }, 'drift');
const building = car.drifting && car.charge > 0.08; car.charge = 0.6;
const e1 = G.carStep(T, car, { thr: true, steer: 0, drift: false }, 'drift');
ok(building && e1.includes('miniturbo') && car.boostT > 40 && car.nitro > 15, `a drift charges up (on the road), and letting go fires a mini-turbo (boost ${car.boostT}, nitro +${car.nitro.toFixed(0)})`);
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
