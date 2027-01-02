// Organiser account and site switches against the real Worker: the backup password (set, hint, sign in, reset the
// organiser password with it, remove), password changes ending other sessions, the account log (sign-ins, method,
// time, actions, wrong tries), lockouts, and maintenance mode / paused games turning guests away while the organiser
// keeps full access. Restores the test password and switches at the end, whatever happens.
import WebSocket from 'ws';
import { checkNewPassword, hintGivesAway, hintWarning, usageByDay, roomGame, cleanSettings, indiaDay, deviceOf } from '../server/account.js';
const B = process.env.BASE || 'http://localhost:8787', PW = process.env.PW || 'ci-only-test-password', WSB = B.replace(/^http/, 'ws');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ipn = () => '198.18.' + Math.floor(Math.random() * 250) + '.' + Math.floor(Math.random() * 250);
const call = (path, { method = 'GET', body, origin = B, cookie, csrf, ip = ipn() } = {}) => fetch(B + path, {
  method, body: body ? JSON.stringify(body) : undefined,
  headers: { ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}), ...(body ? { 'content-type': 'application/json' } : {}), 'cf-connecting-ip': ip, 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile' },
});
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
async function login(password, ip = ipn()) { const r = await call('/api/login', { method: 'POST', body: { password }, ip }); const j = await r.json().catch(() => ({})); return { status: r.status, cookie: cookieOf(r), csrf: j.csrf, method: j.method }; }
const post = (path, body, S, ip) => call(path, { method: 'POST', body, cookie: S.cookie, csrf: S.csrf, ip });
const account = async (S) => (await call('/api/account', { cookie: S.cookie })).json();
function sock(code, { cookie, ip = ipn() } = {}) {
  return new Promise((res) => {
    const ws = new WebSocket(`${WSB}/ws/room/${code}`, { headers: { origin: B, ...(cookie ? { cookie } : {}), 'cf-connecting-ip': ip } });
    const got = []; let done = false; const fin = (v) => { if (!done) { done = true; try { ws.close(); } catch { /* closed */ } res(v); } };
    ws.on('message', (d) => { try { const m = JSON.parse(String(d)); got.push(m); if (m.op === 'paused' || m.op === 'welcome') fin({ first: m, got }); } catch { /* not json */ } });
    ws.on('unexpected-response', (req, r) => fin({ status: r.statusCode }));
    ws.on('error', () => fin({ error: true })); ws.on('close', () => fin({ closed: true, got }));
    setTimeout(() => fin({ timeout: true, got }), 6000);
  });
}
const lobby = () => new Promise((res) => { const ws = new WebSocket(`${WSB}/ws/lobby`, { headers: { origin: B, 'cf-connecting-ip': ipn() } }); ws.on('unexpected-response', (q, r) => res(r.statusCode)); ws.on('open', () => { ws.close(); res(101); }); ws.on('error', () => res(0)); setTimeout(() => res(-1), 6000); });
const code = () => 'ACCT' + Math.random().toString(36).slice(2, 6).toUpperCase();

