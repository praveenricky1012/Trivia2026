// Phase 2 attack suite: tries to break every row of the security checklist against the real Worker
// (wrangler dev on :8787). Each check states the attack and what must happen.
import WebSocket from 'ws';
import { readFileSync, readdirSync } from 'node:fs';

const B = process.env.BASE || 'http://localhost:8787', ORIGIN = B, WSB = B.replace(/^http/, 'ws');
const PW = process.env.PW || 'ci-only-test-password';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ipn = () => `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
const call = (path, { method = 'GET', body, origin = ORIGIN, cookie, csrf, ip = ipn(), site } = {}) => fetch(B + path, {
  method, redirect: 'manual',
  headers: { ...(origin ? { origin } : {}), ...(site ? { 'sec-fetch-site': site } : {}), ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}), ...(body ? { 'content-type': 'application/json' } : {}), 'cf-connecting-ip': ip },
  body: body ? JSON.stringify(body) : undefined,
});
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
async function login(ip = ipn()) { const r = await call('/api/login', { method: 'POST', body: { password: PW }, ip }); const j = await r.json(); return { r, cookie: cookieOf(r), csrf: j.csrf }; }
function sock(code, { origin = ORIGIN, cookie, ip = '203.0.113.9' } = {}) {
  return new Promise((resolve) => {
    const got = [], ws = new WebSocket(`${WSB}/ws/room/${code}`, { headers: { ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), 'cf-connecting-ip': ip } });
    const s = { ws, got, status: null, send: (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)), pub: (topic, msg) => ws.send(JSON.stringify({ op: 'pub', topic, msg })), close: () => ws.close() };
    ws.on('message', (d) => { try { got.push(JSON.parse(String(d))); } catch { got.push(String(d)); } });
    ws.on('open', () => resolve(s)); ws.on('unexpected-response', (_req, res) => { s.status = res.statusCode; resolve(s); }); ws.on('error', () => resolve(s));
  });
}
const msgs = (s, topic) => s.got.filter((m) => m && m.op === 'msg' && m.topic === topic).map((m) => m.msg).filter(Boolean);
const hello = async (s, pid, pk) => { s.send({ op: 'hello', pid, pk }); await sleep(250); return s.got.filter((m) => m && m.op === 'hello').pop(); };
const KEY = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
const code = () => 'ATK' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[^A-Z0-9]/g, 'X');

// ---- 1. headers on static files and API answers
{
  const r = await fetch(B + '/'); const csp = r.headers.get('content-security-policy') || '';
  ok(/script-src 'self'(;|$)/.test(csp) && !/script-src[^;]*unsafe/.test(csp) && csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"), 'site page: strict CSP (no inline scripts, no framing, no plugins)');
  ok(r.headers.get('x-frame-options') === 'DENY' && r.headers.get('x-content-type-options') === 'nosniff' && /microphone=\(self\)/.test(r.headers.get('permissions-policy') || '') && /camera=\(\)/.test(r.headers.get('permissions-policy') || ''), 'site page: X-Frame-Options, nosniff, Permissions-Policy (mic for this site only, no camera)');
  ok(!!r.headers.get('referrer-policy') && !!r.headers.get('strict-transport-security'), 'site page: Referrer-Policy and HSTS');
  const html = await r.text(); ok(!/<script>(?!<)/.test(html) && !/\son[a-z]+=/i.test(html), 'site page: no inline scripts or inline event handlers');
  const a = await call('/api/session'); ok(a.headers.get('x-frame-options') === 'DENY' && a.headers.get('cache-control') === 'no-store', 'API answers: same headers, never cached');
  ok(!a.headers.get('access-control-allow-origin') && !(await fetch(B + '/')).headers.get('access-control-allow-origin'), 'no CORS header anywhere: other sites cannot read answers');
}
// ---- 2. the question bank never reaches players
{
  ok((await fetch(B + '/quiz_bank.js')).status === 404, 'quiz_bank.js is not published');
  ok((await call('/api/qbank')).status === 401, '/api/qbank without login: refused');
  // the bank lives in Cloudflare storage; read it as the organiser (a fresh test server gets the placeholder test bank first)
  const L = await login(); let qs = (await (await call('/api/qbank', { cookie: L.cookie })).json()).questions || [];
  if (qs.length < 25) {
    const fx = JSON.parse(readFileSync('test/fixtures/test_bank.json', 'utf8')).questions.slice(0, 40);
    await call('/api/qbank/import', { method: 'POST', body: { questions: fx }, cookie: L.cookie, csrf: L.csrf });
    qs = (await (await call('/api/qbank', { cookie: L.cookie })).json()).questions || [];
  }
  const demoQs = JSON.parse(readFileSync('data/demo_bank.json', 'utf8')).questions, demo = new Set(demoQs.map((q) => q.id)), shared = new Set(demoQs.map((q) => q.question));
  const real = qs.filter((q) => !demo.has(q.id) && !shared.has(q.question) && q.question.length > 40).slice(0, 25);   // generic prompts like "Decode the emojis" are shared with the public practice set
  ok(real.length >= 20, `the organiser's bank answers from storage (${qs.length} questions)`);
  const files = readdirSync('site').filter((f) => /\.(js|html|css)$/.test(f)); const all = files.map((f) => readFileSync('site/' + f, 'utf8')).join('\n');
  ok(real.every((q) => !all.includes(q.question.slice(0, 40))), `none of ${real.length} sampled real questions appear in the site's files`);
}
// ---- 3. organiser login: lockout, cookie flags
{
  const ip = `198.51.101.${Math.floor(Math.random() * 250) + 1}`, codes = [];   // outside ipn()'s range: no later check can land on the locked address
  for (let i = 0; i < 9; i++) codes.push((await call('/api/login', { method: 'POST', body: { password: 'wrong' + i }, ip })).status);
  ok(codes.slice(0, 7).every((c) => c === 401) && codes[7] === 429 && codes[8] === 429, `8 wrong passwords lock that address (${codes.join(',')})`);
  ok((await call('/api/login', { method: 'POST', body: { password: PW }, ip })).status === 429, 'even the right password waits out the lock from that address');
  const { r, cookie, csrf } = await login(); const sc = r.headers.get('set-cookie') || '';
  ok(r.status === 200 && /^__Host-raxy_sid=/.test(sc) && /HttpOnly/i.test(sc) && /Secure/i.test(sc) && /SameSite=Strict/i.test(sc) && /Path=\//.test(sc) && !/Domain=/i.test(sc), 'right password elsewhere: __Host- cookie, HttpOnly, Secure, SameSite=Strict');
  const body = JSON.stringify(await (await call('/api/session', { cookie })).json());
  ok(body.includes(csrf) && !body.includes(cookie.split('=')[1]), 'session check returns the CSRF token, never the session token');
  ok((await call('/api/login', { method: 'POST', body: { password: { $ne: '' } } })).status === 401 && (await call('/api/login', { method: 'POST', body: { password: 'x'.repeat(5000) } })).status === 401, 'odd password payloads (object, 5 KB) are just wrong passwords');
  ok((await fetch(B + '/api/login', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{"password": ' })).status === 400, 'broken JSON: bad request, no crash');
}
// ---- 4. cross-site requests and CSRF
{
  const { cookie, csrf } = await login();
  ok((await call('/api/login', { method: 'POST', body: { password: PW }, origin: 'https://evil.example' })).status === 403, 'login posted from another site: refused');
  ok((await call('/api/qbank', { cookie, origin: null, site: 'cross-site' })).status === 403, 'bank read requested by another site: refused');
  ok((await call('/api/bank', { method: 'POST', body: { op: 'played', ids: ['x1'] }, cookie, origin: 'https://evil.example', csrf })).status === 403, 'organiser change from another site, even with the cookie: refused');
  ok((await call('/api/bank', { method: 'POST', body: { op: 'played', ids: ['x1'] }, cookie })).status === 403, 'organiser change without the CSRF token: refused');
  ok((await call('/api/bank', { method: 'POST', body: { op: 'played', ids: ['x1'] }, cookie, csrf: 'A'.repeat(32) })).status === 403, 'organiser change with a wrong CSRF token: refused');
  ok((await call('/api/bank', { method: 'POST', body: { op: 'played', ids: ['x1'] }, cookie, csrf })).status === 200, 'organiser change with cookie + CSRF token from this site: allowed');
  ok((await call('/api/qbank', { cookie })).status === 200, 'organiser can download the bank');
  ok((await fetch(B + '/api/login', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } })).status === 405, 'no CORS pre-flight approvals');
  await call('/api/logout', { method: 'POST', cookie, csrf });
  ok((await call('/api/qbank', { cookie })).status === 401, 'after logout the old cookie is dead on the server');
  ok((await call('/api/qbank', { cookie: '__Host-raxy_sid=' + 'A'.repeat(43) })).status === 401, 'a made-up session cookie is refused');
}
// ---- 5. sockets: origin, roles, identity
const { cookie: hostCookie } = await login();
{
  ok((await sock('ATKORIG', { origin: 'https://evil.example' })).status === 403, 'game socket opened from another site: refused');
  ok((await sock('ATKORIG', { origin: null })).status === 403, 'game socket with no Origin: refused');
}
const C = code();
const host = await sock(C, { cookie: hostCookie }); await sleep(200);
ok(host.got.some((m) => m.op === 'welcome' && m.host === true), 'organiser socket recognised from the cookie');
host.pub('g', { id: 'g1', body: JSON.stringify({ room: C, gid: 'G1', type: 'ludo', v: 1, seed: 's', createdAt: Date.now(), key: { q1: { index: 2 } }, hostPub: { x: 1 }, cert: { sig: 'x' } }) });
await sleep(300);
const pa = await sock(C), pb = await sock(C), pc = await sock(C, { ip: '203.0.113.10' }); await sleep(300);
{
  const sc = msgs(pa, 'g').pop(); const body = sc && JSON.parse(sc.body);
  ok(pa.got.some((m) => m.op === 'welcome' && m.host === false), 'player socket is not the organiser');
  ok(body && body.type === 'ludo' && !('key' in body) && !('hostPub' in body) && !('cert' in body), 'players receive the script with no answer key in it');
}
const ka = KEY(), kb = KEY();
{
  const h1 = await hello(pa, 'pAsha1', ka); ok(h1 && h1.ok, 'player A proves id pAsha1 with a private key');
  const h2 = await hello(pb, 'pAsha1', kb); ok(h2 && !h2.ok, "player B can't take A's id with a different key");
  const h3 = await hello(pb, 'pBala1', kb); ok(h3 && h3.ok, 'player B gets its own id');
  const h4 = await hello(pc, 'bad id!', KEY()); ok(h4 && !h4.ok, 'malformed player id refused');
  pc.pub('a', { id: 'nohello1', t: 'join', pid: 'pCiro1', name: 'Ciro', gid: 'G1' }); await sleep(250);
  ok(!msgs(pa, 'a').some((m) => m.id === 'nohello1'), 'a socket that never proved an id cannot act');
  await hello(pc, 'pCiro1', KEY());
}
{
  pa.pub('a', { id: 'j-a', t: 'join', pid: 'pAsha1', name: 'Asha', gid: 'G1' });
  pb.pub('a', { id: 'j-b', t: 'join', pid: 'pAsha1', name: 'Fake Asha', gid: 'G1' });     // B pretends to be A
  await sleep(300);
  const jb = msgs(pc, 'a').find((m) => m.id === 'j-b');
  ok(jb && jb.pid === 'pBala1', 'B sending as A is recorded as B: the server sets the sender');
  pb.pub('a', { id: 'old-b', t: 'ready', on: true, at: 1000, gid: 'G1' }); await sleep(250);
  const old = msgs(pc, 'a').find((m) => m.id === 'old-b'); ok(old && Math.abs(old.at - Date.now()) < 5000, 'a forged timestamp is replaced by the server clock');
  pb.pub('e', { id: 'fakeEvent1', t: 'ev', body: JSON.stringify({ t: 'start', gid: 'G1', at: Date.now() }) });
  pb.pub('g', { id: 'fakeG', body: JSON.stringify({ room: C, gid: 'G2', type: 'snakes', createdAt: Date.now() }) });
  pb.pub('g', null); pb.pub('x', { id: 'fx', events: [{ id: 'z', t: 'start' }] });
  await sleep(300);
  ok(!msgs(pa, 'e').some((m) => m.id === 'fakeEvent1') && !msgs(pa, 'g').some((m) => m.id === 'fakeG') && !msgs(pa, 'x').some((m) => m.id === 'fx'), 'players cannot send organiser events, scripts, blanks or snapshots');
  host.pub('e', { id: 'realStart1', t: 'ev', body: JSON.stringify({ t: 'start', gid: 'G1', at: 5 }) }); await sleep(300);
  const st = msgs(pa, 'e').find((m) => m.id === 'realStart1'); ok(st && Math.abs(JSON.parse(st.body).at - Date.now()) < 5000, 'organiser events pass, stamped with server time');
}
{
  const rs = [];
  for (let i = 0; i < 40; i++) { const pl = i % 2 ? pb : pa; pl.pub('a', { id: 'roll' + i, t: 'roll', r: 6, gid: 'G1' }); await sleep(30); }
  await sleep(500);
  for (const m of msgs(pc, 'a')) if (/^roll\d+$/.test(m.id)) rs.push(m.r);
  ok(rs.length >= 30 && rs.every((r) => r >= 1 && r <= 6) && new Set(rs).size >= 4, `dice come from the server: asking for 6 forty times gave ${[...new Set(rs)].sort().join(',')}`);
}
{
  pa.pub('a', { id: 'chat-host', t: 'chat', text: 'I am the organiser', name: 'Organiser', host: true, gid: 'G1' }); await sleep(250);
  const c = msgs(pc, 'a').find((m) => m.id === 'chat-host'); ok(c && c.host === false, "chat can't be dressed up as the organiser's");
  const photo = 'data:image/jpeg;base64,' + Buffer.from(crypto.getRandomValues(new Uint8Array(5000))).toString('base64');
  pa.pub('a', { id: 'goodphoto', t: 'join', name: 'Asha', avatar: photo, gid: 'G1' }); pa.pub('a', { id: 'goodemoji', t: 'join', name: 'Asha', avatar: '🐯', gid: 'G1' });
  pa.pub('a', { id: 'xss1', t: 'join', name: 'Asha', avatar: 'data:text/html;base64,PHNjcmlwdD4=', gid: 'G1' });
  pa.pub('a', { id: 'xss2', t: 'join', name: 'Asha', avatar: 'javascript:alert(1)', gid: 'G1' });
  pa.send(`{"op":"pub","topic":"a","msg":{"id":"proto1","t":"emote","emoji":"x","__proto__":{"admin":true}}}`);
  pa.pub('a', { id: 'nest1', t: 'emote', emoji: 'x', deep: { a: { b: 1 } } });
  pa.pub('a', { id: 'type1', t: 'deleteEverything' });
  pa.pub('a', { id: 'big1', t: 'chat', text: 'x'.repeat(20000) });
  pa.pub('a', { id: 'skip1', t: 'skip', turnNo: '0:0' });
  pa.pub('a', { id: 'ans1', t: 'ans', qid: { $gt: '' }, a: 1 });
  pa.pub('a', { id: 'after1', t: 'emote', emoji: 'x', gid: 'G1' });   // a marker sent last: messages arrive in order, so once it is in, every message above has been passed or dropped
  for (let w = 0; w < 50 && !msgs(pc, 'a').some((m) => m.id === 'after1'); w++) await sleep(100);   // up to 5 s on a slow machine
  const seen = new Set(msgs(pc, 'a').map((m) => m.id));
  ok(seen.has('goodphoto') && seen.has('goodemoji'), 'real photo (7 KB) and emoji avatars pass');
  ok(!seen.has('xss1') && !seen.has('xss2'), 'avatars that are not small images (HTML, javascript:) are dropped');
  ok(!seen.has('proto1') && !seen.has('nest1'), 'prototype tricks and nested objects are dropped');
  ok(!seen.has('type1') && !seen.has('big1') && !seen.has('skip1') && !seen.has('ans1'), 'unknown types, 20 KB messages, player-sent skips and wrongly typed fields are dropped');
}
{
  const before = msgs(pc, 'a').length;
  for (let i = 0; i < 400; i++) pa.pub('a', { id: 'fl' + i, t: 'emote', emoji: 'x', gid: 'G1' });
  await sleep(1200);
  const n = msgs(pc, 'a').length - before; ok(n > 0 && n <= 140, `a flood of 400 messages is cut to ${n}`);
  await sleep(9000);   // let the flooder's limit drain before the next checks
}
{
  pa.pub('a', { id: 'rtc1', t: 'rtc', k: 'offer', to: 'pBala1', name: 'Asha', sdp: { type: 'offer', sdp: 'v=0' } }); await sleep(300);
  ok(msgs(pb, 'a').some((m) => m.id === 'rtc1') && !msgs(pc, 'a').some((m) => m.id === 'rtc1'), 'voice set-up messages reach only their one recipient');
  pa.pub('a', { id: 'rtc2', t: 'rtc', k: 'offer', to: 'pBala1', sdp: { type: 'offer', sdp: 'v=0', evil: { x: 1 } }, cand: 'x' }); await sleep(250);
  ok(!msgs(pb, 'a').some((m) => m.id === 'rtc2'), 'malformed voice set-up messages are dropped');
}
{
  const p = msgs(pa, 'p').pop(); ok(p && p.pids.includes('pAsha1') && p.pids.includes('pBala1') && p.host === true, 'the server tells everyone who is online (players and organiser)');
  pb.close(); await sleep(400);
  const q = msgs(pa, 'p').pop(); ok(q && !q.pids.includes('pBala1'), 'a closed connection drops out of the online list at once');
}
// ---- 6. connection caps per network
{
  const C2 = code(), many = [];
  for (let i = 0; i < 81; i++) many.push(sock(C2, { ip: '192.0.2.77' }));
  const res = await Promise.all(many); const refused = res.filter((s) => s.status === 429).length;
  ok(refused >= 1 && res.filter((s) => !s.status).length <= 80, `one network can hold at most 80 sockets in a room (${refused} refused)`);
  res.forEach((s) => s.status || s.close());
}
// ---- 7. silent sockets are closed (75 s without even a keep-alive)
if (process.env.SLOW) {
  const C3 = code(), idle = await sock(C3, { ip: '192.0.2.99' }); let closed = false; idle.ws.on('close', () => { closed = true; });
  await sleep(110000); ok(closed, 'a socket silent for 75 s (no keep-alive) is closed by the server');
}
[host, pa, pc].forEach((s) => s.close());
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
