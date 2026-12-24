// LiveRoom: keeps a copy of the game (script + event log) on every device.
// - With the game server (every live room): the server is the referee and the only writer of the log. Devices
//   show what the server accepted: nothing is applied until the server echoes it back with its official time
//   (and, for dice, its roll). Only the signed-in organiser's connection can publish the script or organiser
//   events, so devices trust the server's copy. Who is online comes from the server too.
// - In the practice demo (LocalNet, nothing leaves the page) the organiser's tab referees, as before.
import { compute, scramble, unscramble } from './core.js';

const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const HOST_GONE_MS = 9000, PLAYER_GONE_MS = 13000, HB_MS = 3000, SNAP_EVERY = 2500;
const subtle = () => (globalThis.crypto && crypto.subtle ? crypto.subtle : null);
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function makeHostKeys() {
  if (!subtle()) return null;
  const kp = await subtle().generateKey(ALG, true, ['sign', 'verify']);
  return { priv: await subtle().exportKey('jwk', kp.privateKey), pub: await subtle().exportKey('jwk', kp.publicKey) };
}
async function signStr(privJwk, str) {
  if (!privJwk || !subtle()) return null;
  const k = await subtle().importKey('jwk', privJwk, ALG, false, ['sign']);
  return b64(await subtle().sign(SIG, k, new TextEncoder().encode(str)));
}
const verifyCache = new Map();
async function verifyStr(pubJwk, str, sig) {
  if (!pubJwk) return true;                         // demo / unsigned room
  if (!subtle()) return true;                       // very old browser: trust
  if (!sig) return false;
  const ck = sig + str.length; if (verifyCache.has(ck)) return verifyCache.get(ck);
  try { const k = await subtle().importKey('jwk', pubJwk, ALG, false, ['verify']); const ok = await subtle().verify(SIG, k, unb64(sig), new TextEncoder().encode(str)); verifyCache.set(ck, ok); return ok; } catch { return false; }
}
export const TRIVIA_PLAYER_TYPES = ['join', 'team', 'ans', 'ready', 'spec', 'pair', 'pairOk', 'pairNo', 'crowd'];
const HOST_EVENTS = new Set(['start', 'end', 'adv', 'add', 'addTeam', 'move', 'kick', 'unkick', 'shuffleTeams', 'shuffleQs', 'spec', 'admit', 'vmute', 'vmuteAll']);

