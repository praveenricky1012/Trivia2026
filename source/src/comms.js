// Live voice + text chat for every game room.
// Voice: a WebRTC peer-to-peer mesh (every player talks straight to every other player; audio is encrypted by WebRTC).
// The room's existing channel (relays or the backend) carries only the small "how to connect" messages.
// Text chat and reactions travel the same way. Nothing here touches the game state.

const MAX_VOICE = 8;                       // a mesh suits small rooms; past this the room tells people it's full
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

// TURN servers (for strict office or mobile networks) can be added in config.js: window.MCT_CONFIG = { turn: [{ urls, username, credential }] }
export function iceServers() {
  let turn = [];
  try { const c = (typeof window !== 'undefined' && window.MCT_CONFIG) || {}; if (Array.isArray(c.turn)) turn = c.turn.filter((t) => t && t.urls); } catch { /* no config */ }
  return [...STUN, ...turn];
}
// HD voice: Opus at 48 kHz full band, 20 ms frames, in-band FEC (survives lost packets) and DTX (silence costs
// almost nothing), mono up to 64 kbps. Applied to every offer and answer before it is used.
export function tuneOpus(sdp) {
  if (typeof sdp !== 'string') return sdp;
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i); if (!m) return sdp;
  const pt = m[1], want = { minptime: '10', useinbandfec: '1', usedtx: '1', stereo: '0', 'sprop-stereo': '0', maxaveragebitrate: '64000', maxplaybackrate: '48000', ptime: '20' };
  const fmtpRe = new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`);
  const merge = (line) => { const kv = {}; for (const part of line.split(';')) { const [k, v] = part.split('='); if (k && k.trim()) kv[k.trim()] = (v || '').trim(); } Object.assign(kv, want); return Object.entries(kv).map(([k, v]) => `${k}=${v}`).join(';'); };
  let out = fmtpRe.test(sdp) ? sdp.replace(fmtpRe, (_, line) => `a=fmtp:${pt} ${merge(line)}`) : sdp.replace(m[0], `${m[0]}\r\na=fmtp:${pt} ${merge('')}`);
  if (!/a=ptime:/.test(out)) out = out.replace(/(a=fmtp:\d+ [^\r\n]*)/, `$1\r\na=ptime:20`);
  return out;
}
const tuned = (d) => ({ type: d.type, sdp: tuneOpus(d.sdp) });
export const voiceSupported = () => typeof window !== 'undefined' && !!window.RTCPeerConnection && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/* ---------------- text chat + reactions ---------------- */
export class ChatBus {
  constructor(net, pid) {
    this.net = net; this.pid = pid; this.msgs = []; this.reacts = []; this.listeners = new Set(); this.last = 0; this.blocked = new Set();
    this.unsub = net.sub('a', (m) => m && this.onMsg(m));
  }
  onMsg(m) {
    if (!m.pid || this.blocked.has(m.pid)) return;
    if (m.t === 'chat') {
      if (this.msgs.some((x) => x.id === m.id)) return;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (!text) return;
      this.msgs = [...this.msgs, { id: m.id, pid: m.pid, name: String(m.name || 'Player').slice(0, 24), avatar: m.avatar || null, text, at: Date.now(), host: !!m.host }].slice(-80);
      this.emit('chat');
    } else if (m.t === 'react') {
      const e = String(m.e || '').slice(0, 8); if (!e || this.reacts.some((x) => x.id === m.id)) return;
      this.reacts = [...this.reacts.filter((x) => Date.now() - x.at < 4000), { id: m.id, pid: m.pid, name: String(m.name || '').slice(0, 24), e, at: Date.now(), x: Math.random() }].slice(-30);
      this.emit('react');
    }
  }
  emit(kind) { this.listeners.forEach((fn) => fn(kind)); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  send(text, me) {
    const now = Date.now(); if (now - this.last < 600) return false; this.last = now;
    const m = { id: rid(), t: 'chat', pid: this.pid, name: me.name, avatar: me.avatar || null, host: !!me.host, text: String(text).slice(0, 240) };
    this.net.pub('a', m); this.onMsg(m); return true;
  }
  react(e, me) { const m = { id: rid(), t: 'react', pid: this.pid, name: me.name, e }; this.net.pub('a', m); this.onMsg(m); }
  block(pid) { this.blocked.add(pid); this.msgs = this.msgs.filter((m) => m.pid !== pid); this.emit('chat'); }
  unblock(pid) { this.blocked.delete(pid); }
  stop() { this.unsub && this.unsub(); this.listeners.clear(); }
}

/* ---------------- voice ---------------- */
export class VoiceMesh {
  constructor(net, pid) {
    this.net = net; this.pid = pid; this.peers = new Map(); this.roster = new Map(); this.listeners = new Set(); this.blocked = new Set();
    this.joined = false; this.muted = false; this.deaf = false; this.ptt = false; this.pttDown = false; this.listenOnly = false; this.error = '';
    this.level = 0; this.me = { name: 'Player' }; this.forced = new Set(); this.forceAll = false; this.exempt = new Set();
    this.unsub = net.sub('a', (m) => m && m.t === 'rtc' && this.onSignal(m));
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach((fn) => fn()); }
  send(to, k, data = {}) { this.net.pub('a', { id: rid(), t: 'rtc', k, pid: this.pid, to, name: this.me.name, ...data }); }

  async join(me) {
    if (this.joined || !voiceSupported()) return;
    this.me = me || this.me; this.error = '';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, sampleRate: 48000, sampleSize: 16 }, video: false });
      this.listenOnly = false;
    } catch {
      this.stream = null; this.listenOnly = true;   // no microphone or permission denied: still hear everyone, the game is untouched
      this.error = 'Microphone not available, so you can listen but not talk.';
    }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    if (this.stream && this.ctx) { this.meter = this.analyse(this.stream); }
    this.joined = true; this.applyMic();
    this.send('*', 'hello', this.state());
    this.hbTimer = setInterval(() => { this.send('*', 'state', this.state()); this.prune(); }, 4000);
    this.levelTimer = setInterval(() => this.levels(), 150);
    this.statTimer = setInterval(() => this.stats(), 2500);
    this.keyDown = (e) => { if (this.ptt && (e.key === 'v' || e.key === 'V') && !/INPUT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) { this.setPtt(true); } };
    this.keyUp = (e) => { if (e.key === 'v' || e.key === 'V') this.setPtt(false); };
    addEventListener('keydown', this.keyDown); addEventListener('keyup', this.keyUp);
    this.emit();
  }
  leave() {
    if (!this.joined) return;
    this.send('*', 'bye');
    for (const id of [...this.peers.keys()]) this.drop(id);
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    clearInterval(this.hbTimer); clearInterval(this.levelTimer); clearInterval(this.statTimer);
    removeEventListener('keydown', this.keyDown); removeEventListener('keyup', this.keyUp);
    try { this.ctx && this.ctx.close(); } catch { /* closed */ }
    this.joined = false; this.stream = null; this.roster.clear(); this.emit();
  }
  stop() { this.leave(); this.unsub && this.unsub(); this.listeners.clear(); }
  state() { return { muted: this.muted || this.listenOnly || this.hostMuted() || (this.ptt && !this.pttDown), deaf: this.deaf, listen: this.listenOnly, hm: this.hostMuted() }; }
  // muted by the organiser: pids in `set`, or everyone but `exempt` (the organiser) when `all` is on
  isForced(pid) { return !this.exempt.has(pid) && (this.forceAll || this.forced.has(pid)); }
  hostMuted() { return this.isForced(this.pid); }
  setForced(set, all, exempt) {
    const key = [...set].sort().join(',') + '|' + !!all + '|' + [...(exempt || [])].sort().join(',');
    if (key === this.forcedKey) return; this.forcedKey = key;
    this.forced = new Set(set); this.forceAll = !!all; this.exempt = new Set(exempt || []);
    this.applyMic(); this.applySpeakers(); if (this.joined) this.send('*', 'state', this.state()); this.emit();
  }
  applySpeakers() { for (const p of this.peers.values()) if (p.audio) p.audio.muted = this.deaf || this.isForced(p.id); }

  // ---- controls
  applyMic() { const on = !this.muted && !this.deaf && !this.hostMuted() && (!this.ptt || this.pttDown); if (this.stream) this.stream.getAudioTracks().forEach((t) => { t.enabled = on; }); }
  setMuted(b) { this.muted = !!b; this.applyMic(); this.send('*', 'state', this.state()); this.emit(); }
  setDeaf(b) { this.deaf = !!b; this.applySpeakers(); this.applyMic(); this.send('*', 'state', this.state()); this.emit(); }
  setPttMode(b) { this.ptt = !!b; this.pttDown = false; this.applyMic(); this.send('*', 'state', this.state()); this.emit(); }
  setPtt(down) { if (!this.ptt || this.pttDown === down) return; this.pttDown = down; this.applyMic(); this.send('*', 'state', this.state()); this.emit(); }
  block(pid) { this.blocked.add(pid); this.drop(pid); this.roster.delete(pid); this.emit(); }
  unblock(pid) { this.blocked.delete(pid); }

  // ---- signalling
  onSignal(m) {
    if (!this.joined || m.pid === this.pid || this.blocked.has(m.pid)) return;
    if (m.to !== '*' && m.to !== this.pid) return;
    if (m.k === 'bye') { this.drop(m.pid); this.roster.delete(m.pid); this.emit(); return; }
    this.roster.set(m.pid, { name: String(m.name || 'Player').slice(0, 24), muted: !!m.muted, deaf: !!m.deaf, listen: !!m.listen, seen: Date.now() });
    if (m.k === 'hello' || m.k === 'state') {
      if (!this.peers.has(m.pid) && this.roomFull(m.pid)) { this.emit(); return; }
      if (!this.peers.has(m.pid)) { if (this.pid < m.pid) this.offer(m.pid); else if (m.k === 'hello' || m.to === '*') this.send(m.pid, 'hello', this.state()); }
      this.emit(); return;
    }
    if (m.k === 'offer') return this.onOffer(m);
    if (m.k === 'answer') return this.onAnswer(m);
    if (m.k === 'ice') return this.onIce(m);
  }
  roomFull(other) { const ids = new Set([...this.peers.keys(), other]); return ids.size + 1 > MAX_VOICE; }
  peer(id) {
    let p = this.peers.get(id); if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    p = { id, pc, audio: null, meter: null, level: 0, rtt: null, pending: [], state: 'connecting', made: Date.now() };
    this.peers.set(id, p);
    if (this.stream) this.stream.getAudioTracks().forEach((t) => {
      const sender = pc.addTrack(t, this.stream);
      try { const prm = sender.getParameters(); prm.encodings = [{ ...((prm.encodings || [])[0] || {}), maxBitrate: 64000, priority: 'high', networkPriority: 'high' }]; sender.setParameters(prm).catch(() => {}); } catch { /* older browser */ }
    });
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (ev) => { if (ev.candidate) this.send(id, 'ice', { cand: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate }); };
    pc.ontrack = (ev) => {
      const s = ev.streams && ev.streams[0] ? ev.streams[0] : new MediaStream([ev.track]);
      if (!p.audio) { p.audio = new Audio(); p.audio.autoplay = true; p.audio.playsInline = true; }
      p.audio.srcObject = s; p.audio.muted = this.deaf || this.isForced(id); p.audio.play().catch(() => { /* needs a tap: the join click usually counts */ });
      if (this.ctx) p.meter = this.analyse(s);
    };
    pc.onconnectionstatechange = () => {
      p.state = pc.connectionState; this.emit();
      if (pc.connectionState === 'failed') { this.drop(id); if (this.pid < id) setTimeout(() => this.joined && !this.peers.has(id) && this.roster.has(id) && this.offer(id), 2500); }
    };
    return p;
  }
  async offer(id) {
    const p = this.peer(id);
    try { const o = await p.pc.createOffer(); await p.pc.setLocalDescription(tuned(o)); this.send(id, 'offer', { sdp: p.pc.localDescription }); } catch { this.drop(id); }
  }
  async onOffer(m) {
    if (this.peers.has(m.pid) && this.peers.get(m.pid).pc.signalingState !== 'stable') this.drop(m.pid);
    if (this.peers.has(m.pid)) this.drop(m.pid);            // a fresh offer replaces an old connection
    if (this.roomFull(m.pid)) return;
    const p = this.peer(m.pid);
    try {
      await p.pc.setRemoteDescription(m.sdp); await this.flush(p);
      const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(tuned(a)); this.send(m.pid, 'answer', { sdp: p.pc.localDescription });
    } catch { this.drop(m.pid); }
  }
  async onAnswer(m) { const p = this.peers.get(m.pid); if (!p || p.pc.signalingState !== 'have-local-offer') return; try { await p.pc.setRemoteDescription(m.sdp); await this.flush(p); } catch { this.drop(m.pid); } }
  async onIce(m) { const p = this.peers.get(m.pid); if (!p) return; if (!p.pc.remoteDescription) { p.pending.push(m.cand); return; } try { await p.pc.addIceCandidate(m.cand); } catch { /* stale */ } }
  async flush(p) { const l = p.pending; p.pending = []; for (const c of l) { try { await p.pc.addIceCandidate(c); } catch { /* stale */ } } }
  drop(id) {
    const p = this.peers.get(id); if (!p) return;
    try { p.pc.close(); } catch { /* closed */ }
    if (p.audio) { try { p.audio.pause(); p.audio.srcObject = null; } catch { /* gone */ } }
    this.peers.delete(id);
  }
  prune() { const now = Date.now(); for (const [id, r] of this.roster) if (now - r.seen > 14000) { this.drop(id); this.roster.delete(id); } this.emit(); }

  // ---- who is speaking, and how good the line is
  analyse(stream) {
    try { const src = this.ctx.createMediaStreamSource(stream), an = this.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); return { an, buf: new Uint8Array(an.fftSize) }; } catch { return null; }
  }
  rms(m) { if (!m) return 0; m.an.getByteTimeDomainData(m.buf); let s = 0; for (const v of m.buf) { const d = (v - 128) / 128; s += d * d; } return Math.sqrt(s / m.buf.length); }
  levels() {
    let changed = false;
    const mine = this.stream && this.stream.getAudioTracks().some((t) => t.enabled) ? this.rms(this.meter) : 0;
    const was = this.level > 0.04; this.level = mine; if (was !== this.level > 0.04) changed = true;
    for (const p of this.peers.values()) { const w = p.level > 0.04; p.level = this.deaf || this.isForced(p.id) ? 0 : this.rms(p.meter); if (w !== p.level > 0.04) changed = true; }
    if (changed) this.emit();
  }
  async stats() {
    for (const p of this.peers.values()) {
      try {
        const st = await p.pc.getStats(); let rtt = null;
        st.forEach((r) => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && r.nominated !== false && typeof r.currentRoundTripTime === 'number') rtt = Math.round(r.currentRoundTripTime * 1000); });
        p.rtt = rtt;
      } catch { /* closed */ }
    }
    this.emit();
  }
  people() {
    const out = [];
    for (const [id, r] of this.roster) { const p = this.peers.get(id); out.push({ pid: id, name: r.name, muted: r.muted, deaf: r.deaf, listen: r.listen, speaking: !!p && p.level > 0.04 && !r.muted && !this.isForced(id), hostMuted: this.isForced(id), state: p ? p.state : 'waiting', rtt: p ? p.rtt : null }); }
    return out;
  }
  ping() { const r = [...this.peers.values()].map((p) => p.rtt).filter((x) => x != null); return r.length ? Math.round(r.reduce((a, b) => a + b, 0) / r.length) : null; }
}
export { MAX_VOICE };
