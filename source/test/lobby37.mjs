// Phase 3 attack suite for the live lobby chat (/ws/lobby) against the real Worker (wrangler dev on :8787).
import WebSocket from 'ws';

const B = process.env.BASE || 'http://localhost:8787', ORIGIN = B, WSB = B.replace(/^http/, 'ws');
const PW = process.env.PW || 'ci-only-test-password';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');
const PID = () => 'p' + Math.random().toString(36).slice(2, 12);
async function login() {
  const r = await fetch(B + '/api/login', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.200' }, body: JSON.stringify({ password: PW }) });
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
function sock({ origin = ORIGIN, cookie, ip = '203.0.113.50' } = {}) {
  return new Promise((resolve) => {
    const got = [], ws = new WebSocket(`${WSB}/ws/lobby`, { headers: { ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), 'cf-connecting-ip': ip } });
    const s = { ws, got, status: null, send: (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)), close: () => ws.close(),
      last: (op) => got.filter((m) => m.op === op).pop(), all: (op) => got.filter((m) => m.op === op) };
    ws.on('message', (d) => { try { got.push(JSON.parse(String(d))); } catch { /* text */ } });
    ws.on('open', () => setTimeout(() => resolve(s), 200)); ws.on('unexpected-response', (_q, res) => { s.status = res.statusCode; resolve(s); }); ws.on('error', () => resolve(s));
  });
}
const hello = async (s, pid = PID(), pk = KEY()) => { s.send({ op: 'hello', pid, pk }); await sleep(250); s.pid = pid; s.pk = pk; return s.last('hello'); };
const say = async (s, text, name = 'Asha') => { const n = s.got.length; s.send({ op: 'say', name, text }); await sleep(250); return s.got.slice(n); };
const errOf = (got) => (got.find((m) => m.op === 'err') || {}).error || '';

// a clean slate: the organiser clears the chat and turns slow mode off for the test
const cookie = await login();
const host = await sock({ cookie, ip: '192.0.2.201' });
ok(host.status === null && host.last('welcome') && host.last('welcome').host === true, 'organiser socket is recognised from the session cookie');
host.send({ op: 'clear' }); host.send({ op: 'slow', sec: 0 }); host.send({ op: 'open', on: true }); await sleep(300);

// ---- who may connect
ok((await sock({ origin: 'https://evil.example' })).status === 403, 'another site cannot open the chat socket (Origin check)');
ok((await sock({ origin: null })).status === 403, 'a socket with no Origin is refused');
const forged = await sock({ ip: '203.0.113.60' });
forged.ws.close();
{ const s = await new Promise((resolve) => { const ws = new WebSocket(`${WSB}/ws/lobby`, { headers: { origin: ORIGIN, 'x-raxy-host': '1', 'cf-connecting-ip': '203.0.113.61' } }); const got = []; ws.on('message', (d) => got.push(JSON.parse(String(d)))); ws.on('open', async () => { await sleep(300); resolve(got); ws.close(); }); });
  ok(s[0] && s[0].op === 'welcome' && s[0].host === false, 'a forged x-raxy-host header does not make a guest the organiser'); }

// ---- guests chat
const a = await sock({ ip: '203.0.113.70' }), b = await sock({ ip: '203.0.113.71' });
ok(errOf(await say(a, 'hi before hello')).includes('connecting'), 'a guest must say hello (prove their id) before chatting');
ok((await hello(a)).ok && (await hello(b)).ok, 'guests prove their player id with a device key, no login');
const stolen = await sock({ ip: '203.0.113.72' });
ok((await hello(stolen, a.pid, KEY())).ok === false, "someone else's player id with a different key is refused");
await say(a, 'Hello lobby! 🎉');
const seen = b.all('msg').pop();
ok(seen && seen.m.text === 'Hello lobby! 🎉' && seen.m.name === 'Asha', 'a line reaches the other guests live');
ok(seen && !('pid' in seen.m) && !('iph' in seen.m), 'guests never see player ids or network details');
const hseen = host.all('msg').pop();
ok(hseen && hseen.m.pid === a.pid, 'the organiser sees the player id (for muting)');

// ---- content checks
ok(errOf(await say(a, 'join http://evil.example now')).includes('Links'), 'links are refused');
ok(errOf(await say(a, 'go to free-prizes.xyz')).includes('Links'), 'bare web addresses are refused');
ok(errOf(await say(a, 'hello', 'Organiser')).includes('reserved'), 'a guest cannot use the name "Organiser"');
ok(errOf(await say(a, 'hello', 'Raxy Admin')).includes('reserved'), 'a guest cannot pose as an admin');
ok(errOf(await say(a, 'x'.repeat(300))).includes('under'), 'over-long lines are refused');
ok(errOf(await say(a, '   ')).includes('Type'), 'empty lines are refused');
ok(errOf(await say(a, 'hi', '<b>x</b>')).includes('name'), 'names with markup are refused');
await say(a, 'abc\u202Edef\u0007\u200Bghi');
ok((b.all('msg').pop() || {}).m.text === 'abcdefghi', 'control, zero-width and direction-flipping characters are stripped');
await say(a, '<img src=x onerror=alert(1)>');
ok((b.all('msg').pop() || {}).m.text === '<img src=x onerror=alert(1)>', 'markup arrives as plain text (the page shows text, never HTML)');

