// Live messaging for M&C Trivia.
// MultiNet: connects to several free public MQTT relays at once and dedupes messages,
// so a player only needs to share ONE reachable relay with the host.
// LocalNet: in-memory bus for the demo (bots) and the preview.
import mqtt from 'mqtt';

export const BROKERS = [
  { id: 'emqx', url: 'wss://broker.emqx.io:8084/mqtt', opts: {} },
  { id: 'tbmq', url: 'wss://demo.tbmq.io/mqtt', opts: { username: 'demo' } },
  { id: 'hivemq', url: 'wss://broker.hivemq.com:8884/mqtt', opts: {} },
];
const NS = 'mctrivia26';
const rid = () => Math.random().toString(36).slice(2, 10);

function brokerList() {
  try {
    const q = new URLSearchParams(location.search).get('broker');
    if (q) { const l = q.split(',').filter((u) => /^wss?:\/\//.test(u)).map((url, k) => ({ id: 'custom' + k, url, opts: {} })); if (l.length) return l; }
  } catch { /* no location */ }
  return BROKERS;
}

export class MultiNet {
  constructor(room, topics = ['g', 'x', 'e', 'a']) { this.room = room; this.topics = topics; this.clients = []; this.handlers = {}; this.seen = new Map(); this.status = {}; this.retained = {}; this.queue = []; }
  topic(s) { return `${NS}/${this.room}/${s}`; }
  start(onStatus) {
    const list = brokerList();
    this.onStatus = onStatus || (() => {});
    for (const b of list) {
      this.status[b.id] = 'connecting';
      let c;
      try {
        c = mqtt.connect(b.url, { ...b.opts, clientId: 'tm' + rid(), clean: true, keepalive: 30, reconnectPeriod: 4000, connectTimeout: 8000, protocolVersion: 4 });
      } catch { this.status[b.id] = 'failed'; continue; }
      c.on('connect', () => {
        this.status[b.id] = 'up'; this.emitStatus();
        c.subscribe(this.topics.map((t) => this.topic(t)), { qos: 0 });
        // send what was published before this relay was ready (receivers drop duplicates)
        for (const [suf, payload] of Object.entries(this.retained)) { try { c.publish(this.topic(suf), payload, { qos: 0, retain: true }); } catch { /* skip */ } }
        const fresh = Date.now() - 15000;
        for (const m of this.queue) if (m.at > fresh) { try { c.publish(this.topic(m.suffix), m.payload, { qos: 0 }); } catch { /* skip */ } }
      });
      c.on('reconnect', () => { this.status[b.id] = 'connecting'; this.emitStatus(); });
      c.on('close', () => { if (this.status[b.id] === 'up') { this.status[b.id] = 'down'; this.emitStatus(); } });
      c.on('error', () => { this.status[b.id] = 'down'; this.emitStatus(); });
      c.on('message', (topic, buf) => this.deliver(topic.split('/').pop(), buf, c));
      this.clients.push({ b, c });
    }
    this.emitStatus();
    return this;
  }
  emitStatus() { const up = Object.values(this.status).filter((x) => x === 'up').length; this.onStatus({ up, total: Object.keys(this.status).length, detail: { ...this.status } }); }
  deliver(suffix, buf, from) {
    if (!buf || !buf.length) { (this.handlers[suffix] || []).forEach((fn) => fn(null)); return; }
    let msg; try { msg = JSON.parse(new TextDecoder().decode(buf)); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    // dedupe: the same message arrives once per relay
    const key = suffix + ':' + (msg.id || '') + ':' + (msg.seq || '');
    if (msg.id || msg.seq) { if (this.seen.has(key)) return; this.seen.set(key, 1); if (this.seen.size > 3000) this.seen.delete(this.seen.keys().next().value); }
    // bridge: pass live messages on to the other relays this device reaches, so players who share no relay
    // still hear each other even when the organiser's tab is closed
    if (from && msg.id && msg.t !== 'pos' && msg.t !== 'tk' && (suffix === 'a' || suffix === 'e')) for (const { c } of this.clients) if (c !== from && c.connected) { try { c.publish(this.topic(suffix), buf, { qos: 0 }); } catch { /* skip */ } }
    (this.handlers[suffix] || []).forEach((fn) => fn(msg));
  }
  sub(suffix, fn) { (this.handlers[suffix] = this.handlers[suffix] || []).push(fn); return () => { this.handlers[suffix] = this.handlers[suffix].filter((f) => f !== fn); }; }
  pub(suffix, obj, retain = false) {
    const payload = obj == null ? '' : JSON.stringify(obj);
    if (retain) this.retained[suffix] = payload;
    else if ((suffix === 'a' || suffix === 'e') && !(obj && (obj.t === 'pos' || obj.t === 'rtc' || obj.t === 'tk' || obj.t === 'sh'))) { const now = Date.now(); this.queue = [...this.queue.filter((m) => m.at > now - 15000).slice(-30), { suffix, payload, at: now }]; }
    for (const { c } of this.clients) { try { if (c.connected) c.publish(this.topic(suffix), payload, { qos: 0, retain }); } catch { /* skip */ } }
  }
  close(clearRetained) {
    if (clearRetained) for (const t of ['g', 'x']) this.pub(t, null, true);
    setTimeout(() => { for (const { c } of this.clients) { try { c.end(true); } catch { /* gone */ } } }, clearRetained ? 400 : 0);
  }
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

export function newRoomCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(6); crypto.getRandomValues(a);
  return Array.from(a, (x) => A[x % A.length]).join('');
}

/* ---------- Option A: the always-on Cloudflare backend ---------- */
// Configured in config.js (window.MCT_CONFIG = { server: 'https://….workers.dev' }) or with ?server=… for testing.
export function serverInfo() {
  let url = null;
  try {
    const q = new URLSearchParams(location.search).get('server');
    if (q === 'off') return null;
    url = q || (window.MCT_CONFIG && window.MCT_CONFIG.server) || null;
  } catch { /* no window */ }
  if (!url || !/^https?:\/\//.test(url)) return null;
  const http = url.replace(/\/+$/, '');
  return { http, ws: http.replace(/^http/, 'ws') };
}
export class ServerNet {
  constructor(srv, room) { this.server = true; this.srv = srv; this.room = room; this.handlers = {}; this.seen = new Map(); this.out = []; this.token = null; this.closed = false; this.retry = 0; }
  start(onStatus) { this.onStatus = onStatus || (() => {}); this.connect(); return this; }
  connect() {
    if (this.closed) return;
    this.onStatus({ up: 0, total: 1, server: true });
    let ws; try { ws = new WebSocket(`${this.srv.ws}/room/${encodeURIComponent(this.room)}`); } catch { return this.later(); }
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.onStatus({ up: 1, total: 1, server: true }); if (this.token) ws.send(JSON.stringify({ op: 'auth', token: this.token })); const q = this.out; this.out = []; for (const m of q) ws.send(m); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (typeof m.st === 'number' && this.onTime) this.onTime(m.st);
      if (m.op !== 'msg') return;
      const msg = m.msg;
      if (msg && msg.id) { const k = m.topic + ':' + msg.id; if (this.seen.has(k)) return; this.seen.set(k, 1); if (this.seen.size > 4000) this.seen.delete(this.seen.keys().next().value); }
      (this.handlers[m.topic] || []).forEach((fn) => fn(msg == null ? null : msg));
    };
    ws.onclose = () => { this.onStatus({ up: 0, total: 1, server: true }); this.later(); };
    ws.onerror = () => { try { ws.close(); } catch { /* closed */ } };
  }
  later() { if (this.closed) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), Math.min(8000, 800 * 2 ** this.retry++)); }
  send(obj) { const s = JSON.stringify(obj); if (this.ws && this.ws.readyState === 1) this.ws.send(s); else this.out = [...this.out.slice(-60), s]; }
  sub(topic, fn) { (this.handlers[topic] = this.handlers[topic] || []).push(fn); return () => { this.handlers[topic] = this.handlers[topic].filter((f) => f !== fn); }; }
  pub(topic, obj, retain = false) { this.send({ op: 'pub', topic, msg: obj == null ? null : obj, retain }); }
  sendKey(gid, key) { this.send({ op: 'key', gid, key }); }
  auth(token) { this.token = token; this.send({ op: 'auth', token }); }
  close(clear) { if (clear) { this.pub('g', null, true); this.pub('x', null, true); } this.closed = true; setTimeout(() => { try { this.ws && this.ws.close(); } catch { /* closed */ } }, clear ? 300 : 0); }
}
// Pick the transport: the backend when configured, otherwise the free public relays.
export function openNet(room, opts = {}) {
  const srv = serverInfo();
  if (srv) { const n = new ServerNet(srv, room); if (opts.host && opts.token) n.token = opts.token; return n; }
  return new MultiNet(room, opts.topics || ['g', 'x', 'e', 'a']);
}
