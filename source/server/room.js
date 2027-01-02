// Raxy-Gaming.PK: one Durable Object per room code. It is the referee:
//  • only the signed-in organiser's sockets may publish the game script, organiser events and the answer key
//  • every player socket proves its player id with a private key (no login), then may speak only as that player
//  • every message is checked against a schema; the server stamps the time, the sender and the dice
//  • the server keeps the official event log, hides trivia answers until each question ends, skips idle turns,
//    knows who is online, and closes sockets that go silent
import { DurableObject } from 'cloudflare:workers';
import { compute, timeline } from '../src/core.js';
import { ludo, snakes, dash, devil, tank, turbo, autoSkip, GAME_TYPES, DASH_TYPES, DEVIL_TYPES, TANK_TYPES, TURBO_TYPES } from '../src/boards.js';
import { cleanPlayerMsg, cleanHostEvent, cleanScript, validPid, validKey, LOGGED } from './schema.js';
import { sha256, json } from './security.js';
import { crowdOpen, crowdOptions, isPlayer } from '../src/crowd.js';
import { implausible } from '../src/plausible.js';
import { roomGame } from './account.js';

const TRIVIA_TYPES = new Set(['join', 'team', 'ans', 'ready', 'spec', 'pair', 'pairOk', 'pairNo', 'crowd']);
const KIND_TYPES = { trivia: TRIVIA_TYPES, ludo: new Set(GAME_TYPES), snakes: new Set(GAME_TYPES), dash: new Set(DASH_TYPES), devil: new Set(DEVIL_TYPES), tank: new Set(TANK_TYPES), turbo: new Set(TURBO_TYPES) };
const MAX_SOCKETS = 150, MAX_PER_IP = 80, MAX_MSG = 16 * 1024, MAX_EVENTS = 30000;
const IDLE_MS = 75000, SWEEP_MS = 30000, RATE = 40, BURST = 120;

