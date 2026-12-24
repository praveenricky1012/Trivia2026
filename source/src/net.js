// Raxy-Gaming.PK live messaging.
// ServerNet: one secure WebSocket to this site's own game server (same address as the page). The server is the
// referee: it checks every message, stamps time and dice, and knows who is online. There are no public relays.
// LocalNet: in-memory bus for the practice demo and the preview build (nothing leaves the page).

export function newRoomCode() {   // no 0/O, 1/I/L: easy to read across a room
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(6); crypto.getRandomValues(a);
  return Array.from(a, (x) => A[x % A.length]).join('');
}

// In-memory bus (demo / preview). Shared by the host engine, bots and the viewer's own player screen.
export class LocalBus { constructor() { this.h = {}; this.retained = {}; } }
export class LocalNet {
  constructor(bus, room) { this.bus = bus; this.room = room; this.handlers = {}; }
  start(onStatus) { onStatus && onStatus({ up: 1, total: 1, detail: { demo: 'up' } }); return this; }
  sub(suffix, fn) {
    const k = this.room + suffix; (this.bus.h[k] = this.bus.h[k] || []).push(fn);
    if (this.bus.retained[k] !== undefined) setTimeout(() => fn(this.bus.retained[k]), 0);
    return () => { this.bus.h[k] = this.bus.h[k].filter((f) => f !== fn); };
  }
  pub(suffix, obj, retain = false) {
    const k = this.room + suffix, msg = obj == null ? null : JSON.parse(JSON.stringify(obj));
    if (retain) this.bus.retained[k] = msg;
    setTimeout(() => (this.bus.h[k] || []).slice().forEach((fn) => fn(msg)), 0);
  }
  close() {}
}

// The game server lives at the same address as the page. ?server=… points a development page elsewhere.
export function serverInfo() {
  let http = null;
  try {
    const q = new URLSearchParams(location.search).get('server');
    http = q && /^https?:\/\//.test(q) ? q : location.origin;
  } catch { /* no window */ }
  if (!http || !/^https?:\/\//.test(http)) return null;
  http = http.replace(/\/+$/, '');
  return { http, ws: http.replace(/^http/, 'ws') };
}

const PING_MS = 25000;
export class ServerNet {
  // who: { pid, pk } — this device's player id and private key (players); the organiser is known by its cookie
  constructor(srv, room, who) { this.server = true; this.srv = srv; this.room = room; this.who = who || null; this.handlers = {}; this.seen = new Map(); this.out = []; this.closed = false; this.retry = 0; this.isHost = false; }
  start(onStatus) { this.onStatus = onStatus || (() => {}); this.connect(); return this; }
  connect() {
    if (this.closed) return;
    this.onStatus({ up: 0, total: 1, server: true });
    let ws; try { ws = new WebSocket(`${this.srv.ws}/ws/room/${encodeURIComponent(this.room)}`); } catch { return this.later(); }
    this.ws = ws; this.hello = null;
    ws.onopen = () => {
      this.retry = 0; this.onStatus({ up: 1, total: 1, server: true });
      if (this.who) ws.send(JSON.stringify({ op: 'hello', pid: this.who.pid, pk: this.who.pk }));
      const q = this.out; this.out = []; for (const m of q) ws.send(m);
      clearInterval(this.pinger); this.pinger = setInterval(() => { try { if (ws.readyState === 1) ws.send('ping'); } catch { /* closed */ } }, PING_MS);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (typeof m.st === 'number' && this.onTime) this.onTime(m.st);
      if (m.op === 'welcome') { this.isHost = !!m.host; return; }
      if (m.op === 'hello') { this.hello = m; if (!m.ok && this.onRefused) this.onRefused(m.error || 'refused'); return; }
      if (m.op !== 'msg') return;
      const msg = m.msg;
      if (msg && msg.id) { const k = m.topic + ':' + msg.id; if (this.seen.has(k)) return; this.seen.set(k, 1); if (this.seen.size > 4000) this.seen.delete(this.seen.keys().next().value); }
      (this.handlers[m.topic] || []).forEach((fn) => fn(msg == null ? null : msg));
    };
    ws.onclose = () => { clearInterval(this.pinger); this.onStatus({ up: 0, total: 1, server: true }); this.later(); };
    ws.onerror = () => { try { ws.close(); } catch { /* closed */ } };
  }
  later() { if (this.closed) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), Math.min(8000, 800 * 2 ** this.retry++)); }
  send(obj) { const s = JSON.stringify(obj); if (this.ws && this.ws.readyState === 1) this.ws.send(s); else this.out = [...this.out.slice(-60), s]; }
  sub(topic, fn) { (this.handlers[topic] = this.handlers[topic] || []).push(fn); return () => { this.handlers[topic] = this.handlers[topic].filter((f) => f !== fn); }; }
  pub(topic, obj, retain = false) { if (obj == null && topic !== 'a') return; this.send({ op: 'pub', topic, msg: obj == null ? null : obj, retain }); }
  sendKey(gid, key) { this.send({ op: 'key', gid, key }); }
  close() { this.closed = true; clearInterval(this.pinger); clearTimeout(this.rt); try { this.ws && this.ws.close(); } catch { /* closed */ } }
}

// Every live room goes through this site's game server.
export function openNet(room, opts = {}) {
  const srv = serverInfo(); if (!srv) throw new Error('no game server');
  return new ServerNet(srv, room, opts.who || null);
}
