// M&C Trivia backend (Option A): a Cloudflare Worker with Durable Objects.
//  • Room: one always-on object per game room. It relays messages, keeps the event log, stamps answer times,
//    holds the answer key and reveals each answer only when its question ends, ends a question early once
//    everyone has answered, and skips idle board-game turns. It runs on Cloudflare, so the quiz keeps going
//    even if every browser is closed.
//  • Bank: the organiser's question store (played, deleted-for-good and fetched questions), so a reset really
//    deletes questions and the history follows the organiser to any device.
import { compute, timeline } from '../src/core.js';
import { ludo, snakes, dash, devil, tank, turbo, autoSkip, GAME_TYPES, DASH_TYPES, DEVIL_TYPES, TANK_TYPES, TURBO_TYPES } from '../src/boards.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...CORS } });
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const HOST_EVENTS = new Set(['start', 'end', 'adv', 'add', 'addTeam', 'move', 'kick', 'unkick', 'shuffleTeams', 'shuffleQs', 'spec', 'admit', 'vmute', 'vmuteAll']);
const TRIVIA_TYPES = new Set(['join', 'team', 'ans', 'ready', 'spec', 'pair', 'pairOk', 'pairNo']);
const ONLINE_MS = 13000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const m = url.pathname.match(/^\/room\/([A-Z0-9][A-Z0-9-]{2,10}[A-Z0-9])$/);   // 4 to 12 letters, digits and dashes
    if (m) return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
    if (url.pathname.startsWith('/api/')) return env.BANK.get(env.BANK.idFromName('bank')).fetch(req);
    if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'M&C Trivia backend' });
    return json({ error: 'not found' }, 404);
  },
};

/* ---------------- question store + organiser login ---------------- */
export class Bank {
  constructor(state, env) { this.state = state; this.env = env; }
  async secret() { let s = await this.state.storage.get('secret'); if (!s) { s = hex(crypto.getRandomValues(new Uint8Array(32))); await this.state.storage.put('secret', s); } return s; }
  async sign(exp) { const k = await crypto.subtle.importKey('raw', enc.encode(await this.secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode('host:' + exp))); }
  async valid(token) { const [exp, sig] = String(token || '').split('.'); return !!exp && Number(exp) > Date.now() && sig === (await this.sign(exp)); }
  async getSet(k) { return new Set((await this.state.storage.get(k)) || []); }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/api/login' && req.method === 'POST') {
      // password guessing is slowed down: 8 wrong tries from one address locks it out for 15 minutes
      const ip = req.headers.get('cf-connecting-ip') || 'unknown', now = Date.now(), fails = this.fails ||= new Map();
      const f = fails.get(ip) || { n: 0, until: 0, first: now };
      if (f.until > now) return json({ error: 'too many tries, wait a few minutes' }, 429);
      const { password } = await req.json().catch(() => ({}));
      const want = this.env.ORGANISER_PASSWORD;   // private Cloudflare secret, set by the deploy workflow
      if (!want || !password || (await sha256(String(password).trim())) !== (await sha256(String(want).trim()))) {
        if (now - f.first > 15 * 60000) { f.n = 0; f.first = now; }
        f.n++; if (f.n >= 8) { f.until = now + 15 * 60000; f.n = 0; f.first = now; } fails.set(ip, f);
        if (fails.size > 5000) fails.delete(fails.keys().next().value);
        return json({ error: 'wrong password' }, 401);
      }
      fails.delete(ip);
      const exp = String(Date.now() + 12 * 3600 * 1000); return json({ token: exp + '.' + (await this.sign(exp)) });
    }
    if (url.pathname === '/api/verify' && req.method === 'POST') { const { token } = await req.json().catch(() => ({})); return json({ ok: await this.valid(token) }); }
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    if (!(await this.valid(token))) return json({ error: 'organiser login needed' }, 401);
    const st = this.state.storage;
    if (url.pathname === '/api/bank' && req.method === 'GET') {
      const online = [...((await st.list({ prefix: 'q:' })).values())];
      return json({ played: [...(await this.getSet('played'))], retired: [...(await this.getSet('retired'))], online });
    }
    if (url.pathname === '/api/bank' && req.method === 'POST') {
      const b = await req.json().catch(() => ({})); const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 5000) : [];
      if (b.op === 'played' || b.op === 'unplayed') { const s = await this.getSet('played'); for (const id of ids) b.op === 'played' ? s.add(id) : s.delete(id); await st.put('played', [...s]); return json({ played: s.size }); }
      if (b.op === 'retire') {   // "Reset & load fresh questions": these questions are deleted for good
        const r = await this.getSet('retired'), p = await this.getSet('played');
        for (const id of ids) { r.add(id); p.delete(id); await st.delete('q:' + id); }
        await st.put('retired', [...r]); await st.put('played', [...p]); return json({ retired: r.size });
      }
      if (b.op === 'online') { const r = await this.getSet('retired'); let n = 0; for (const q of (b.questions || []).slice(0, 200)) if (q && q.id && !r.has(q.id)) { await st.put('q:' + q.id, q); n++; } return json({ added: n }); }
      return json({ error: 'unknown op' }, 400);
    }
    return json({ error: 'not found' }, 404);
  }
}