// An unbiased die from the platform's secure random source.
function die() { const a = new Uint32Array(1); for (;;) { crypto.getRandomValues(a); if (a[0] < 4294967292) return 1 + (a[0] % 6); } }

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.loaded = false; this.buckets = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // keep-alives never wake the room
  }
  async load() {
    if (this.loaded) return;
    const st = this.ctx.storage;
    this.code = (await st.get('code')) || null;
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
    const k = this.kind(), lg = this.log(), now = this.now();
    if (k === 'board') return null;
    if (k === 'ludo') return ludo(this.script, lg, now);
    if (k === 'snakes') return snakes(this.script, lg, now);
    if (k === 'dash') return dash(this.script, lg, now);
    if (k === 'devil') return devil(this.script, lg, now);
    if (k === 'tank') return tank(this.script, lg, now);
    if (k === 'turbo') return turbo(this.script, lg, now);
    return compute({ ...this.script, key: this.revealed[this.script.gid] || {} }, lg, now);
  }

  // ---- sockets
  sockets() { return this.ctx.getWebSockets(); }
  att(ws) { return ws.deserializeAttachment() || {}; }
  send(ws, topic, msg) { try { ws.send(JSON.stringify({ op: 'msg', topic, msg, st: this.now() })); } catch { /* gone */ } }
  sendOp(ws, o) { try { ws.send(JSON.stringify({ ...o, st: this.now() })); } catch { /* gone */ } }
  broadcast(topic, msg, except) { for (const ws of this.sockets()) if (ws !== except) this.send(ws, topic, msg); }
  presence(gone) {
    const pids = new Set(); let host = false;
    for (const ws of this.sockets()) { if (ws === gone || ws.readyState > 1) continue; const a = this.att(ws); if (a.host) host = true; if (a.pid) pids.add(a.pid); }
    return { pids: [...pids], host };
  }
  online(pid) { return this.presence().pids.includes(pid); }
  sharePresence(gone) { this.broadcast('p', { id: 'p' + this.now() + Math.random().toString(36).slice(2, 6), ...this.presence(gone) }, gone); }
  snapshot() {
    const gid = this.script && this.script.gid;
    return { id: 'srv' + this.now(), script: this.g, wraps: this.wraps.filter((w) => !gid || w.gid === gid), events: this.events.filter((e) => !gid || !e.gid || e.gid === gid), keys: (gid && this.revealed[gid]) || {}, at: this.now() };
  }

  async fetch(req) {
    await this.load();
    const url = new URL(req.url), code = url.searchParams.get('code');
    if (code && !this.code) { this.code = code; await this.ctx.storage.put('code', code); }
    if (req.headers.get('upgrade') !== 'websocket') return json({ room: this.script ? this.script.room : null, kind: this.kind() });
    const host = req.headers.get('x-raxy-host') === '1', ip = req.headers.get('x-raxy-ip') || 'local';
    if (!host) {   // site switches (set by the organiser, passed in by the Worker): maintenance mode, or this room's game paused
      const maint = req.headers.get('x-raxy-maint'), game = roomGame(this.script), off = (req.headers.get('x-raxy-off') || '').split(',');
      if (maint || (game && off.includes(game))) {
        let msg = ''; try { msg = maint && maint !== '1' ? decodeURIComponent(maint).slice(0, 200) : ''; } catch { /* plain */ }
        const once = new WebSocketPair(); once[1].accept();
        once[1].send(JSON.stringify({ op: 'paused', why: maint ? 'maintenance' : 'paused', game, msg }));
        once[1].close(4403, 'paused');
        return new Response(null, { status: 101, webSocket: once[0] });
      }
    }
    const all = this.sockets();
    if (all.length >= MAX_SOCKETS) return json({ error: 'This room is full.' }, 503);
    if (!host && all.filter((w) => this.att(w).ip === ip).length >= MAX_PER_IP) return json({ error: 'Too many connections from your network.' }, 429);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ host, ip, pid: null, last: this.now() });
    this.sendOp(pair[1], { op: 'welcome', host });
    if (this.g) this.send(pair[1], 'g', this.g);
    this.send(pair[1], 'x', this.snapshot());
    this.send(pair[1], 'p', { id: 'p0', ...this.presence() });
    if (host) this.sharePresence();
    await this.armSweep();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  limited(ws) {   // token bucket per socket: ~40 messages a second, bursts up to 120
    const now = this.now(), b = this.buckets.get(ws) || { t: now, n: 0 };
    b.n = Math.max(0, b.n - ((now - b.t) / 1000) * RATE); b.t = now; b.n++; this.buckets.set(ws, b);
    return b.n > BURST;
  }

  async webSocketMessage(ws, raw) {
    await this.load();
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    if (this.limited(ws)) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const att = this.att(ws);
    if (this.now() - (att.last || 0) > 20000) { att.last = this.now(); ws.serializeAttachment(att); }

    // a player proves who they are: a public id plus a private key only their device knows
    if (m.op === 'hello') {
      if (!validPid(m.pid) || !validKey(m.pk)) return this.sendOp(ws, { op: 'hello', ok: false, error: 'bad id' });
      if (att.pid && att.pid !== m.pid) return this.sendOp(ws, { op: 'hello', ok: false, error: 'already bound' });
      const want = await this.ctx.storage.get('pk:' + m.pid), have = await sha256(m.pk);
      if (want && want !== have) return this.sendOp(ws, { op: 'hello', ok: false, error: 'This player id belongs to another device.' });
      if (!want) await this.ctx.storage.put('pk:' + m.pid, have);
      att.pid = m.pid; ws.serializeAttachment(att);
      this.sendOp(ws, { op: 'hello', ok: true, pid: m.pid });
      this.sharePresence(); return;
    }
    if (m.op === 'key') {   // trivia answers: organiser only; kept here until each question ends
      if (!att.host || typeof m.gid !== 'string' || !m.key || typeof m.key !== 'object' || JSON.stringify(m.key).length > 60000) return;
      this.keys[m.gid] = m.key; await this.ctx.storage.put('keys', this.keys); await this.schedule(); return;
    }
    if (m.op !== 'pub') return;
    const topic = m.topic, msg = m.msg;

    if (topic === 'g') {   // the game script: organiser only
      if (!att.host) return;
      if (msg == null) return;                                     // a blank can't wipe a room; closing is an explicit notice
      const room = this.code || (this.script && this.script.room);
      const sc = msg && msg.body ? (safeBoard(msg.body, room) ? cleanBoard(msg.body, room) : cleanScript(msg.body, room)) : null;
      if (!sc) return;
      const oldGid = this.script && this.script.gid;
      this.g = { id: String(msg.id || 'g' + this.now()).slice(0, 48), body: JSON.stringify(sc) };
      await this.ctx.storage.put('g', this.g); this.parse();
      if (sc.closed) { this.broadcast('g', this.g); return; }
      if (this.script && this.script.gid !== oldGid) await this.newGame();
      this.broadcast('g', this.g); await this.schedule(); return;
    }
    if (topic === 'e') {   // organiser events
      if (!att.host || !msg || msg.t !== 'ev' || typeof msg.body !== 'string' || msg.body.length > 80000) return;
      const id = String(msg.id || ''); if (!/^[A-Za-z0-9_-]{4,48}$/.test(id) || this.wraps.some((w) => w.id === id)) return;
      const ev = cleanHostEvent(msg.body, this.now()); if (!ev) return;
      const w = { id, t: 'ev', body: JSON.stringify(ev), sig: null, gid: ev.gid };
      this.wraps.push(w); await this.ctx.storage.put('w:' + id, w);
      this.broadcast('e', w);
      await this.checkAllIn();                                     // e.g. removing the last player who hadn't answered ends the question
      await this.schedule(); return;
    }
    if (topic === 'a') {   // players
      if (this.kind() === 'board') return;
      if (!att.host && !att.pid) return;                           // must say hello first
      if (att.host && !att.pid && msg && validPid(msg.pid)) { att.pid = msg.pid; ws.serializeAttachment(att); }   // the organiser's own player id (voice, chat)
      const e = cleanPlayerMsg(msg, { pid: att.pid, host: att.host, now: this.now(), die });
      if (!e) return;
      if (e.t === 'hb') return;                                    // presence comes from the connection itself
      if (e.t === 'dc') { for (const s of this.sockets()) if (this.att(s).pid === e.to) this.send(s, 'a', e); return; }   // link set-up goes to its one recipient
      if (e.t === 'rtc' && e.to && e.to !== '*') { for (const s of this.sockets()) if (this.att(s).pid === e.to) this.send(s, 'a', e); return; }   // voice set-up goes to its one recipient
      if (LOGGED.has(e.t)) {
        const types = KIND_TYPES[this.kind()] || new Set();
        if (!types.has(e.t) || e.t === 'skip') return;             // skips are the server's job
        if (e.t === 'fin' || e.t === 'lap') {                      // results phones report: can't beat the physics or the clock
          const why = implausible(this.kind(), this.view(), this.script, e);
          if (why) { console.log('refused', e.t, e.pid, why); this.sendOp(ws, { op: 'refused', t: e.t, why }); return; }
        }
        if (e.t === 'crowd') {                                     // Crowd Mode: spectators only, before the window closes, a real option
          const S = this.view();
          if (att.host || !S || isPlayer(S, att.pid) || !crowdOpen(S, this.now()) || !crowdOptions(S).some((o) => o.id === e.pick)) return;
          if (this.events.filter((x) => x.t === 'crowd' && x.pid === att.pid && x.gid === e.gid).length >= 10) return;   // ten changes of mind per game is plenty
        }
        if (!(await this.addEvent(e))) return;
        this.broadcast('a', e);
        if (e.t === 'ans') await this.checkAllIn();
        await this.schedule(); return;
      }
      this.broadcast('a', e, e.t === 'chat' || e.t === 'react' ? null : ws);   // movement and shots: everyone else
    }
  }
  async webSocketClose(ws) { this.buckets.delete(ws); try { ws.close(1000, 'bye'); } catch { /* closed */ } this.sharePresence(ws); }
  async webSocketError(ws) { this.buckets.delete(ws); this.sharePresence(ws); }

  async addEvent(e) {
    if (!e || !e.id || this.events.some((x) => x.id === e.id)) return false;
    if (this.events.length >= MAX_EVENTS) return false;
    this.events.push(e); await this.ctx.storage.put('ev:' + String(++this.seq).padStart(8, '0'), e); await this.ctx.storage.put('seq', this.seq);
    return true;
  }
  async newGame() {
    const st = this.ctx.storage, gid = this.script && this.script.gid;
    for (const [k, v] of await st.list({ prefix: 'ev:' })) if (v.gid && v.gid !== gid) await st.delete(k);
    for (const [k, v] of await st.list({ prefix: 'w:' })) if (v.gid !== gid) await st.delete(k);
    this.events = this.events.filter((e) => !e.gid || e.gid === gid); this.wraps = this.wraps.filter((w) => w.gid === gid);
  }
  async checkAllIn() {
    const S = this.view(); if (!S || S.phase !== 'question' || !S.q) return;
    const pres = new Set(this.presence().pids);
    const playing = Object.entries(S.players).filter(([id, p]) => p.team && !p.placeholder && !p.spect && pres.has(id));
    if (!playing.length || !playing.every(([id]) => S.answered[id])) return;
    const e = { id: 'allin-' + S.segId + '-srv', t: 'adv', seg: S.segId, at: this.now(), gid: S.gid, ref: 1 };
    if (await this.addEvent(e)) { this.broadcast('e', e); await this.reveal(); }
  }
  async reveal() {   // publish the answer of every question whose time is up
    if (this.kind() !== 'trivia' || !this.script) return;
    const gid = this.script.gid, key = this.keys[gid]; if (!key) return;
    const tl = timeline(this.script, this.log()); if (!tl) return;
    const rev = this.revealed[gid] || {}; let changed = false;
    for (const s of tl.segs) if (s.k === 'q' && s.end <= this.now() + 50) { const id = this.script.qs[s.i].id; if (!rev[id] && key[id]) { rev[id] = key[id]; changed = true; this.broadcast('k', { id: 'k-' + id, gid, qid: id, key: key[id] }); } }
    if (changed) { this.revealed[gid] = rev; await this.ctx.storage.put('revealed', this.revealed); }
  }
  // the next moment the referee must act: a question ending, an idle turn, or the silent-socket sweep
  async schedule() {
    let next = null; const S = this.view();
    if (S && this.kind() === 'trivia') { const tl = timeline(this.script, this.log()); if (tl) for (const s of tl.segs) if (s.k === 'q' && s.end > this.now()) { next = s.end; break; } }
    else if (S && S.deadline) next = S.deadline + 500;
    if (this.sockets().length) next = Math.min(next || Infinity, this.now() + SWEEP_MS);
    if (next && Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
  }
  async armSweep() { const cur = await this.ctx.storage.getAlarm(); if (!cur || cur > this.now() + SWEEP_MS) await this.ctx.storage.setAlarm(this.now() + SWEEP_MS); }
  sweep() {   // close sockets that sent nothing (not even a keep-alive) for 75 seconds
    let gone = false;
    for (const ws of this.sockets()) {
      const a = this.att(ws), pinged = this.ctx.getWebSocketAutoResponseTimestamp ? this.ctx.getWebSocketAutoResponseTimestamp(ws) : null;
      const last = Math.max(a.last || 0, pinged ? pinged.getTime() : 0);
      if (this.now() - last > IDLE_MS) { try { ws.close(4000, 'idle'); } catch { /* closed */ } gone = ws; }
    }
    if (gone) this.sharePresence(gone);
  }
  async alarm() {
    await this.load();
    this.sweep();
    if (this.kind() === 'trivia') await this.reveal();
    else { const S = this.view(); const e = S && autoSkip(S, { now: () => this.now(), pid: 'server' }); if (e && (await this.addEvent(e))) this.broadcast('a', e); }
    await this.schedule();
  }
}

// The home-page announcement board lives in its own room: bounded posts, organiser only.
function safeBoard(body, room) { try { const b = JSON.parse(body); return b && b.kind === 'mct-board' && b.room === room; } catch { return false; } }
function cleanBoard(body, room) {
  if (typeof body !== 'string' || body.length > 40000) return null;
  let b; try { b = JSON.parse(body); } catch { return null; }
  if (!b || b.kind !== 'mct-board' || b.room !== room) return null;
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  const posts = (Array.isArray(b.posts) ? b.posts : []).slice(0, 20).map((p) => ({ id: clip(p && p.id, 16), at: Number(p && p.at) || 0, text: clip(p && p.text, 200), code: p && p.code ? clip(p.code, 12) : null, game: p && p.game ? clip(p.game, 24) : null }));
  return { kind: 'mct-board', room, at: Number(b.at) || Date.now(), posts };
}
