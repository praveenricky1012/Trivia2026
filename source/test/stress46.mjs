// Stress test against a running Worker (wrangler dev): several race rooms with every racer sending positions
// through the server at the real rate (the worst case, when phones can't link directly), a busy lobby chat,
// Daily Challenge traffic, and one flooding client. Reports delivery, latency and what the flooder achieved.
//   BASE=http://localhost:8787 PW=... ROOMS=4 PLAYERS=8 SECS=30 node test/stress46.mjs
import WebSocket from 'ws';

const B = process.env.BASE || 'http://localhost:8787', WSB = B.replace(/^http/, 'ws'), PW = process.env.PW || 'ci-only-test-password';
const ROOMS = +(process.env.ROOMS || 4), PLAYERS = +(process.env.PLAYERS || 8), SECS = +(process.env.SECS || 30), RATE = 4, CHATTERS = +(process.env.CHATTERS || 40);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
const rid = () => Math.random().toString(36).slice(2, 12);
let ipn = 0; const nextIp = () => `10.${(ipn >> 8) & 255}.${ipn++ & 255}.7`;
async function login() { const r = await fetch(B + '/api/login', { method: 'POST', headers: { origin: B, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.250' }, body: JSON.stringify({ password: PW }) }); return (r.headers.get('set-cookie') || '').split(';')[0]; }
function sock(path, { cookie, ip = nextIp() } = {}) {
  return new Promise((resolve) => {
    const ws = new WebSocket(WSB + path, { headers: { origin: B, ...(cookie ? { cookie } : {}), 'cf-connecting-ip': ip } });
    const s = { ws, on: null, pub: (topic, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify({ op: 'pub', topic, msg })); }, send: (o) => { if (ws.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } };
    ws.on('message', (d) => { if (s.on) { try { s.on(JSON.parse(String(d))); } catch { /* text */ } } });
    ws.on('open', () => resolve(s)); ws.on('error', () => resolve(s)); ws.on('unexpected-response', () => resolve(s));
  });
}
const pct = (a, p) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return Math.round(b[Math.min(b.length - 1, Math.floor((p / 100) * b.length))]); };

const cookie = await login();
const lat = [], perRoom = [];
let sent = 0, received = 0;
const rooms = [];
for (let r = 0; r < ROOMS; r++) {
  const code = 'STR' + rid().slice(0, 5).toUpperCase().replace(/[^A-Z0-9]/g, 'Q');
  const host = await sock('/ws/room/' + code, { cookie });
  host.pub('g', { id: 'g' + r, body: JSON.stringify({ room: code, gid: 'S' + r, type: 'dash', v: 1, seed: 's', levels: [0, 1, 2], mins: 5, createdAt: Date.now() }) });
  await sleep(150);
  const players = [];
  for (let k = 0; k < PLAYERS; k++) {
    const pid = 'p' + rid(), s = await sock('/ws/room/' + code); s.pid = pid; s.got = 0;
    s.on = (m) => { if (m.op === 'msg' && m.topic === 'a' && m.msg && m.msg.t === 'pos' && m.msg.pid !== pid && !String(m.msg.id).startsWith('fl')) { s.got++; received++; if (m.msg.sent) lat.push((Date.now() % 1e9) - m.msg.sent); } };
    s.send({ op: 'hello', pid, pk: KEY() }); players.push(s);
  }
  await sleep(300);
  players.forEach((s, k) => s.pub('a', { id: rid(), t: 'join', name: 'Racer ' + k, gid: 'S' + r }));
  await sleep(300);
  host.pub('e', { id: 'st' + rid(), t: 'ev', body: JSON.stringify({ t: 'start', gid: 'S' + r, at: Date.now() }) });
  rooms.push({ code, host, players });
}
// lobby chat: people connected, a few talking
const chat = []; let chatGot = 0;
for (let k = 0; k < CHATTERS; k++) { const s = await sock('/ws/lobby'); s.on = (m) => { if (m.op === 'msg') chatGot++; }; s.send({ op: 'hello', pid: 'c' + rid(), pk: KEY() }); chat.push(s); }
// the flooder: 200 messages a second into the first room
const flood = await sock('/ws/room/' + rooms[0].code); flood.send({ op: 'hello', pid: 'pflood' + rid().slice(0, 4), pk: KEY() });
let floodSent = 0, floodSeen = 0; rooms[0].players[0].on = ((orig) => (m) => { if (m.op === 'msg' && m.msg && m.msg.id && String(m.msg.id).startsWith('fl')) floodSeen++; orig(m); })(rooms[0].players[0].on);

console.log(`running: ${ROOMS} rooms × ${PLAYERS} racers at ${RATE}/s, ${CHATTERS} chat sockets, 1 flooder, ${SECS} s`);
const t0 = Date.now(); let dailyOk = 0, dailyMs = [];
const tick = setInterval(() => {
  for (const r of rooms) for (const s of r.players) { s.pub('a', { id: rid(), t: 'pos', x: Math.random() * 2000, y: 100, vx: 2, vy: 0, lv: 0, sent: Date.now() % 1e9 }); sent++; }   // (numbers above 1e12 are refused by the message checks)
}, 1000 / RATE);
const fl = setInterval(() => { for (let i = 0; i < 20; i++) { flood.pub('a', { id: 'fl' + rid(), t: 'pos', x: 1, y: 1 }); floodSent++; } }, 100);
const talk = setInterval(() => { const s = chat[Math.floor(Math.random() * chat.length)]; s.send({ op: 'say', name: 'Load Tester', text: 'hello ' + rid() }); }, 500);
const daily = setInterval(async () => { const a = Date.now(); const r = await fetch(B + '/api/daily/info', { headers: { origin: B } }).catch(() => null); if (r && r.ok) { dailyOk++; dailyMs.push(Date.now() - a); } }, 400);
await sleep(SECS * 1000);
clearInterval(tick); clearInterval(fl); clearInterval(talk); clearInterval(daily);
await sleep(1500);
const expected = sent * (PLAYERS - 1);
const out = {
  racers: ROOMS * PLAYERS, positionsSent: sent, delivered: received, expected, deliveryPct: +(100 * received / expected).toFixed(2),
  latencyMs: { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: pct(lat, 100) },
  flooder: { sent: floodSent, passedOn: floodSeen, passedPct: +(100 * floodSeen / Math.max(1, floodSent)).toFixed(1) },
  chat: { sockets: CHATTERS, messagesDelivered: chatGot },
  daily: { requests: dailyOk, p95ms: pct(dailyMs, 95) },
  seconds: Math.round((Date.now() - t0) / 1000),
  // what the same traffic would cost on Cloudflare's free plan (incoming WebSocket messages count 1/20 of a request)
  freePlanRequestsPer10MinRace: Math.round((PLAYERS * RATE * 600) / 20),
};
console.log(JSON.stringify(out, null, 2));
for (const r of rooms) { r.host.ws.close(); r.players.forEach((s) => s.ws.close()); }
chat.forEach((s) => s.ws.close()); flood.ws.close();
const pass = out.deliveryPct >= 99 && out.latencyMs.p95 < 250 && out.flooder.passedPct < 60;
console.log(pass ? 'STRESS PASS' : 'STRESS CHECK'); process.exit(0);