// ---- the rules themselves (no server)
ok(!!checkNewPassword('short', 10).error && !checkNewPassword('long enough pw', 10).error && !!checkNewPassword('x'.repeat(129), 10).error && !!checkNewPassword(12345678901, 10).error, 'password rules: 10 to 128 characters, text only');
ok(hintGivesAway('5××××××××9', '5120346789') === 2 && hintGivesAway('my first bike', '5120346789') === 0 && hintGivesAway('pw is 5120346789', '5120346789') === 10, 'the hint check counts characters a hint gives away');
ok(/2 characters/.test(hintWarning('5××××××××9', '5120346789')) && /digits/.test(hintWarning('', '5120346789')) && hintWarning('my first bike', 'Tr1cky-Backup!') === '', 'the dashboard warns about revealing hints and digits-only passwords, and stays quiet otherwise');
const now = Date.parse('2027-01-02T10:00:00Z'), days = usageByDay([{ started: now - 3600000, last: now - 600000 }, { started: now - 86400000, ended: now - 86400000 + 1800000 }, { started: now - 20 * 86400000, ended: now }], now, 14);
ok(days.length === 14 && days[0].day === indiaDay(now) && days[0].sessions === 1 && days[0].minutes === 50 && days[1].minutes === 30 && days.reduce((t, d) => t + d.sessions, 0) === 2, 'time spent per India day, newest first, older visits left out');
ok(roomGame({ type: 'tank' }) === 'tank' && roomGame({ mode: 'emoji' }) === 'emoji' && roomGame({ mode: 'trivia' }) === 'trivia' && roomGame({ kind: 'mct-board' }) === null && roomGame(null) === null, "a room's game: Emoji Quiz is a quiz in emoji mode; the announcement board is not a game");
const cs = cleanSettings({ maintenance: 'yes', msg: ' Back\u0000 at 6 ', off: ['ludo', 'ludo', '../admin', 'daily'] });
ok(cs.maintenance === false && cs.msg === 'Back at 6' && cs.off.join() === 'ludo,daily', 'site switches are cleaned: only true turns maintenance on, only known games, no duplicates');
ok(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Safari/604.1') === 'Safari 17 · iPhone', 'device notes are short and readable');

const BK = 'Backup-' + Math.random().toString(36).slice(2, 8), NEWPW = 'New organiser ' + Math.random().toString(36).slice(2, 8);
let current = PW;   // the organiser password the server has now (put back at the end)
try {
  // ---- sign in, the account page
  const A = await login(PW);
  ok(A.status === 200 && A.method === 'password', 'the organiser signs in with the organiser password');
  ok((await call('/api/account')).status === 401 && (await call('/api/hint')).status === 200, 'the account page needs the login; the hint endpoint is public');
  let acc = await account(A);
  ok(acc.summary && acc.summary.logins >= 1 && acc.visits[0].method === 'password' && acc.visits[0].current && acc.visits[0].ua === 'Chrome 131 · Android', 'the account log lists this sign-in: password, this session, device');
  ok(!JSON.stringify(acc).includes('pbkdf2') && !JSON.stringify(acc).includes(PW), 'the account page never contains a password or a hash');

  // ---- the backup password
  ok((await call('/api/account/backup', { method: 'POST', body: { current: PW, next: BK }, cookie: A.cookie })).status === 403, 'setting a backup password needs the session check token');
  ok((await post('/api/account/backup', { current: 'wrong password', next: BK }, A)).status === 403, 'setting a backup password needs the current organiser password');
  ok((await post('/api/account/backup', { current: PW, next: 'short' }, A)).status === 400, 'a backup password needs at least 8 characters');
  ok((await post('/api/account/backup', { current: PW, next: PW }, A)).status === 400, 'the backup password must differ from the organiser password');
  const sb = await post('/api/account/backup', { current: PW, next: BK, hint: 'B' + '×'.repeat(BK.length - 1) }, A); const sbj = await sb.json();
  ok(sb.status === 200 && /1 character/.test(sbj.warning), `backup password set; the reply warns the hint gives a character away ("${sbj.warning}")`);
  const h = await (await call('/api/hint')).json();
  ok(h.backup === true && h.hint === 'B' + '×'.repeat(BK.length - 1) && !JSON.stringify(h).includes('pbkdf2'), 'anyone can see that a backup exists and its hint, never a hash');
  const Bk = await login(BK);
  ok(Bk.status === 200 && Bk.method === 'backup', 'the backup password signs in too');
  ok((await post('/api/account/backup', { current: BK, remove: true }, Bk)).status === 400, 'a backup sign-in cannot remove the backup password');
  ok((await post('/api/account/password', { current: PW, next: NEWPW }, Bk)).status === 403, 'a backup sign-in re-confirms with the backup password, not the old organiser password');
  const ch = await post('/api/account/password', { current: BK, next: NEWPW }, Bk); const chj = await ch.json();
  if (ch.status === 200) current = NEWPW;
  ok(ch.status === 200 && cookieOf(ch) && chj.csrf && chj.method === 'password', 'with the backup password, the organiser sets a new password and stays signed in on that device');
  ok((await call('/api/account', { cookie: A.cookie })).status === 401, 'every other session ended when the password changed');
  ok((await login(PW)).status === 401, 'the old organiser password no longer works');
  const C = await login(NEWPW); ok(C.status === 200 && C.method === 'password', 'the new organiser password works');
  ok((await post('/api/account/password', { current: NEWPW, next: BK }, C)).status === 400, 'the organiser password must differ from the backup password');
  ok((await post('/api/account/password', { current: NEWPW, next: 'short' }, C)).status === 400, 'a new organiser password needs at least 10 characters');
  const back = await post('/api/account/password', { current: NEWPW, next: PW }, C); const backj = await back.json();
  if (back.status === 200) current = PW;
  const D = { cookie: cookieOf(back), csrf: backj.csrf };
  ok(back.status === 200 && (await login(PW)).status === 200, 'the password can be changed again (back to the test password)');

  // ---- wrong tries and lockouts
  const wrong = 'not-it-' + Math.random().toString(36).slice(2, 7);
  ok((await login(wrong)).status === 401, 'a wrong password is refused');
  const lockIp = ipn(), codes = [];
  for (let i = 0; i < 8; i++) codes.push((await login('wrong ' + i, lockIp)).status);
  ok(codes[7] === 429 && (await login(BK, lockIp)).status === 429, 'eight wrong tries lock that network out, for the backup password too');
  acc = await account(D);
  const kinds = acc.events.map((e) => e.kind), details = acc.events.map((e) => e.detail).join(' | ');
  ok(acc.summary.failsToday >= 9 && !details.includes(wrong) && !details.includes(lockIp), `wrong tries are counted (${acc.summary.failsToday} today) without the tried password or the network address`);
  ok(kinds.includes('backup') && acc.events.filter((e) => e.kind === 'password').length >= 2 && /backup password/.test(details) && acc.summary.passwordChanges >= 2, 'the log has the backup being set and both password changes, one "using the backup password"');
  ok(acc.visits.some((v) => v.method === 'backup') && acc.summary.withBackup >= 1 && acc.days[0].sessions >= 4, `sign-ins with the backup password are marked; today: ${acc.days[0].sessions} sign-ins, ${acc.days[0].minutes} min`);
  ok(acc.password.source === 'dashboard' && acc.backup.set && acc.backup.hint.startsWith('B'), 'the page says the password was changed here, and when the backup was set');

  // ---- site switches
  const st0 = await (await call('/api/status')).json();
  ok(st0.maintenance === false && Array.isArray(st0.off), 'anyone can read the site switches');
  ok((await call('/api/settings', { method: 'POST', body: { maintenance: true } })).status === 401 && (await call('/api/settings', { method: 'POST', body: { maintenance: true }, cookie: D.cookie })).status === 403, 'only the signed-in organiser (with the session check token) can change them');
  const set = await (await post('/api/settings', { maintenance: true, msg: 'Back at 6 pm', off: ['tank', 'nonsense'] }, D)).json();
  ok(set.ok && set.settings.maintenance && set.settings.off.join() === 'tank' && set.settings.msg === 'Back at 6 pm', 'maintenance mode on with a message; unknown games are ignored');
  await new Promise((r) => setTimeout(r, 5500));   // each Worker instance keeps the switches for up to 5 s
  const g = await sock(code());
  ok(g.first && g.first.op === 'paused' && g.first.why === 'maintenance' && g.first.msg === 'Back at 6 pm', 'during maintenance a guest opening a room is told why, and the socket closes');
  const o = await sock(code(), { cookie: D.cookie });
  ok(o.first && o.first.op === 'welcome' && o.first.host === true, 'the organiser still gets into rooms');
  ok(await lobby() === 503, 'lobby chat is closed to guests');
  const dr = await call('/api/daily/start', { method: 'POST', body: { pid: 'pAcct123', pk: 'k'.repeat(32), name: 'Asha' } });
  ok(dr.status === 503 && (await dr.json()).paused === true, 'the Daily Challenge cannot be started');
  ok((await call('/api/feedback', { method: 'POST', body: { kind: 'problem', topic: 'site', text: 'Is the site down for long?', ms: 5000 } })).status === 200, 'the Help form still works during maintenance');
  await post('/api/settings', { maintenance: false, off: ['daily'] }, D); await new Promise((r) => setTimeout(r, 5500));
  const g2 = await sock(code());
  ok(g2.first && g2.first.op === 'welcome', 'maintenance off: guests get into rooms again');
  const dr2 = await call('/api/daily/start', { method: 'POST', body: { pid: 'pAcct123', pk: 'k'.repeat(32), name: 'Asha' } });
  ok(dr2.status === 503 && /paused/.test((await dr2.json()).error), 'a paused Daily Challenge cannot be started');
  acc = await account(D);
  ok(acc.events.some((e) => e.kind === 'settings' && /Maintenance mode on/.test(e.detail)) && acc.events.some((e) => e.kind === 'room'), 'switch changes and rooms opened appear in the account log');

  // ---- remove the backup password
  ok((await post('/api/account/backup', { current: PW, remove: true }, D)).status === 200, 'the organiser removes the backup password');
  const h2 = await (await call('/api/hint')).json();
  ok(h2.backup === false && h2.hint === null && (await login(BK)).status === 401, 'no backup, no hint, and the old backup password no longer signs in');
} finally {
  // put everything back for the other suites: the test password, no backup, every switch off
  let S = await login(PW);
  if (S.status !== 200 && current !== PW) { const X = await login(current); if (X.status === 200) { const r = await post('/api/account/password', { current, next: PW }, X); const j = await r.json().catch(() => ({})); S = { status: r.status, cookie: cookieOf(r), csrf: j.csrf }; } }
  if (S.status === 200) { await post('/api/settings', { maintenance: false, off: [] }, S); await post('/api/account/backup', { current: PW, remove: true }, S); }
  console.log(S.status === 200 ? 'restored: test password, no backup, switches off' : 'COULD NOT RESTORE the test password');
  if (S.status !== 200) fails++;
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
