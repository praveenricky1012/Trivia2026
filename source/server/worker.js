// Raxy-Gaming.PK: one Cloudflare Worker for the whole platform.
//  • Static files (the site) are served by Cloudflare straight from the assets folder, with headers from _headers.
//  • /api/*  organiser login, logout, session check, question history and the question bank (organiser only)
//  • /ws/room/CODE  a game socket, handed to that room's Durable Object
//  • /ws/lobby  the live lobby chat (one Durable Object, organiser moderation)
//  • /api/feedback  the Help page's messages: anyone can send one, only the organiser reads the inbox
// Only this site may call the API or open sockets (Origin check). The organiser is recognised by an HttpOnly
// session cookie; organiser-changing requests also need the CSRF token from the session.
import { Auth } from './auth.js';
import { Room } from './room.js';
import { Lobby } from './lobby.js';
import { Daily } from './daily.js';
import { Inbox } from './inbox.js';
import { deviceOf } from './account.js';
import { fetchFresh } from './refresh.js';
import { json, originOk, readCookie, sessionCookie, clearCookie, clientIp, SECURITY_HEADERS } from './security.js';
import DEMO_BANK from '../data/demo_bank.json';

// the practice demo's questions are public, so real games never use them
const DEMO_IDS = new Set(DEMO_BANK.questions.map((q) => q.id));

export { Auth, Room, Lobby, Daily, Inbox };

const CODE = /^[A-Z0-9][A-Z0-9-]{2,10}[A-Z0-9]$/;
const auth = (env) => env.AUTH.get(env.AUTH.idFromName('organiser'));
const MAX_BODY = 512 * 1024;   // a question file of a few hundred questions

// site switches (maintenance mode, games paused for players), kept a few seconds in this Worker instance
let STATUS = { at: 0, v: null };
async function siteStatus(env, fresh = false) {
  if (!fresh && STATUS.v && Date.now() - STATUS.at < 5000) return STATUS.v;
  STATUS = { at: Date.now(), v: await auth(env).settings() }; return STATUS.v;
}
const str = (v, n = 256) => (typeof v === 'string' && v.length <= n ? v : '');

// the help and feedback inbox: the Worker builds every request to it, so its x-raxy-* headers can't come from outside
async function inbox(env, path, method, bodyText, headers) {
  const r = await env.INBOX.get(env.INBOX.idFromName('inbox')).fetch(new Request('https://inbox' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: bodyText }));
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS, ...(r.headers.get('retry-after') ? { 'retry-after': r.headers.get('retry-after') } : {}) } });
}