/* ---------------- one live game room ---------------- */
export class Room {
  constructor(state, env) { this.state = state; this.env = env; this.loaded = false; this.seen = new Map(); this.authing = new Map(); }
  async load() {
    if (this.loaded) return;
    const st = this.state.storage;
    this.g = (await st.get('g')) || null; this.keys = (await st.get('keys')) || {}; this.revealed = (await st.get('revealed')) || {};
    this.events = [...(await st.list({ prefix: 'ev:' })).values()]; this.wraps = [...(await st.list({ prefix: 'w:' })).values()];
    this.seq = (await st.get('seq')) || 0;
    this.parse(); this.loaded = true;
  }
  parse() { this.script = null; if (this.g && this.g.body) try { const sc = JSON.parse(this.g.body); this.script = sc && !sc.closed ? sc : null; } catch { /* bad */ } }
  kind() { return this.script ? (this.script.kind === 'mct-board' ? 'board' : ['ludo', 'snakes', 'dash', 'devil', 'tank', 'turbo'].includes(this.script.type) ? this.script.type : 'trivia') : null; }
  now() { return Date.now(); }
  hostEvents() { return this.wraps.map((w) => { try { return { ...JSON.parse(w.body), id: w.id, byHost: true }; } catch { return null; } }).filter(Boolean); }
  log() { return [...this.events, ...this.hostEvents()]; }
  view() {
    if (!this.script) return null;
    const k = this.kind();
    if (k === 'board') return null;                       // the dashboard announcement board: nothing to referee
    if (k === 'ludo') return ludo(this.script, this.log(), this.now());
    if (k === 'snakes') return snakes(this.script, this.log(), this.now());
    if (k === 'dash') return dash(this.script, this.log(), this.now());
    if (k === 'devil') return devil(this.script, this.log(), this.now());
    if (k === 'tank') return tank(this.script, this.log(), this.now());
    if (k === 'turbo') return turbo(this.script, this.log(), this.now());
    return compute({ ...this.script, key: this.revealed[this.script.gid] || {} }, this.log(), this.now());
  }
  send(ws, topic, msg) { try { ws.send(JSON.stringify({ op: 'msg', topic, msg, st: this.now() })); } catch { /* gone */ } }
  broadcast(topic, msg) { for (const ws of this.state.getWebSockets()) this.send(ws, topic, msg); }
  snapshot() {
    const gid = this.script && this.script.gid;
    return { id: 'srv' + Date.now(), script: this.g, wraps: this.wraps.filter((w) => !gid || w.gid === gid), events: this.events.filter((e) => !gid || !e.gid || e.gid === gid), keys: (gid && this.revealed[gid]) || {}, at: this.now() };
  }
  async fetch(req) {
    await this.load();
    if (req.headers.get('upgrade') !== 'websocket') return json({ room: this.script ? this.script.room : null, kind: this.kind() });
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]); pair[1].serializeAttachment({ host: false });
    if (this.g) this.send(pair[1], 'g', this.g);
    this.send(pair[1], 'x', this.snapshot());
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async addEvent(e) {
    if (!e || !e.id || this.events.some((x) => x.id === e.id)) return false;
    if (this.events.length >= 30000) return false;   // a game never needs more: keeps storage safe from floods
    this.events.push(e); await this.state.storage.put('ev:' + String(++this.seq).padStart(8, '0'), e); await this.state.storage.put('seq', this.seq);
    return true;
  }
  async newGame() {   // a new script (new game id): drop the old game's log
    const st = this.state.storage; const gid = this.script && this.script.gid;
    for (const [k, v] of await st.list({ prefix: 'ev:' })) if (v.gid && v.gid !== gid) await st.delete(k);
    for (const [k, v] of await st.list({ prefix: 'w:' })) if (v.gid !== gid) await st.delete(k);
    this.events = this.events.filter((e) => !e.gid || e.gid === gid); this.wraps = this.wraps.filter((w) => w.gid === gid);
  }
  async webSocketMessage(ws, raw) {
    await this.load();
    if (typeof raw !== 'string' || raw.length > 48 * 1024) return;   // nothing in the games is this big (a photo avatar is ~9 KB)
    const now = Date.now(), bucket = (this.buckets ||= new WeakMap()), b = bucket.get(ws) || { t: now, n: 0 };
    b.n = Math.max(0, b.n - ((now - b.t) / 1000) * 60); b.t = now; b.n++; bucket.set(ws, b);
    if (b.n > 150) return;   // more than ~60 messages a second for long: a flood, not a player
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.op === 'auth') {
      const check = (async () => {
        const r = await this.env.BANK.get(this.env.BANK.idFromName('bank')).fetch('https://bank/api/verify', { method: 'POST', body: JSON.stringify({ token: m.token }) });
        const ok = !!(await r.json()).ok; ws.serializeAttachment({ ...(ws.deserializeAttachment() || {}), host: ok });
        ws.send(JSON.stringify({ op: 'auth', ok, st: this.now() }));
      })();
      this.authing.set(ws, check); await check; this.authing.delete(ws); return;
    }
    if (this.authing.has(ws)) await this.authing.get(ws);       // finish checking the organiser login first
    const att = ws.deserializeAttachment() || {};
    if (m.op === 'key') { if (!att.host) return; this.keys[m.gid] = m.key; await this.state.storage.put('keys', this.keys); await this.schedule(); return; }
    if (m.op !== 'pub') return;
    const { topic } = m; let msg = m.msg;
    // one connection speaks for one player: the first player id it uses is the only one it may use afterwards
    if (msg && msg.pid && !att.host) { if (!att.pid) { att.pid = String(msg.pid).slice(0, 40); ws.serializeAttachment(att); } else if (att.pid !== msg.pid) return; }
    if (msg && msg.pid) this.seen.set(msg.pid, this.now());
    if (topic === 'x') return;                              // the server builds snapshots itself
    if (topic === 'g') {
      if (!att.host) return;                                 // only the logged-in organiser may create or host a room
      const oldGid = this.script && this.script.gid;
      this.g = msg; await this.state.storage.put('g', msg); this.parse();
      if (!msg) { this.broadcast('g', null); return; }
      if (this.script && this.script.gid !== oldGid) await this.newGame();
      this.broadcast('g', msg); await this.schedule(); return;
    }
    if (topic === 'e') {
      if (!att.host) return;                                 // organiser-only channel
      if (msg && msg.t === 'ev' && msg.body) { try { const ev = JSON.parse(msg.body); if (HOST_EVENTS.has(ev.t) && !this.wraps.some((w) => w.id === msg.id)) { const w = { ...msg, gid: ev.gid }; this.wraps.push(w); await this.state.storage.put('w:' + msg.id, w); } } catch { /* bad */ } }
      this.broadcast('e', msg); await this.schedule(); return;
    }
    if (topic === 'a' && msg) {
      if (this.kind() === 'board') return;                  // only the organiser writes to the board
      const types = this.kind() === 'trivia' ? TRIVIA_TYPES : this.kind() === 'dash' ? new Set(DASH_TYPES) : this.kind() === 'devil' ? new Set(DEVIL_TYPES) : this.kind() === 'tank' ? new Set(TANK_TYPES) : this.kind() === 'turbo' ? new Set(TURBO_TYPES) : new Set(GAME_TYPES);
      if (msg.byHost) { const { byHost, ...rest } = msg; msg = rest; }   // eslint-disable-line no-unused-vars
      if (msg.t === 'ans') msg = { ...msg, at: this.now() };           // the server's clock decides answer times
      if (types.has(msg.t) && msg.t !== 'skip') await this.addEvent(msg);
      this.broadcast('a', msg);
      if (msg.t === 'ans') await this.checkAllIn();
      await this.schedule(); return;
    }
  }
  async webSocketClose() { /* presence times out by itself */ }
  async webSocketError() { /* ignore */ }
  online(pid) { return this.now() - (this.seen.get(pid) || 0) < ONLINE_MS; }
  async checkAllIn() {
    const S = this.view(); if (!S || S.phase !== 'question' || !S.q) return;
    const playing = Object.entries(S.players).filter(([id, p]) => p.team && !p.placeholder && !p.spect && this.online(id));
    if (!playing.length || !playing.every(([id]) => S.answered[id])) return;
    const e = { id: 'allin-' + S.segId + '-srv', t: 'adv', seg: S.segId, at: this.now(), gid: S.gid, ref: 1 };
    if (await this.addEvent(e)) { this.broadcast('e', e); await this.reveal(); }
  }
  // publish the answer of every question whose time is up
  async reveal() {
    if (this.kind() !== 'trivia' || !this.script) return;
    const gid = this.script.gid, key = this.keys[gid]; if (!key) return;
    const tl = timeline(this.script, this.log()); if (!tl) return;
    const rev = this.revealed[gid] || {}; let changed = false;
    for (const s of tl.segs) if (s.k === 'q' && s.end <= this.now() + 50) { const id = this.script.qs[s.i].id; if (!rev[id] && key[id]) { rev[id] = key[id]; changed = true; this.broadcast('k', { id: 'k-' + id, gid, qid: id, key: key[id] }); } }
    if (changed) { this.revealed[gid] = rev; await this.state.storage.put('revealed', this.revealed); }
  }
  async schedule() {
    const S = this.view(); if (!S) return;
    let next = null;
    if (this.kind() === 'trivia') {
      const tl = timeline(this.script, this.log());
      if (tl) for (const s of tl.segs) if (s.k === 'q' && s.end > this.now()) { next = s.end; break; }
    } else if (S.deadline) next = S.deadline + 500;
    if (next) await this.state.storage.setAlarm(next);
  }
  async alarm() {
    await this.load();
    if (this.kind() === 'trivia') await this.reveal();
    else { const S = this.view(); const e = S && autoSkip(S, { now: () => this.now(), pid: 'server' }); if (e && (await this.addEvent(e))) this.broadcast('a', e); }
    await this.schedule();
  }
}
