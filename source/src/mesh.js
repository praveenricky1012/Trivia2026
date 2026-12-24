// Phone-to-phone movement for the action games (Office Dash, Devil's Door, Tank Fire, Turbo Drift).
// Positions, aim and shots are sent many times a second. When every phone in the room is linked directly
// (WebRTC data channels, set up through the game server), those messages skip the server entirely: faster for
// players and free of server requests. If any phone can't be reached directly, the server carries them as before.
// Results that matter (laps, finishes, kills, pick-ups) always go through the server, which checks them.
// Everything that arrives from another phone passes the same message checks the server uses, and the sender is
// always the phone on the other end of that link, never what the message claims.
import { cleanPlayerMsg } from '../server/schema.js';
import { iceServers } from './comms.js';

export const MESH_TYPES = new Set(['pos', 'tc', 'tk', 'sm', 'st', 'stx', 'sh']);
export const ACTION_GAMES = new Set(['dash', 'devil', 'tank', 'turbo']);
const MAX_MESH = 12, MAX_FRAME = 8192, RETRY_MS = 15000;
const rid = () => Math.random().toString(36).slice(2, 12);

export class DataMesh {
  constructor(net, pid) {
    this.net = net; this.pid = pid; this.peers = new Map(); this.online = []; this.hostOnline = false; this.failedAt = new Map();
    this.ok = typeof RTCPeerConnection !== 'undefined';
    this.stats = { direct: 0, viaServer: 0, rx: 0, dropped: 0 };
  }
  sig(to, k, data) { this.net.send({ op: 'pub', topic: 'a', msg: { id: rid(), t: 'dc', k, pid: this.pid, to, ...data } }); }
  setPresence(p) {
    if (!p || !Array.isArray(p.pids)) return;
    this.online = p.pids.filter((x) => x !== this.pid); this.hostOnline = !!p.host;
    if (!this.ok) return;
    if (this.online.length + 1 > MAX_MESH) { for (const id of [...this.peers.keys()]) this.drop(id); return; }   // big rooms stay on the server
    for (const id of [...this.peers.keys()]) if (!this.online.includes(id)) this.drop(id);
    for (const id of this.online) if (!this.peers.has(id) && this.pid < id && Date.now() - (this.failedAt.get(id) || 0) > RETRY_MS) this.open(id, true);
  }
  open(id, initiator) {
    let pc; try { pc = new RTCPeerConnection({ iceServers: iceServers() }); } catch { this.ok = false; return null; }
    const peer = { pc, ch: null, open: false, cands: [], remote: false };
    this.peers.set(id, peer);
    pc.onicecandidate = (e) => { if (e.candidate) this.sig(id, 'ice', { cand: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) { this.failedAt.set(id, Date.now()); this.drop(id); } };
    if (initiator) {
      this.wire(id, peer, pc.createDataChannel('raxy', { ordered: false, maxRetransmits: 0 }));
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this.sig(id, 'offer', { sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } })).catch(() => this.drop(id));
    } else pc.ondatachannel = (e) => this.wire(id, peer, e.channel);
    return peer;
  }
  wire(id, peer, ch) {
    peer.ch = ch;
    ch.onopen = () => { peer.open = true; };
    ch.onclose = () => { peer.open = false; };
    ch.onmessage = (e) => this.recv(id, e.data);
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); try { p.ch && p.ch.close(); } catch { /* closed */ } try { p.pc.close(); } catch { /* closed */ } }
  async signal(m) {
    if (!this.ok || !m || m.to !== this.pid || typeof m.pid !== 'string' || m.pid === this.pid) return;
    const id = m.pid;
    try {
      if (m.k === 'offer' && m.sdp) {
        if (this.peers.has(id)) this.drop(id);
        const peer = this.open(id, false); if (!peer) return;
        await peer.pc.setRemoteDescription(m.sdp); peer.remote = true;
        for (const c of peer.cands.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
        const a = await peer.pc.createAnswer(); await peer.pc.setLocalDescription(a);
        this.sig(id, 'answer', { sdp: { type: peer.pc.localDescription.type, sdp: peer.pc.localDescription.sdp } });
      } else if (m.k === 'answer' && m.sdp) {
        const peer = this.peers.get(id); if (!peer || peer.remote) return;
        await peer.pc.setRemoteDescription(m.sdp); peer.remote = true;
        for (const c of peer.cands.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
      } else if (m.k === 'ice' && m.cand) {
        const peer = this.peers.get(id); if (!peer) return;
        if (peer.remote) await peer.pc.addIceCandidate(m.cand).catch(() => {}); else peer.cands.push(m.cand);
      }
    } catch { this.failedAt.set(id, Date.now()); this.drop(id); }
  }
  recv(id, data) {
    if (typeof data !== 'string' || data.length > MAX_FRAME) { this.stats.dropped++; return; }
    let m; try { m = JSON.parse(data); } catch { this.stats.dropped++; return; }
    if (!m || !MESH_TYPES.has(m.t)) { this.stats.dropped++; return; }
    const clean = cleanPlayerMsg(m, { pid: id, host: false, now: Date.now(), die: () => 1 });   // same checks as the server; the sender is the link's owner
    if (!clean || !MESH_TYPES.has(clean.t)) { this.stats.dropped++; return; }
    this.stats.rx++; this.net.inject('a', clean);
  }
  // true when every phone in the room got it directly, so the server can be skipped
  sendAll(obj) {
    if (!this.ok || !this.online.length) return false;
    const s = JSON.stringify(obj); let all = true;
    for (const id of this.online) {
      const p = this.peers.get(id);
      if (p && p.open && p.ch.readyState === 'open' && p.ch.bufferedAmount < 65536) { try { p.ch.send(s); } catch { all = false; } } else all = false;
    }
    if (this.hostOnline && !this.online.some((id) => id.startsWith('host-'))) all = false;   // an organiser screen we can't reach directly
    if (all) this.stats.direct++; else this.stats.viaServer++;
    return all;
  }
  linked() { return [...this.peers.entries()].filter(([, p]) => p.open).map(([id]) => id); }
  close() { for (const id of [...this.peers.keys()]) this.drop(id); this.ok = false; }
}