async function body(req) {
  const len = Number(req.headers.get('content-length') || 0); if (len > MAX_BODY) return null;
  const text = await req.text(); if (text.length > MAX_BODY) return null;
  try { const v = JSON.parse(text || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

async function api(req, env, url) {
  const path = url.pathname, method = req.method;
  if (method === 'OPTIONS') return json({ error: 'not allowed' }, 405);        // no cross-site calls, so no CORS pre-flight
  if (!originOk(req, env)) return json({ error: 'This request did not come from this site.' }, 403);
  const token = readCookie(req);

  if (path === '/api/login' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const r = await auth(env).login(clientIp(req), typeof b.password === 'string' ? b.password : '', deviceOf(req.headers.get('user-agent')));
    if (!r.ok) return json({ error: r.error }, r.status, r.retryAfter ? { 'retry-after': String(r.retryAfter) } : {});
    return json({ ok: true, csrf: r.csrf, expiresIn: r.expiresIn, method: r.method }, 200, { 'set-cookie': sessionCookie(r.token, r.expiresIn) });
  }
  if (path === '/api/health' && method === 'GET') return json({ ok: true, questions: await auth(env).bankCount() });   // a count only: no question text
  if (path === '/api/session' && method === 'GET') {
    const s = await auth(env).check(token);
    if (!s.ok) return json({ ok: false }, 200, token ? { 'set-cookie': clearCookie() } : {});
    return json({ ok: true, csrf: s.csrf, expiresIn: s.expiresIn, method: s.method }, 200, s.renewed ? { 'set-cookie': sessionCookie(token, s.expiresIn) } : {});
  }
  if (path === '/api/hint' && method === 'GET') return json(await auth(env).hint());   // the organiser's own hint for the backup password (never a hash)
  if (path === '/api/status' && method === 'GET') { const st = await siteStatus(env); return json({ maintenance: st.maintenance, msg: st.msg, off: st.off }); }
  if (path === '/api/logout' && method === 'POST') {
    const s = await auth(env).check(token, req.headers.get('x-csrf-token') || '');
    if (s.ok) await auth(env).logout(token);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }
  // Daily Challenge: guests, no login (the Daily object checks each player's device key)
  if (path.startsWith('/api/daily')) {
    const sub = path.slice('/api/daily'.length) || '/info';
    if (!['/info', '/start', '/answer', '/next'].includes(sub) || (sub === '/info') !== (method === 'GET')) return json({ error: 'not found' }, 404);
    if (method === 'POST') { const st = await siteStatus(env); if (st.maintenance || st.off.includes('daily')) return json({ error: st.maintenance ? 'The site is under maintenance. Please try again later.' : 'The Daily Challenge is paused right now. Please try again later.', paused: true }, 503); }
    const headers = { 'x-raxy-ip': clientIp(req), 'content-type': 'application/json' };
    let bodyText;
    if (method === 'POST') { const b = await body(req); if (!b) return json({ error: 'bad request' }, 400); bodyText = JSON.stringify({ pid: b.pid, pk: b.pk, name: b.name, i: b.i, a: b.a }); if (bodyText.length > 2000) return json({ error: 'too big' }, 413); }
    const stub = env.DAILY.get(env.DAILY.idFromName('daily'));
    const r = await stub.fetch(new Request('https://daily' + sub + (sub === '/info' ? '?pid=' + encodeURIComponent(url.searchParams.get('pid') || '') : ''), { method, headers, body: bodyText }));
    return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS } });
  }
  // Help page: anyone may send a message (the Inbox object checks, limits and stores it); reading is organiser only, below
  if (path === '/api/feedback' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const bodyText = JSON.stringify({ kind: b.kind, topic: b.topic, text: b.text, contact: b.contact, room: b.room, device: b.device, hp: b.hp, ms: b.ms });
    if (bodyText.length > 6000) return json({ error: 'Write up to 1000 characters.' }, 413);
    return inbox(env, '/send', 'POST', bodyText, { 'x-raxy-ip': clientIp(req) });
  }
  // everything below: organiser only
  const csrf = method === 'GET' ? undefined : req.headers.get('x-csrf-token') || '';
  const s = await auth(env).check(token, csrf);
  if (!s.ok) return json({ error: s.csrfBad ? 'Your session check failed. Reload the page.' : 'Organiser login needed.' }, s.csrfBad ? 403 : 401);
  if (path === '/api/fetchq' && method === 'GET') {   // "Fetch new questions online": two known trivia sites only, never an open proxy
    const u = url.searchParams.get('u') || '';
    if (!/^https:\/\/(opentdb\.com\/api\.php|the-trivia-api\.com\/v2\/questions)\?[A-Za-z0-9=&_.,%-]{0,400}$/.test(u)) return json({ error: 'not allowed' }, 400);
    const r = await fetch(u, { headers: { accept: 'application/json' }, cf: { cacheTtl: 0 } }).catch(() => null);
    if (!r || !r.ok) return json({ error: 'the trivia site did not answer' }, 502);
    const text = await r.text(); if (text.length > 300000) return json({ error: 'too big' }, 502);
    try { return json(JSON.parse(text)); } catch { return json({ error: 'bad answer from the trivia site' }, 502); }
  }
  if (path === '/api/qbank' && method === 'GET') {   // the bank comes from Cloudflare storage
    const qs = (await auth(env).bankQuestions()).filter((q) => !DEMO_IDS.has(q.id));
    return json({ version: 4, questions: qs, refreshed: await auth(env).lastRefresh() }, 200, { 'cache-control': 'private, no-store' });
  }
  if (path === '/api/qbank/import' && method === 'POST') {
    const b = await body(req); if (!b || !Array.isArray(b.questions)) return json({ error: 'Send a list of questions.' }, 400);
    const r = await auth(env).importQuestions(b.questions, [...DEMO_IDS]);
    await auth(env).note(token, 'bank', `Added ${r.added} questions from a file`);
    return json(r);
  }
  // the organiser's account: passwords, backup password and hint, the sign-in and activity log
  if (path === '/api/account' && method === 'GET') return json(await auth(env).account(token), 200, { 'cache-control': 'private, no-store' });
  if (path === '/api/account/password' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const r = await auth(env).changePassword(token, clientIp(req), str(b.current), str(b.next, 200), deviceOf(req.headers.get('user-agent')));
    if (!r.ok) return json({ error: r.error }, r.status);
    return json({ ok: true, csrf: r.csrf, expiresIn: r.expiresIn, method: r.method }, 200, { 'set-cookie': sessionCookie(r.token, r.expiresIn) });
  }
  if (path === '/api/account/backup' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const r = await auth(env).setBackup(token, clientIp(req), str(b.current), str(b.next, 200), str(b.hint, 400), b.remove === true);
    return json(r.ok ? { ok: true, warning: r.warning || '' } : { error: r.error }, r.ok ? 200 : r.status);
  }
  // site switches: maintenance mode and games paused for players
  if (path === '/api/settings' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const r = await auth(env).setSettings(token, b); await siteStatus(env, true);
    return json(r);
  }
  if (path === '/api/bank' && method === 'GET') return json(await auth(env).bankGet());
  if (path === '/api/feedback' && method === 'GET') return inbox(env, '/list?status=' + encodeURIComponent(url.searchParams.get('status') || 'new'), 'GET', undefined, { 'x-raxy-host': '1' });
  if ((path === '/api/feedback/mark' || path === '/api/feedback/delete') && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400);
    const r = await inbox(env, path.slice('/api/feedback'.length), 'POST', JSON.stringify({ id: b.id, status: b.status }), { 'x-raxy-host': '1' });
    if (r.ok) await auth(env).note(token, 'inbox', path.endsWith('delete') ? 'Deleted a Help message' : b.status === 'done' ? 'Marked a Help message done' : 'Moved a Help message back to New');
    return r;
  }
  if (path === '/api/bank' && method === 'POST') {
    const b = await body(req); if (!b) return json({ error: 'bad request' }, 400); const r = await auth(env).bankOp(b);
    if (r.ok && b.op !== 'played' && b.op !== 'unplayed') await auth(env).note(token, 'bank', 'Question bank: ' + String(b.op).slice(0, 20));
    return json(r, r.ok ? 200 : 400);
  }
  return json({ error: 'not found' }, 404);
}