export class LiveRoom {
  // role: 'host' | 'player'; keys: { priv, pub } for the host
  // reducer(script, log, now) → view (defaults to the trivia core); playerTypes: event types players may send;
  // autoAct(view, room) → an event the referee should send (e.g. skip an idle player's turn)
  constructor({ net, room, pid, role, keys, mode, reducer, playerTypes, autoAct }) {
    if (net && net.server && !net.meshPid) net.meshPid = pid;   // phone-to-phone movement links use this id
    this.reducer = reducer || compute; this.playerTypes = new Set(playerTypes || TRIVIA_PLAYER_TYPES); this.autoAct = autoAct || null;
    this.net = net; this.room = room; this.pid = pid; this.role = role; this.keys = keys || null; this.mode = mode || 'relay';
    this.script = null; this.scriptRaw = null; this.scriptV = -1; this.events = new Map(); this.wraps = new Map();
    this.presence = new Map(); this.hostSeen = 0; this.samples = []; this.offset = 0; this.listeners = new Set();
    this.version = 0; this.lastSnap = 0; this.snapDirty = false; this.isReferee = false; this.subs = [];
  }
  start() {
    this.subs.push(this.net.sub('g', (m) => m && this.onScript(m)));   // a blank message can't end a game: only the organiser's signed 'closed' notice can
    this.subs.push(this.net.sub('x', (m) => m && this.onSnapshot(m)));
    this.subs.push(this.net.sub('e', (m) => m && this.onHostMsg(m)));
    this.subs.push(this.net.sub('a', (m) => m && this.onPlayerMsg(m)));
    if (this.net.server) {   // the game server keeps time, holds the answers, referees and tracks who is online
      this.net.onTime = (st) => this.serverClock(st);
      this.subs.push(this.net.sub('k', (m) => m && this.onKey(m)));
      this.subs.push(this.net.sub('p', (m) => m && this.onPresence(m)));
    }
    this.timer = setInterval(() => this.tick(), 1000);
    this.hb(); this.hbTimer = setInterval(() => this.hb(), HB_MS);
    this.bye = () => this.send('a', { t: 'bye', pid: this.pid });
    if (typeof addEventListener === 'function') addEventListener('pagehide', this.bye);
    return this;
  }
  stop() { clearInterval(this.timer); clearInterval(this.hbTimer); this.subs.forEach((u) => u()); if (typeof removeEventListener === 'function') removeEventListener('pagehide', this.bye); }
  onClosed() { if (this.script) { this.closed = true; this.bump(); } }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  bump() { this.version++; this.snapDirty = true; this.listeners.forEach((fn) => fn(this.version)); }
  now() { return Date.now() + this.offset; }
  send(topic, obj, retain) { this.net.pub(topic, { id: rid(), ...obj }, retain); }
  onPresence(m) {
    this.srvOnline = new Set(Array.isArray(m.pids) ? m.pids : []);
    if (m.host) this.hostSeen = Date.now();
    this.srvHost = !!m.host; this.version++; this.listeners.forEach((fn) => fn(this.version));
  }
  hb() {
    if (this.net.server) return;                    // the server sees connections itself: no heartbeat traffic
    const m = { t: 'hb', pid: this.pid, hat: this.now() };
    if (this.role === 'host') this.send('e', { ...m, host: 1 }); else this.send('a', { ...m, ref: this.isReferee ? 1 : 0 });
    this.presence.set(this.pid, Date.now());
  }
  serverClock(st) {
    this.srvSamples = [...(this.srvSamples || []), st - Date.now()].slice(-15);
    const a = this.srvSamples.slice().sort((x, y) => x - y); this.offset = a[Math.floor(a.length / 2)];
  }
  onKey(m) { if (this.script && m.gid === this.script.gid && m.qid) { this.script.key = { ...(this.script.key || {}), [m.qid]: m.key }; this.bump(); } }
  clockSample(hat, weight) {
    if (this.net.server) return;
    if (this.role === 'host' || typeof hat !== 'number') return;
    this.samples.push({ d: hat - Date.now(), w: weight, at: Date.now() }); this.samples = this.samples.filter((s) => Date.now() - s.at < 60000).slice(-15);
    const best = this.samples.filter((s) => s.w === Math.max(...this.samples.map((x) => x.w))).map((s) => s.d).sort((a, b) => a - b);
    this.offset = best[Math.floor(best.length / 2)] || 0;
  }

