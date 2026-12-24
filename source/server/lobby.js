// Raxy-Gaming.PK: the live lobby chat on the home page and the organiser dashboard. One Durable Object.
//  • guests chat with no login: a player id plus a private key only their device knows (same as game rooms)
//  • every line is checked: length, no control or direction-flipping characters, no links, no posing as the organiser
//  • limits: per-socket message rate, slow mode per player, sockets per network, total sockets
//  • the signed-in organiser can delete lines, mute a player (their id and their network) for a while,
//    set slow mode, close or open the chat, and clear it
//  • only the last lines are kept; idle sockets are closed
import { DurableObject } from 'cloudflare:workers';
import { validPid, validKey } from './schema.js';
import { sha256, json } from './security.js';

const MAX_SOCKETS = 400, MAX_PER_IP = 12, MAX_MSG = 2048, KEEP = 100, SEND = 50;
const IDLE_MS = 75000, SWEEP_MS = 30000, RATE = 4, BURST = 12;
const MAX_TEXT = 280, SLOW_DEFAULT = 3, SLOW_MAX = 120, MUTE_MAX_MIN = 24 * 60;
const BAD_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;   // control, zero-width and direction overrides
const LINK = /(https?:|www\.|[a-z0-9-]+\.(?:com|net|org|io|xyz|ru|in|pk|ly|gg|me|co|app|dev|link|site|info|biz|top|click)\b)/i;
const NAME_OK = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]{0,22}[\p{L}\p{N}.]?$/u;
const RESERVED = /\b(organi[sz]er|admin|moderator|host|raxy|system|official)\b/i;