async function socket(req, env, code, lobby = false) {
  if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'expected a WebSocket' }, 426);
  if (!originOk(req, env)) return json({ error: 'This connection did not come from this site.' }, 403);
  const token = readCookie(req), s = await auth(env).check(token), st = await siteStatus(env);
  const headers = new Headers(req.headers);
  for (const k of [...headers.keys()]) if (k.startsWith('x-raxy-')) headers.delete(k);   // never trust these from outside
  headers.set('x-raxy-host', s.ok ? '1' : '0'); headers.set('x-raxy-ip', clientIp(req));
  // site switches, for guests only (the organiser always gets in): maintenance closes rooms and lobby chat; a paused game closes its rooms
  if (!s.ok && st.maintenance) headers.set('x-raxy-maint', encodeURIComponent(st.msg || '') || '1');
  if (st.off.length) headers.set('x-raxy-off', st.off.join(','));
  if (lobby) {
    if (!s.ok && st.maintenance) return json({ error: 'The site is under maintenance.' }, 503);
    return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(new Request('https://lobby/ws', { headers }));
  }
  if (s.ok && code !== 'MCT-BOARD') await auth(env).note(token, 'room', 'Room ' + code, true);   // the announcement board is not a room
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  return stub.fetch(new Request(`https://room/ws?code=${encodeURIComponent(code)}`, { headers }));
}

// Every night at midnight India time: fresh, never-repeated questions for the Daily Challenge and the organiser's bank
export async function nightly(env) {
  const { questions, errors } = await fetchFresh(env);
  const daily = env.DAILY.get(env.DAILY.idFromName('daily'));
  const d = await (await daily.fetch(new Request('https://daily/prepare', { method: 'POST', headers: { 'x-raxy-internal': 'nightly', 'content-type': 'application/json' }, body: JSON.stringify({ questions: questions.filter((q) => q.format === 'mc') }) }))).json();
  const r = await auth(env).refreshBank(questions, [...DEMO_IDS], d.seen || [], errors);
  console.log('nightly refresh', JSON.stringify({ daily: { day: d.day, count: d.count, source: d.source }, bank: r }));
  return { daily: d.day, bank: r };
}

export default {
  async scheduled(controller, env, ctx) { ctx.waitUntil(nightly(env)); },
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, env, url);
      const m = url.pathname.match(/^\/ws\/room\/([A-Z0-9-]{4,12})$/);
      if (m && CODE.test(m[1])) return await socket(req, env, m[1]);
      if (url.pathname === '/ws/lobby') return await socket(req, env, null, true);
      if (url.pathname.startsWith('/ws/')) return json({ error: 'not found' }, 404);
      // anything else is a static file; Cloudflare serves those before the Worker runs, so this is a miss
      if (env.ASSETS) { const r = await env.ASSETS.fetch(req); const out = new Response(r.body, r); for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v); return out; }
      return json({ error: 'not found' }, 404);
    } catch (err) {
      console.error('request failed', url.pathname, err && err.message);
      return json({ error: 'Something went wrong on the server.' }, 500);
    }
  },
};