  // ---- incoming
  async onScript(m) {
    if (!m.body) return;
    let sc; try { sc = JSON.parse(m.body); } catch { return; }
    if (sc.room !== this.room) return;
    if (sc.closed) {   // the organiser closed the room: believe it only with the organiser's signature for this game
      if (!this.script || sc.gid !== this.script.gid) return;
      if (!this.net.server && this.script.hostPub && !(await verifyStr(this.script.hostPub, m.body, m.sig))) return;
      this.onClosed(); return;
    }
    if (this.script && sc.gid === this.script.gid && sc.v <= this.scriptV) return;
    if (!this.net.server && !(await verifyStr(sc.hostPub, m.body, m.sig))) return;   // demo: same-page organiser
    if (this.script && sc.gid !== this.script.gid && sc.createdAt < this.script.createdAt) return;  // older game
    if (sc.keyS) sc.key = unscramble(sc.keyS, sc.gid + this.room);
    if (this.ownKey && this.ownKey.gid === sc.gid) sc.key = this.ownKey.key;          // the organiser always knows the answers
    else if (this.script && this.script.gid === sc.gid && this.script.key && !sc.key) sc.key = this.script.key;   // keep answers revealed so far
    this.script = sc; this.scriptRaw = m; this.scriptV = sc.v; this.bump();
  }
  async onHostMsg(m) {
    if (m.t === 'hb') {
      if (m.host) { this.hostSeen = Date.now(); this.clockSample(m.hat, 2); }
      return;
    }
    if (m.t === 'ev' && m.body) return this.acceptWrapped(m);
    if (m.t === 'adv' && m.ref) return this.addEvent({ id: m.id, t: 'adv', seg: m.seg, at: m.at, gid: m.gid, ref: 1 });
  }
  async acceptWrapped(w) {
    if (this.wraps.has(w.id)) return;
    let ev; try { ev = JSON.parse(w.body); } catch { return; }
    if (!HOST_EVENTS.has(ev.t)) return;
    const pub = this.script ? this.script.hostPub : null;
    if (!this.script) { this.pending = [...(this.pending || []), w].slice(-200); return; }
    if (!this.net.server && !(await verifyStr(pub, w.body, w.sig))) return;   // with the server, only the organiser can send these
    this.wraps.set(w.id, w); this.addEvent({ ...ev, id: w.id, byHost: true });
  }
  onPlayerMsg(m, local) {
    if (!m.pid) return;
    this.presence.set(m.pid, Date.now());
    if (m.t === 'hb') { if (m.ref) this.clockSample(m.hat, 1); return; }
    if (m.t === 'bye') { this.presence.delete(m.pid); this.version++; this.listeners.forEach((fn) => fn(this.version)); return; }
    // with the backend, its copy (stamped with the official time) replaces this device's own copy
    if (this.playerTypes.has(m.t)) { const { ref, hat, byHost, ...e } = m; this.addEvent({ ...e, recv: this.now() }, this.net.server && !local); } // eslint-disable-line no-unused-vars
  }
  addEvent(e, replace) {
    if (!e.id) return;
    if (this.events.has(e.id)) { const o = this.events.get(e.id); if (replace && (o.at !== e.at || o.r !== e.r)) { this.events.set(e.id, e); this.bump(); } return; }
    if (e.t === 'adv' && e.ref && !String(e.seg).startsWith('q')) return;     // referees may only end questions early
    this.events.set(e.id, e); this.bump();
  }
  async onSnapshot(sn) {
    if (!sn.events) return;
    if (sn.script && (!this.script || sn.script.body !== (this.scriptRaw && this.scriptRaw.body))) await this.onScript(sn.script);
    if (this.pending) { const p = this.pending; this.pending = null; for (const w of p) await this.acceptWrapped(w); }
    for (const w of sn.wraps || []) await this.acceptWrapped(w);
    // player events only: organiser events arrive signed (wraps); 'spec' is both, so a player's own copy is fine
    for (const e of sn.events) if (!HOST_EVENTS.has(e.t) || e.t === 'spec' || (e.t === 'adv' && e.ref)) { const { byHost, ...ev } = e; this.addEvent(ev); } // eslint-disable-line no-unused-vars
    if (sn.keys && this.script) for (const [qid, key] of Object.entries(sn.keys)) if (!(this.script.key || {})[qid]) this.onKey({ gid: this.script.gid, qid, key });
  }

  // ---- state
  log() { return [...this.events.values()]; }
  view() { return this.script ? this.reducer(this.script, this.log(), this.now()) : null; }
  online(pid) { if (this.net.server) return !!(this.srvOnline && this.srvOnline.has(pid)); const t = this.presence.get(pid); return !!t && Date.now() - t < PLAYER_GONE_MS; }
  hostOnline() { if (this.net.server) return this.role === 'host' || !!this.srvHost; return this.role === 'host' || Date.now() - this.hostSeen < HOST_GONE_MS; }

