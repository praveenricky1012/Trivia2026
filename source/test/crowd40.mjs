// Crowd Mode attack checks against the real Worker: only spectators may back a winner, only real options,
// only before the window closes; the server sets the sender and time.
import WebSocket from 'ws';
const B = process.env.BASE || 'http://localhost:8787', WSB = B.replace(/^http/, 'ws'), PW = process.env.PW || 'ci-only-test-password';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
async function login() { const r = await fetch(B + '/api/login', { method: 'POST', headers: { origin: B, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.210' }, body: JSON.stringify({ password: PW }) }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
function sock(code, { cookie, ip = '203.0.113.120' } = {}) {
  return new Promise((resolve) => {
    const got = [], ws = new WebSocket(`${WSB}/ws/room/${code}`, { headers: { origin: B, ...(cookie ? { cookie } : {}), 'cf-connecting-ip': ip } });
    const s = { ws, got, pub: (topic, msg) => ws.send(JSON.stringify({ op: 'pub', topic, msg })), send: (o) => ws.send(JSON.stringify(o)) };
    ws.on('message', (d) => { try { got.push(JSON.parse(String(d))); } catch { /* text */ } });
    ws.on('open', () => setTimeout(() => resolve(s), 150));
  });
}
const crowd = (s) => s.got.filter((m) => m.op === 'msg' && m.topic === 'a' && m.msg && m.msg.t === 'crowd').map((m) => m.msg);
const hello = async (s, pid) => { s.send({ op: 'hello', pid, pk: KEY() }); await sleep(200); };
const C = 'CRW' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
const host = await sock(C, { cookie: await login() });
host.pub('g', { id: 'g1', body: JSON.stringify({ room: C, gid: 'G1', type: 'ludo', v: 1, seed: 's', createdAt: Date.now() }) }); await sleep(300);
const p1 = await sock(C), p2 = await sock(C), fan = await sock(C, { ip: '203.0.113.121' }), fan2 = await sock(C, { ip: '203.0.113.122' });
await hello(p1, 'pAsha9'); await hello(p2, 'pRavi9'); await hello(fan, 'pFan01'); await hello(fan2, 'pFan02');
p1.pub('a', { id: 'j1', t: 'join', name: 'Asha', gid: 'G1' }); p2.pub('a', { id: 'j2', t: 'join', name: 'Ravi', gid: 'G1' }); await sleep(300);

fan.pub('a', { id: 'c1', t: 'crowd', pick: 'pAsha9', name: 'Fan One', gid: 'G1', at: 5, pid: 'pRavi9' }); await sleep(250);
const c1 = crowd(fan2).find((m) => m.id === 'c1');
ok(c1 && c1.pid === 'pFan01' && Math.abs(c1.at - Date.now()) < 5000, 'a spectator backs a player; the server sets the sender and the time');
p1.pub('a', { id: 'c2', t: 'crowd', pick: 'pAsha9', gid: 'G1' }); await sleep(250);
ok(!crowd(fan2).some((m) => m.id === 'c2'), 'a player cannot back anyone (no betting on yourself)');
host.pub('a', { id: 'c3', t: 'crowd', pick: 'pRavi9', pid: 'host1', gid: 'G1' }); await sleep(250);
ok(!crowd(fan2).some((m) => m.id === 'c3'), 'the organiser cannot back anyone');
fan2.pub('a', { id: 'c4', t: 'crowd', pick: 'pNobody', gid: 'G1' }); await sleep(250);
ok(!crowd(fan).some((m) => m.id === 'c4'), 'backing someone who is not in the game is refused');
fan2.pub('a', { id: 'c5', t: 'crowd', pick: '<script>', gid: 'G1' }); fan2.pub('a', { id: 'c6', t: 'crowd', gid: 'G1' }); fan2.pub('a', { id: 'c7', t: 'crowd', pick: { a: 1 }, gid: 'G1' }); await sleep(250);
ok(!crowd(fan).some((m) => ['c5', 'c6', 'c7'].includes(m.id)), 'malformed picks are refused');
fan2.pub('a', { id: 'c8', t: 'crowd', pick: 'pRavi9', name: 'x\u202Ey'.repeat(20), gid: 'G1' }); await sleep(250);
const c8 = crowd(fan).find((m) => m.id === 'c8'); ok(c8 && c8.name.length <= 24 && !c8.name.includes('\u202E'), 'names are trimmed and cleaned');
// start, then a pick inside the 90 s window is fine; the window is enforced with the server clock
host.pub('e', { id: 'start-crowd', t: 'ev', body: JSON.stringify({ t: 'start', gid: 'G1', at: Date.now() }) }); await sleep(300);
fan.pub('a', { id: 'c9', t: 'crowd', pick: 'pRavi9', gid: 'G1' });
for (let w = 0; w < 50 && !crowd(fan2).some((m) => m.id === 'c9'); w++) await sleep(100);   // up to 5 s on a slow machine (it arrives in well under a second)
ok(crowd(fan2).some((m) => m.id === 'c9'), 'changing a pick just after the start is allowed (90 s window)');
for (let k = 0; k < 12; k++) fan.pub('a', { id: 'cx' + k, t: 'crowd', pick: k % 2 ? 'pAsha9' : 'pRavi9', gid: 'G1' });
{ let last = -1; for (let w = 0; w < 25; w++) { await sleep(300); const n = crowd(fan2).filter((m) => m.pid === 'pFan01').length; if (n === last && n >= 10) break; last = n; } }   // slow machines need a moment
ok(crowd(fan2).filter((m) => m.pid === 'pFan01').length === 10, `a spectator can change their mind at most 10 times a game (${crowd(fan2).filter((m) => m.pid === 'pFan01').length} kept)`);
// a second room whose game started long ago (host-stamped start is replaced by the server clock, so test via logic)
const { crowdOpen } = await import('../src/crowd.js');
ok(!crowdOpen({ phase: 'roll', startedAt: Date.now() - 91000 }, Date.now()) && !crowdOpen({ phase: 'over' }, Date.now()), 'picks close 90 s after the start and at the end');
for (const s of [host, p1, p2, fan, fan2]) s.ws.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
