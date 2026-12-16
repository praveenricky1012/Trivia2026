// Live messaging for Team Tamasha.
// MultiNet: connects to several free public MQTT relays at once and dedupes messages,
// so a player only needs to share ONE reachable relay with the host.
// LocalNet: in-memory bus for the demo (bots) and the preview.
import mqtt from 'mqtt';

export const BROKERS = [
  { id: 'emqx', url: 'wss://broker.emqx.io:8084/mqtt', opts: {} },
  { id: 'tbmq', url: 'wss://demo.tbmq.io/mqtt', opts: { username: 'demo' } },
  { id: 'hivemq', url: 'wss://broker.hivemq.com:8884/mqtt', opts: {} },
];
const NS = 'tamasha26';
const rid = () => Math.random().toString(36).slice(2, 10);

function brokerList() {
  try {
    const q = new URLSearchParams(location.search).get('broker');
    if (q) { const l = q.split(',').filter((u) => /^wss?:\/\//.test(u)).map((url, k) => ({ id: 'custom' + k, url, opts: {} })); if (l.length) return l; }
  } catch { /* no location */ }
  return BROKERS;
}

export class MultiNet {
  constructor(room) { this.room = room; this.clients = []; this.handlers = {}; this.seen = new Map(); this.status = {}; this.retained = {}; this.queue = []; }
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
        c.subscribe([this.topic('s'), this.topic('t'), this.topic('a')], { qos: 0 });
        // send what was published before this relay was ready (receivers drop duplicates)
        for (const [suf, payload] of Object.entries(this.retained)) { try { c.publish(this.topic(suf), payload, { qos: 0, retain: true }); } catch { /* skip */ } }
        const fresh = Date.now() - 15000;
        for (const m of this.queue) if (m.at > fresh) { try { c.publish(this.topic(m.suffix), m.payload, { qos: 0 }); } catch { /* skip */ } }
      });
      c.on('reconnect', () => { this.status[b.id] = 'connecting'; this.emitStatus(); });
      c.on('close', () => { if (this.status[b.id] === 'up') { this.status[b.id] = 'down'; this.emitStatus(); } });
      c.on('error', () => { this.status[b.id] = 'down'; this.emitStatus(); });
      c.on('message', (topic, buf) => this.deliver(topic.split('/').pop(), buf));
      this.clients.push({ b, c });
    }
    this.emitStatus();
    return this;
  }
  emitStatus() { const up = Object.values(this.status).filter((x) => x === 'up').length; this.onStatus({ up, total: Object.keys(this.status).length, detail: { ...this.status } }); }
  deliver(suffix, buf) {
    if (!buf || !buf.length) { (this.handlers[suffix] || []).forEach((fn) => fn(null)); return; }
    let msg; try { msg = JSON.parse(new TextDecoder().decode(buf)); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    // dedupe: the same message arrives once per relay
    const key = suffix + ':' + (msg.id || '') + ':' + (msg.seq || '');
    if (msg.id || msg.seq) { if (this.seen.has(key)) return; this.seen.set(key, 1); if (this.seen.size > 3000) this.seen.delete(this.seen.keys().next().value); }
    (this.handlers[suffix] || []).forEach((fn) => fn(msg));
  }
  sub(suffix, fn) { (this.handlers[suffix] = this.handlers[suffix] || []).push(fn); return () => { this.handlers[suffix] = this.handlers[suffix].filter((f) => f !== fn); }; }
  pub(suffix, obj, retain = false) {
    const payload = obj == null ? '' : JSON.stringify(obj);
    if (retain) this.retained[suffix] = payload;
    else if (suffix === 'a') { const now = Date.now(); this.queue = [...this.queue.filter((m) => m.at > now - 15000).slice(-30), { suffix, payload, at: now }]; }
    for (const { c } of this.clients) { try { if (c.connected) c.publish(this.topic(suffix), payload, { qos: 0, retain }); } catch { /* skip */ } }
  }
  close(clearRetained) {
    if (clearRetained) this.pub('s', null, true);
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