  // ---- referee duties
  tick() {
    if (!this.script) return;
    if (this.net.server) { this.isReferee = false; return; }   // the backend referees
    const hostUp = this.hostOnline();
    let ref;
    if (hostUp) ref = this.role === 'host' ? this.pid : 'host';
    else { const ids = [...this.presence.keys()].filter((id) => this.online(id)).sort(); ref = ids[0]; }
    const was = this.isReferee; this.isReferee = ref === this.pid;
    if (this.isReferee && !was && this.role !== 'host' && this.scriptRaw) this.net.pub('g', this.scriptRaw, true);  // keep the game script available
    if (!this.isReferee) return;
    const S = this.view(); if (!S) return;
    if (this.autoAct) { const e = this.autoAct(S, this); if (e && !this.events.has(e.id)) { this.net.pub('a', e); this.onPlayerMsg(e); } }
    // end a question early once every online player in a team has answered
    if (S.phase === 'question' && S.q) {
      const playing = Object.entries(S.players).filter(([id, p]) => p.team && !p.placeholder && !p.spect && this.online(id));
      if (playing.length && playing.every(([id]) => S.answered[id]) && !this.events.has('allin-' + S.segId)) {
        const e = { id: 'allin-' + S.segId + '-' + this.pid, t: 'adv', seg: S.segId, at: this.now(), gid: this.script.gid, ref: 1 };
        this.send('e', e); this.addEvent(e); this.events.set('allin-' + S.segId, { id: 'x', t: 'noop', at: 0 });
      }
    }
    if (this.snapDirty && Date.now() - this.lastSnap > SNAP_EVERY || Date.now() - this.lastSnap > 20000) this.publishSnapshot();
  }
  publishSnapshot() {
    this.lastSnap = Date.now(); this.snapDirty = false;
    const events = this.log().filter((e) => !this.wraps.has(e.id) && e.t !== 'noop').map(({ recv, ...e }) => e);
    this.net.pub('x', { id: rid(), script: this.scriptRaw, wraps: [...this.wraps.values()], events, at: this.now() }, true);
  }

  // ---- player actions
  act(t, data = {}) { const m = { id: rid(), t, pid: this.pid, at: this.now(), gid: this.script && this.script.gid, ...data }; this.net.pub('a', m); if (!this.net.server) this.onPlayerMsg(m, true); return m.id; }
  join(name, team, avatar) { this.send('a', { t: 'join', pid: this.pid, name, team, avatar, at: this.now(), gid: this.script && this.script.gid }); }
  chooseTeam(team) { this.send('a', { t: 'team', pid: this.pid, team, at: this.now(), gid: this.script && this.script.gid }); }
  answer(qid, a, risk) {
    const m = { id: rid(), t: 'ans', pid: this.pid, qid, a, risk: !!risk, at: this.now(), gid: this.script && this.script.gid };
    this.net.pub('a', m); if (!this.net.server) this.onPlayerMsg(m, true);
  }

  // ---- organiser actions
  async publishScript(script) {
    const sc = { ...script, hostPub: this.keys ? this.keys.pub : null };
    if (sc.key) {
      this.ownKey = { gid: sc.gid, key: sc.key };
      if (this.net.server) this.net.sendKey(sc.gid, sc.key);      // answers stay on the server until each reveal
      else sc.keyS = scramble(sc.key, sc.gid + this.room);        // relays: scrambled copy so any device can referee
      delete sc.key;
    }
    const body = JSON.stringify(sc); const sig = this.keys ? await signStr(this.keys.priv, body) : null;
    const m = { id: rid(), body, sig };
    this.net.pub('g', m, true);
    await this.onScript(m);
    this.publishSnapshot();
  }
  async hostEvent(t, data = {}) {
    if (!this.script) return null;
    const ev = { t, at: this.now(), gid: this.script.gid, ...data };
    const body = JSON.stringify(ev); const sig = this.keys ? await signStr(this.keys.priv, body) : null;
    const w = { id: rid(), t: 'ev', body, sig };
    this.send('e', w); await this.acceptWrapped(w);
    this.publishSnapshot();
    return w.id;
  }
  async clearRoom() {   // signed notice so players' screens close the game; nobody else can fake it
    if (!this.script) return;
    const body = JSON.stringify({ room: this.room, gid: this.script.gid, closed: true, at: Date.now() });
    const sig = this.keys ? await signStr(this.keys.priv, body) : null;
    this.net.pub('g', { id: rid(), body, sig }, true); this.net.pub('x', null, true);
  }
}