// ---- guests cannot moderate
for (const op of [{ op: 'del', id: hseen.m.id }, { op: 'mute', id: hseen.m.id }, { op: 'slow', sec: 0 }, { op: 'clear' }, { op: 'open', on: false }]) {
  const n = a.got.length; a.send(op); await sleep(200);
  ok(errOf(a.got.slice(n)).includes('Only the organiser'), `a guest cannot ${op.op}`);
}

// ---- slow mode
host.send({ op: 'slow', sec: 5 }); await sleep(250);
ok((b.last('state') || {}).slow === 5, 'everyone is told when slow mode changes');
await sleep(5200);
await say(b, 'first', 'Ravi');
ok(errOf(await say(b, 'second', 'Ravi')).includes('Slow mode'), 'slow mode: a second line too soon is refused');
const b2 = await sock({ ip: '203.0.113.71' }); await hello(b2, b.pid, b.pk);
ok(errOf(await say(b2, 'from another tab', 'Ravi')).includes('Slow mode'), 'slow mode follows the player across tabs');
host.send({ op: 'slow', sec: 0 }); await sleep(250);

// ---- organiser moderation
const target = host.all('msg').filter((m) => m.m.name === 'Ravi').pop();
host.send({ op: 'del', id: target.m.id }); await sleep(250);
ok(a.all('del').some((d) => d.id === target.m.id), 'the organiser deletes a line and it disappears for everyone');
const asha = host.all('msg').filter((m) => m.m.name === 'Asha').pop();
host.send({ op: 'mute', id: asha.m.id, min: 10 }); await sleep(300);
ok((a.last('muted') || {}).until > Date.now(), 'the muted player is told how long');
ok(errOf(await say(a, 'can I talk?')).includes('muted'), 'a muted player cannot post');
const fresh = await sock({ ip: '203.0.113.70' }); await hello(fresh);
ok(errOf(await say(fresh, 'new id same network', 'Asha2')).includes('muted'), 'a new player id from the same network stays muted');
ok((host.last('mutes') || { list: [] }).list.some((x) => x.pid === a.pid), 'the organiser sees the mute list');
host.send({ op: 'unmute', pid: a.pid }); await sleep(300);
ok((a.last('muted') || {}).until === 0 && !errOf(await say(a, 'thanks!')), 'unmute lets them talk again');
host.send({ op: 'open', on: false }); await sleep(250);
ok(errOf(await say(b, 'hello?', 'Ravi')).includes('paused'), 'a paused chat refuses guest lines');
await say(host, 'Back in 5 minutes', 'whatever');
ok((b.all('msg').pop() || {}).m.name === 'Organiser' && (b.all('msg').pop() || {}).m.host === true, 'the organiser can still post, labelled Organiser');
host.send({ op: 'open', on: true }); await sleep(200);

// ---- floods and junk
{
  const f = await sock({ ip: '203.0.113.80' }); await hello(f);
  for (let i = 0; i < 40; i++) f.send({ op: 'say', name: 'Spam', text: 'x' + i });
  await sleep(600);
  ok(f.got.some((m) => m.op === 'err' && /Slow down/.test(m.error)), 'a flood of messages is cut off by the rate limit');
  f.send('x'.repeat(5000)); f.send('{not json'); f.send(JSON.stringify({ op: 'say', name: { a: 1 }, text: ['x'] })); await sleep(300);
  ok(f.ws.readyState === 1, 'oversized, broken and wrongly-shaped messages are ignored safely');
}
{
  const many = []; for (let i = 0; i < 13; i++) many.push(await sock({ ip: '203.0.113.90' }));
  ok(many.slice(0, 12).every((s) => s.status === null) && many[12].status === 429, 'more than 12 sockets from one network are refused');
  many.forEach((s) => s.close());
}
// ---- history: a late joiner sees recent lines, without ids
{
  const late = await sock({ ip: '203.0.113.95' });
  const w = late.last('welcome');
  ok(w && Array.isArray(w.msgs) && w.msgs.length > 0 && w.msgs.length <= 50 && w.msgs.every((m) => !('pid' in m)), `a late joiner gets the last lines (${w && w.msgs.length}), without ids`);
}
host.send({ op: 'clear' }); host.send({ op: 'slow', sec: 3 }); await sleep(300);
ok(a.all('cleared').length >= 1, 'the organiser can clear the chat for everyone');

for (const s of [host, a, b, b2, stolen, fresh]) try { s.close(); } catch { /* closed */ }
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