export const cleanText = (s) => (typeof s === 'string' ? s.replace(BAD_CHARS, '').replace(/\s+/g, ' ').trim() : '');
// a guest's display name: 2 to 24 letters or numbers, nothing posing as the organiser
export function checkName(name) {
  const n = cleanText(name);
  if (n.length < 2 || n.length > 24 || !NAME_OK.test(n)) return { error: 'Pick a name of 2 to 24 letters or numbers.' };
  if (RESERVED.test(n)) return { error: 'That name is reserved. Pick another.' };
  return { name: n };
}
export function checkLine(name, text, host) {
  const n = cleanText(name), t = cleanText(text);
  if (!t) return { error: 'Type a message first.' };
  if (t.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT} characters.` };
  if (host) return { name: 'Organiser', text: t };
  if (n.length < 2 || n.length > 24 || !NAME_OK.test(n)) return { error: 'Pick a name of 2 to 24 letters or numbers.' };
  if (RESERVED.test(n)) return { error: 'That name is reserved. Pick another.' };
  if (LINK.test(t)) return { error: "Links aren't allowed in the chat." };
  return { name: n, text: t };
}

export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.buckets = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS msgs (id TEXT PRIMARY KEY, at INTEGER NOT NULL, pid TEXT, iph TEXT, name TEXT NOT NULL, text TEXT NOT NULL, host INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS keys (pid TEXT PRIMARY KEY, pkh TEXT NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS mutes (who TEXT PRIMARY KEY, until INTEGER NOT NULL, pid TEXT, name TEXT)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS posters (pid TEXT PRIMARY KEY, last INTEGER NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS conf (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
  }
  now() { return Date.now(); }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  conf(k, dflt) { const r = this.sql('SELECT v FROM conf WHERE k = ?', k)[0]; return r ? JSON.parse(r.v) : dflt; }
  setConf(k, v) { this.sql('INSERT INTO conf (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  state() { return { open: this.conf('open', true), slow: this.conf('slow', SLOW_DEFAULT) }; }
  mutes() { this.sql('DELETE FROM mutes WHERE until < ?', this.now()); return this.sql('SELECT who, until, pid, name FROM mutes'); }
  mutedUntil(pid, iph) { const r = this.sql('SELECT MAX(until) AS u FROM mutes WHERE (who = ? OR who = ?) AND until > ?', 'p:' + pid, 'i:' + iph, this.now())[0]; return r && r.u ? r.u : 0; }

  sockets() { return this.ctx.getWebSockets(); }
  att(ws) { return ws.deserializeAttachment() || {}; }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch { /* gone */ } }
  // guests never see player ids or network hashes; the organiser sees the player id (for muting)
  view(m, host) { const o = { id: m.id, at: m.at, name: m.name, text: m.text, host: !!m.host }; if (host && !m.host) o.pid = m.pid; return o; }
  broadcast(fn) { for (const ws of this.sockets()) { const a = this.att(ws); const o = fn(a); if (o) this.send(ws, o); } }
  hostState() { return { op: 'mutes', list: this.mutes().filter((m) => m.who.startsWith('p:')).map((m) => ({ pid: m.pid, name: m.name, until: m.until })) }; }
  shareHostState() { const o = this.hostState(); this.broadcast((a) => (a.host ? o : null)); }

  async fetch(req) {
    if (req.headers.get('upgrade') !== 'websocket') return json({ ok: true, ...this.state() });
    const host = req.headers.get('x-raxy-host') === '1', ip = req.headers.get('x-raxy-ip') || 'local';
    const all = this.sockets();
    if (all.length >= MAX_SOCKETS) return json({ error: 'The chat is full right now.' }, 503);
    if (!host && all.filter((w) => this.att(w).ip === ip).length >= MAX_PER_IP) return json({ error: 'Too many connections from your network.' }, 429);
    const iph = (await sha256('lobby:' + ip)).slice(0, 22);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ host, ip, iph, pid: null, last: this.now() });
    const msgs = this.sql('SELECT * FROM (SELECT * FROM msgs ORDER BY at DESC LIMIT ?) ORDER BY at ASC', SEND).map((m) => this.view(m, host));
    this.send(pair[1], { op: 'welcome', host, ...this.state(), msgs });
    if (host) this.send(pair[1], this.hostState());
    const cur = await this.ctx.storage.getAlarm(); if (!cur) await this.ctx.storage.setAlarm(this.now() + SWEEP_MS);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  limited(ws) {
    const now = this.now(), b = this.buckets.get(ws) || { t: now, n: 0 };
    b.n = Math.max(0, b.n - ((now - b.t) / 1000) * RATE); b.t = now; b.n++; this.buckets.set(ws, b);
    return b.n > BURST;
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return;
    if (this.limited(ws)) return this.send(ws, { op: 'err', error: 'Slow down a little.' });
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.op !== 'string') return;
    const a = this.att(ws), now = this.now();
    if (now - (a.last || 0) > 20000) { a.last = now; ws.serializeAttachment(a); }

    if (m.op === 'hello') {
      if (!validPid(m.pid) || !validKey(m.pk)) return this.send(ws, { op: 'hello', ok: false, error: 'bad id' });
      if (a.pid && a.pid !== m.pid) return this.send(ws, { op: 'hello', ok: false, error: 'already bound' });
      const have = await sha256(m.pk), row = this.sql('SELECT pkh FROM keys WHERE pid = ?', m.pid)[0];
      if (row && row.pkh !== have) return this.send(ws, { op: 'hello', ok: false, error: 'This player id belongs to another device.' });
      if (!row) this.sql('INSERT INTO keys (pid, pkh) VALUES (?, ?)', m.pid, have);
      a.pid = m.pid; ws.serializeAttachment(a);
      const u = a.host ? 0 : this.mutedUntil(a.pid, a.iph);
      return this.send(ws, { op: 'hello', ok: true, muted: u || 0 });
    }

    if (m.op === 'say') {
      if (!a.pid && !a.host) return this.send(ws, { op: 'err', error: 'Still connecting. Try again in a moment.' });
      const st = this.state();
      if (!st.open && !a.host) return this.send(ws, { op: 'err', error: 'The organiser has paused the chat.' });
      const line = checkLine(m.name, m.text, a.host);
      if (line.error) return this.send(ws, { op: 'err', error: line.error });
      if (!a.host) {
        const u = this.mutedUntil(a.pid, a.iph);
        if (u) return this.send(ws, { op: 'err', error: `You're muted for ${Math.max(1, Math.ceil((u - now) / 60000))} more min.`, muted: u });
        const last = this.sql('SELECT last FROM posters WHERE pid = ?', a.pid)[0], wait = st.slow * 1000 - (now - (last ? last.last : 0));
        if (wait > 0) return this.send(ws, { op: 'err', error: `Slow mode: wait ${Math.ceil(wait / 1000)} s.`, wait });
        this.sql('INSERT INTO posters (pid, last) VALUES (?, ?) ON CONFLICT(pid) DO UPDATE SET last = excluded.last', a.pid, now);
      }
      const msg = { id: 'm' + now.toString(36) + crypto.randomUUID().slice(0, 6), at: now, pid: a.host ? null : a.pid, iph: a.host ? null : a.iph, name: line.name, text: line.text, host: a.host ? 1 : 0 };
      this.sql('INSERT INTO msgs (id, at, pid, iph, name, text, host) VALUES (?, ?, ?, ?, ?, ?, ?)', msg.id, msg.at, msg.pid, msg.iph, msg.name, msg.text, msg.host);
      this.sql('DELETE FROM msgs WHERE id NOT IN (SELECT id FROM msgs ORDER BY at DESC LIMIT ?)', KEEP);
      return this.broadcast((b) => ({ op: 'msg', m: this.view(msg, b.host) }));
    }

    // ---- organiser only
    if (!a.host) return this.send(ws, { op: 'err', error: 'Only the organiser can do that.' });
    if (m.op === 'del' && typeof m.id === 'string' && m.id.length <= 40) {
      this.sql('DELETE FROM msgs WHERE id = ?', m.id);
      return this.broadcast(() => ({ op: 'del', id: m.id }));
    }
    if (m.op === 'mute' && typeof m.id === 'string' && m.id.length <= 40) {   // mute the author of a line: their id and their network
      const row = this.sql('SELECT pid, iph, name FROM msgs WHERE id = ? AND host = 0', m.id)[0];
      if (!row) return this.send(ws, { op: 'err', error: 'That message is gone.' });
      const min = Math.min(MUTE_MAX_MIN, Math.max(1, Math.round(Number(m.min) || 10))), until = now + min * 60000;
      for (const who of ['p:' + row.pid, 'i:' + row.iph]) this.sql('INSERT INTO mutes (who, until, pid, name) VALUES (?, ?, ?, ?) ON CONFLICT(who) DO UPDATE SET until = excluded.until', who, until, row.pid, row.name);
      if (m.purge) this.sql('DELETE FROM msgs WHERE pid = ?', row.pid);   // and remove what they wrote
      this.broadcast((b) => (b.pid === row.pid || b.iph === row.iph ? (b.host ? null : { op: 'muted', until }) : null));
      if (m.purge) this.resend();
      return this.shareHostState();
    }
    if (m.op === 'unmute' && validPid(m.pid)) {
      const rows = this.sql('SELECT who FROM mutes WHERE pid = ?', m.pid);
      for (const r of rows) this.sql('DELETE FROM mutes WHERE who = ?', r.who);
      this.broadcast((b) => (b.pid === m.pid && !b.host ? { op: 'muted', until: 0 } : null));
      return this.shareHostState();
    }
    if (m.op === 'slow') {
      const sec = Math.min(SLOW_MAX, Math.max(0, Math.round(Number(m.sec) || 0)));
      this.setConf('slow', sec); const st = this.state();
      return this.broadcast(() => ({ op: 'state', ...st }));
    }
    if (m.op === 'open') {
      this.setConf('open', !!m.on); const st = this.state();
      return this.broadcast(() => ({ op: 'state', ...st }));
    }
    if (m.op === 'clear') {
      this.sql('DELETE FROM msgs');
      return this.broadcast(() => ({ op: 'cleared' }));
    }
  }
  resend() {   // after a purge: everyone gets the trimmed list again
    const rows = this.sql('SELECT * FROM (SELECT * FROM msgs ORDER BY at DESC LIMIT ?) ORDER BY at ASC', SEND);
    this.broadcast((b) => ({ op: 'list', msgs: rows.map((r) => this.view(r, b.host)) }));
  }
  async webSocketClose(ws) { this.buckets.delete(ws); try { ws.close(1000, 'bye'); } catch { /* closed */ } }
  async webSocketError(ws) { this.buckets.delete(ws); }
  async alarm() {   // close sockets silent for 75 s (keep-alives count); tidy old slow-mode rows
    const now = this.now();
    for (const ws of this.sockets()) {
      const a = this.att(ws), pinged = this.ctx.getWebSocketAutoResponseTimestamp ? this.ctx.getWebSocketAutoResponseTimestamp(ws) : null;
      if (now - Math.max(a.last || 0, pinged ? pinged.getTime() : 0) > IDLE_MS) { try { ws.close(4000, 'idle'); } catch { /* closed */ } }
    }
    this.sql('DELETE FROM posters WHERE last < ?', now - SLOW_MAX * 1000);
    if (this.sockets().length) await this.ctx.storage.setAlarm(now + SWEEP_MS);
  }
}
