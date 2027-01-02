// Help and feedback inbox against the real Worker: anyone on the site can send a message, nobody but the organiser
// can read it; bad input, other sites, bots, floods and header tricks are turned away; the organiser marks and deletes.
import { checkFeedback, clean, LIMITS } from '../server/feedback.js';
const B = process.env.BASE || 'http://localhost:8787', PW = process.env.PW || 'ci-only-test-password';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ipn = () => '198.19.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
const call = (path, { method = 'GET', body, origin = B, cookie, csrf, ip = ipn(), extra = {} } = {}) => fetch(B + path, {
  method, body: body ? JSON.stringify(body) : undefined,
  headers: { ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}), ...(body ? { 'content-type': 'application/json' } : {}), 'cf-connecting-ip': ip, ...extra },
});
const tag = Math.random().toString(36).slice(2, 8);
const msg = (over = {}) => ({ kind: 'problem', topic: 'ludo', text: `The dice froze after a six (${tag} ${Math.random().toString(36).slice(2, 7)})`, contact: '', room: '', device: 'Chrome 131 · Android · 390×844', hp: '', ms: 6000, ...over });
const send = (m, o) => call('/api/feedback', { method: 'POST', body: m, ...o });
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
async function login() { const r = await call('/api/login', { method: 'POST', body: { password: PW } }); const j = await r.json(); return { cookie: cookieOf(r), csrf: j.csrf }; }
const list = async (L, status = 'all') => (await call('/api/feedback?status=' + status, { cookie: L.cookie })).json();

// ---- the checks themselves (no server)
ok(checkFeedback(msg()).msg && checkFeedback(msg()).msg.kind === 'problem', 'a normal message passes the checks');
ok(checkFeedback(msg({ hp: 'http://spam.example' })).bot && checkFeedback(msg({ ms: 400 })).bot && checkFeedback(msg({ ms: undefined })).bot, 'the hidden field filled in, or a form sent in under 2.5 s, marks a bot');
ok(!!checkFeedback(msg({ kind: 'rant' })).error && !!checkFeedback(msg({ topic: '../admin' })).error, 'unknown kinds and topics are refused');
ok(!!checkFeedback(msg({ text: 'short' })).error && !!checkFeedback(msg({ text: 'x'.repeat(1001) })).error && !!checkFeedback(msg({ text: 42 })).error, 'messages under 10 or over 1000 characters, or not text, are refused');
ok(!!checkFeedback(msg({ contact: 'not-an-email' })).error && !!checkFeedback(msg({ contact: 'a@b' })).error && !!checkFeedback(msg({ contact: '<x@y.com>' })).error && !checkFeedback(msg({ contact: 'asha.k+raxy@example.co.in' })).error, 'only a real-looking email is kept (or none)');
ok(!!checkFeedback(msg({ room: 'no spaces!' })).error && checkFeedback(msg({ room: 'friday-99' })).msg.room === 'FRIDAY-99', 'room codes are checked and upper-cased');
const odd = checkFeedback(msg({ text: 'Line one\r\n\r\n\r\n\r\nLine two\u202e evil\u200b\u0000 end', device: 'x\ny'.repeat(100) })).msg;
ok(odd.text === 'Line one\n\nLine two evil end' && odd.device.length <= LIMITS.MAX_DEVICE && !odd.device.includes('\n'), 'line breaks are tidied, invisible and direction-flipping characters removed, the device note capped');
ok(clean(null, 10) === '' && clean('  a  ', 10) === 'a', 'anything that is not text becomes empty');

// ---- the live server
const mine = msg({ room: 'FRIDAY-99', contact: 'asha@example.com', text: `<img src=x onerror=alert(1)> Tank Fire lags on my phone ${tag}` });
const r1 = await send(mine);
ok(r1.status === 200 && (await r1.json()).ok === true, 'a guest sends a message from the Help page');
ok((await send(msg(), { origin: 'https://evil.example' })).status === 403, 'another site cannot send messages');
ok((await send(msg({ text: 'hi' }))).status === 400, 'a too-short message is refused with a reason');
ok((await call('/api/feedback', { method: 'POST', body: { ...msg(), text: 'y'.repeat(7000) } })).status === 413, 'an oversized request is refused before it is stored');
const botText = `I am a bot ${tag}`;
ok((await send(msg({ hp: 'x', text: botText }))).status === 200, 'a bot gets the same "thanks" as a person (it learns nothing)');

// reading is organiser only
ok((await call('/api/feedback')).status === 401, 'nobody can read the inbox without the organiser login');
ok((await call('/api/feedback', { extra: { 'x-raxy-host': '1' } })).status === 401, 'a faked "organiser" header does not open the inbox');
ok((await call('/api/feedback/mark', { method: 'POST', body: { id: 1, status: 'done' } })).status === 401 && (await call('/api/feedback/delete', { method: 'POST', body: { id: 1 } })).status === 401, 'nobody can mark or delete messages without the login');
const L = await login();
let all = await list(L);
const got = all.msgs && all.msgs.find((m) => m.text.includes(tag) && m.text.includes('Tank Fire'));
ok(!!got && got.room === 'FRIDAY-99' && got.contact === 'asha@example.com' && got.status === 'new' && got.topic === 'ludo' && got.device.startsWith('Chrome'), 'the organiser sees the message with its room code, email, topic and device');
ok(got && got.text.startsWith('<img src=x'), 'markup is stored as plain text (the page shows it as text, never as HTML)');
ok(all.msgs.every((m) => !('iph' in m) && !('fp' in m)), 'the inbox never shows network hashes');
ok(!all.msgs.some((m) => m.text === botText), "the bot's message was never stored");
ok((await call('/api/feedback/mark', { method: 'POST', body: { id: got.id, status: 'done' }, cookie: L.cookie })).status === 403, 'marking without the session check token is refused (no cross-site tricks)');
const mk = await call('/api/feedback/mark', { method: 'POST', body: { id: got.id, status: 'done' }, cookie: L.cookie, csrf: L.csrf });
ok(mk.ok && (await list(L, 'done')).msgs.some((m) => m.id === got.id) && !(await list(L, 'new')).msgs.some((m) => m.id === got.id), 'the organiser marks it done: it moves from New to Done');
ok((await call('/api/feedback/mark', { method: 'POST', body: { id: got.id, status: 'hacked' }, cookie: L.cookie, csrf: L.csrf })).status === 400, 'only New and Done are allowed');

// limits per network
const net = ipn(), same = msg({ text: `Same words twice ${tag}` });
const codes = [];
codes.push((await send(same, { ip: net })).status, (await send(same, { ip: net })).status);
all = await list(L);
ok(codes.every((c) => c === 200) && all.msgs.filter((m) => m.text === same.text).length === 1, 'the same message sent twice is kept once');
codes.length = 0; for (let i = 0; i < 3; i++) codes.push((await send(msg(), { ip: net })).status);
ok(codes[0] === 200 && codes[1] === 200 && codes[2] === 429, `a network can send 3 messages in 10 minutes, then waits (${codes.join(', ')})`);
ok((await send(msg(), { ip: ipn() })).status === 200, 'other networks are not held up');

const del = await call('/api/feedback/delete', { method: 'POST', body: { id: got.id }, cookie: L.cookie, csrf: L.csrf });
ok(del.ok && !(await list(L)).msgs.some((m) => m.id === got.id), 'the organiser deletes a message for good');
ok((await call('/api/feedback/delete', { method: 'POST', body: { id: 'all' }, cookie: L.cookie, csrf: L.csrf })).status === 400, 'deleting needs one message id (no wildcards)');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
