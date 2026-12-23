// Turbo Drift Arena: the playable race. Each device drives its own car with arcade physics at a fixed 60 steps a
// second (requestAnimationFrame + accumulator, so 30/60/144 Hz screens all play the same) and shares its position
// 12× a second; other cars are drawn ~110 ms in the past between their last two updates. Missiles and traps are
// shared with their send time; the car that gets hit reports it. Laps and sector times go to the shared log.
import { buildTrack, nearest, blockPos, ROAD, RUNOFF, TW, TH } from './turbomaps.js';
import { TANK_TEAMS, turboItem, BOX_EVERY } from './boards.js';
import { sfx, engineSound } from './sfx.js';

const STEP = 1000 / 60, NET_MS = 80, INTERP_MS = 110;
export const CLASSES = {
  speed: { name: 'Comet GT', tag: 'Speed', icon: '⚡', max: 6.4, acc: 0.15, turn: 0.05, keep: 0.2, mass: 1, drift: 1, stats: [5, 3, 3] },
  drift: { name: 'Kitsune DR', tag: 'Drift', icon: '🌀', max: 6.0, acc: 0.145, turn: 0.058, keep: 0.24, mass: 1, drift: 1.7, stats: [4, 5, 3] },
  ram: { name: 'Bulldog RX', tag: 'Tank / Rammer', icon: '🐂', max: 5.5, acc: 0.13, turn: 0.046, keep: 0.16, mass: 1.7, drift: 0.9, stats: [3, 3, 5] },
};
export const ITEM_ICON = { missile: '🚀', trap: '⚡', shield: '🛡️', nitro: '🔥' };
const rid = () => Math.random().toString(36).slice(2, 10);
const teamColor = (t) => (TANK_TEAMS.find((x) => x.id === t) || TANK_TEAMS[0]).color;
const r2 = (v) => Math.round(v * 100) / 100;
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const fmt = (ms) => (ms == null ? '–' : `${Math.floor(ms / 60000) ? Math.floor(ms / 60000) + ':' : ''}${((ms % 60000) / 1000).toFixed(2).padStart(Math.floor(ms / 60000) ? 5 : 4, '0')}`);
export { fmt as fmtLap };
const avatarCache = new Map();
function avatarImg(a) { if (!a || !String(a).startsWith('data:')) return null; if (!avatarCache.has(a)) { const im = new Image(); im.src = a; avatarCache.set(a, im); } const im = avatarCache.get(a); return im.complete && im.naturalWidth ? im : null; }
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, v + amt)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function seeded(seed) { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

// one step of arcade car physics (pure: used by the game and the tests). inp: {thr, brk, steer, drift, nitro}
export function carStep(T, car, inp, cls) {
  const C = CLASSES[cls] || CLASSES.speed, ev = [];
  const fx = Math.cos(car.h), fy = Math.sin(car.h), lx = -fy, ly = fx;
  let vf = car.vx * fx + car.vy * fy, vl = car.vx * lx + car.vy * ly;
  const nr = nearest(T, car.x, car.y, car.ni); car.ni = nr.i;
  const off = Math.abs(nr.d) > ROAD / 2, air = car.z > 0;
  const grip = T.grip == null ? 1 : T.grip;
  if (air) { car.z += car.vz; car.vz -= 0.22; if (car.z <= 0) { car.z = 0; car.vz = 0; ev.push('land'); car.boostT = Math.max(car.boostT, 14); } }
  else if (car.spin > 0) { car.spin--; car.h += 0.21 * (car.spinDir || 1); vf *= 0.97; vl *= 0.96; }
  else {
    const boosting = car.boostT > 0 || car.nitroOn;
    const maxS = C.max * (off ? 0.55 : 1) * (car.boostT > 0 ? 1.38 : 1) * (car.nitroOn ? 1.28 : 1) + (car.dashT > 0 ? 3 : 0);
    const acc = C.acc * (boosting ? 1.9 : 1) * (off ? 0.75 : 1);
    if (inp.thr) { if (vf < maxS) vf = Math.min(maxS, vf + acc); } else vf *= 0.986;
    if (inp.brk) vf -= vf > 0 ? 0.3 : 0.08;
    if (vf < -2.4) vf = -2.4;
    if (vf > maxS) vf += (maxS - vf) * 0.08;
    // drifting: hold drift while steering at speed; the slide charges a mini-turbo released when you let go
    const wantDrift = inp.drift && (car.drifting ? Math.abs(vf) > 1.5 : Math.abs(vf) > 2.4 && Math.abs(inp.steer) > 0.2);
    if (car.drifting && !wantDrift) { if (car.charge > 0.25) { car.boostT = Math.max(car.boostT, Math.round(22 + 55 * car.charge)); car.nitro = Math.min(100, car.nitro + 22 * car.charge * C.drift); ev.push('miniturbo'); } car.charge = 0; }
    car.drifting = wantDrift;
    const turn = C.turn * Math.min(1, Math.abs(vf) / 2.5) * (car.drifting ? 1.45 : 1) * Math.sign(vf || 1);
    car.h += inp.steer * turn;
    let keep = 1 - (1 - C.keep) * grip; if (off) keep = Math.min(0.6, keep + 0.15); if (car.drifting) keep = 0.93;
    vl *= keep;
    if (car.drifting) car.charge = Math.min(1, car.charge + 0.011 * C.drift * Math.min(1, Math.abs(vl) / 1.6 + 0.3));
    if (inp.nitro && car.nitro > 0) { car.nitroOn = true; car.nitro = Math.max(0, car.nitro - 0.65); } else car.nitroOn = false;
  }
  if (car.boostT > 0) car.boostT--; if (car.dashT > 0) car.dashT--;
  const nfx = Math.cos(car.h), nfy = Math.sin(car.h);
  car.vx = nfx * vf + -nfy * vl; car.vy = nfy * vf + nfx * vl;
  car.x += car.vx; car.y += car.vy;
  // the barrier: past the run-off you bounce back
  const nr2 = nearest(T, car.x, car.y, car.ni); car.ni = nr2.i; const lim = ROAD / 2 + RUNOFF;
  if (Math.abs(nr2.d) > lim) {
    const nx = -T.ty[nr2.i], ny = T.tx[nr2.i], sg = Math.sign(nr2.d), over = Math.abs(nr2.d) - lim + 1;
    car.x -= nx * sg * over; car.y -= ny * sg * over;
    const vn = car.vx * nx * sg + car.vy * ny * sg; if (vn > 0) { car.vx -= nx * sg * vn * 1.4; car.vy -= ny * sg * vn * 1.4; }
    car.vx *= 0.8; car.vy *= 0.8; if (vn > 1.2) ev.push('wall');
    // arcade wall-slide: the car is turned gently back along the road instead of staying pinned
    const along = Math.atan2(T.ty[nr2.i], T.tx[nr2.i]), dF = Math.abs(lerpA(0, along - car.h, 1));
    if (dF < 1.6) car.h = lerpA(car.h, along, 0.1);   // only ever nudged forward along the road
  }
  car.s = T.cum[car.ni]; car.d = nr2.d; car.off = Math.abs(nr2.d) > ROAD / 2;
  return ev;
}

export class TurboGame {
  // opts: { room, pid, me: {name, avatar, team, cls} | null (spectator), track, view: () => S, watch: () => pid | null, auto (auto-accelerate for touch) }
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.o = opts; this.room = opts.room; this.pid = opts.pid;
    this.T = buildTrack(opts.track); this.VW = 560; this.VH = 330; this.S = 2; this.zoom = 1;
    this.remote = new Map(); this.missiles = []; this.traps = []; this.parts = []; this.pops = []; this.shake = 0; this.frame = 0;
    this.input = { steer: 0, thr: false, brk: false, drift: false, nitro: false, fire: false, ram: false };
    this.keys = new Set(); this.gotN = 0; this.sentPick = new Set(); this.lastNet = 0; this.cam = { x: TW / 2, y: TH / 2 }; this.best = null; this.bestSec = [null, null, null]; this.lastLap = null;
    this.bg = this.paintTrack(); this.skid = document.createElement('canvas'); this.skid.width = TW / 2; this.skid.height = TH / 2; this.sk = this.skid.getContext('2d');
    if (opts.me) this.spawn();
    this.engine = opts.me ? engineSound() : null;
    this.onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
      const k = e.key.toLowerCase(), down = e.type === 'keydown';
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
      if (down) this.keys.add(k); else this.keys.delete(k);
      if (down && !e.repeat && (k === 'f' || k === 'enter')) this.useItem();
      if (down && !e.repeat && k === 'e') this.dash();
      if (down && k === 'm') this.minimap = !this.minimap;
    };
    this.minimap = true;
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey);
    this.unsub = this.room.net.sub('a', (m) => m && this.onNet(m));
    this.last = performance.now(); this.acc = 0; this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  destroy() { cancelAnimationFrame(this.raf); this.unsub && this.unsub(); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); if (this.engine) this.engine.stop(); }
  resize(vw, scale) { this.VW = vw; this.S = scale; this.VH = Math.round(this.c.height / scale); }
  now() { return this.room.now(); }
  view() { return this.o.view(); }

  // ---- my car
  spawn() {
    const S = this.view(), idx = Math.max(0, S ? S.players.findIndex((p) => p.pid === this.pid) : 0), row = idx >> 1, col = idx & 1;
    const T = this.T, back = 50 + row * 58, i = T.at(1 - back / T.L), p = T.pts[i], o = (col ? 1 : -1) * ROAD * 0.24;
    this.me = { x: p[0] - T.ty[i] * o, y: p[1] + T.tx[i] * o, h: Math.atan2(T.ty[i], T.tx[i]), vx: 0, vy: 0, z: 0, vz: 0, spin: 0, drifting: false, charge: 0, nitro: 30, nitroOn: false, boostT: 0, dashT: 0, dashCool: 0,
      shieldT: 0, item: null, ni: i, s: T.cum[i], prevS: T.cum[i], laps: 0, lapStart: null, p1: false, p2: false, t1: 0, t2: 0, finished: false, wrong: 0, hitCool: {} };
  }
  progress() { const m = this.me; if (!m) return 0; const L = this.T.L; return m.laps * L + (!m.p1 && m.s > L * 0.5 ? m.s - L : m.s); }
  dash() {
    const m = this.me; if (!m || !this.racing() || m.dashCool > this.frame || m.spin || m.z > 0) return;
    m.dashT = 18; m.dashCool = this.frame + 150; const f = Math.cos(m.h), g = Math.sin(m.h); m.vx += f * 3.2; m.vy += g * 3.2; sfx('turbo', 'ram'); this.puff(m.x - f * 14, m.y - g * 14, '#ffd766', 10);
  }
  useItem() {
    const m = this.me; if (!m || !m.item || !this.racing() || m.finished) return;
    const k = m.item; m.item = null; const now = this.now();
    if (k === 'shield') { m.shieldT = 360; sfx('turbo', 'shield'); return; }
    if (k === 'trap') {
      const id = rid(), x = m.x - Math.cos(m.h) * 26, y = m.y - Math.sin(m.h) * 26;
      this.traps.push({ id, x, y, by: this.pid, at: now }); this.room.net.pub('a', { id: 'st' + id, t: 'st', pid: this.pid, b: id, x: Math.round(x), y: Math.round(y), at: Math.round(now) }); sfx('turbo', 'trap'); return;
    }
    if (k === 'missile') {
      const tg = this.targetAhead(), id = rid(), x = m.x + Math.cos(m.h) * 22, y = m.y + Math.sin(m.h) * 22;
      this.addMissile({ id, x, y, h: m.h, tg, by: this.pid, at: now });
      this.room.net.pub('a', { id: 'sm' + id, t: 'sm', pid: this.pid, b: id, x: Math.round(x), y: Math.round(y), h: r2(m.h), tg, at: Math.round(now) }); sfx('turbo', 'missile');
    }
  }
  targetAhead() {   // the car just ahead in the race, else the nearest car
    const mine = this.progress(), cars = this.cars().filter((c) => !c.me && !c.f);
    const ahead = cars.filter((c) => c.prog > mine).sort((a, b) => a.prog - b.prog)[0];
    const near = cars.map((c) => ({ c, d: Math.hypot(c.x - this.me.x, c.y - this.me.y) })).sort((a, b) => a.d - b.d)[0];
    return (ahead || (near && near.c) || {}).pid || null;
  }
  addMissile({ id, x, y, h, tg, by, at, advance = 0 }) {
    if (this.missiles.some((q) => q.id === id)) return;
    const q = { id, x, y, h, tg, by, life: 200, v: 9.5 }; for (let i = 0; i < Math.min(18, advance / STEP); i++) this.stepMissile(q);
    this.missiles.push(q);
  }
  hitMe(by, w) {
    const m = this.me; if (!m || m.finished) return;
    if (m.shieldT > 0) { m.shieldT = 0; sfx('turbo', 'shield'); this.pop(m.x, m.y - 24, 'Blocked! 🛡️', '#7cd4ff'); return; }
    const C = CLASSES[this.o.me.cls] || CLASSES.speed;
    m.spin = Math.round((w === 'ram' ? 40 : w === 'trap' ? 55 : 70) / C.mass); m.spinDir = Math.random() < 0.5 ? -1 : 1; m.drifting = false; m.charge = 0;
    this.shake = 8; sfx('turbo', w === 'missile' ? 'explode' : w === 'trap' ? 'trap' : 'spin');
    if (by && by !== this.pid && !(m.hitCool[by] > this.frame)) { m.hitCool[by] = this.frame + 90; this.room.act('hit', { by, w }); }
  }

  // ---- network
  onNet(m) {
    if (m.pid === this.pid) return;
    if (m.t === 'tc') {
      let r = this.remote.get(m.pid); if (!r) { r = { buf: [] }; this.remote.set(m.pid, r); }
      r.buf.push({ t: performance.now(), x: m.x, y: m.y, h: m.h, z: m.z || 0, prog: m.s, lp: m.lp, dr: m.dr, nb: m.nb, sp: m.sp, sh: m.sh, r: m.r, f: m.f }); if (r.buf.length > 12) r.buf.shift();
    } else if (m.t === 'sm') { this.addMissile({ id: m.b, x: m.x, y: m.y, h: m.h, tg: m.tg, by: m.pid, at: m.at, advance: Math.max(0, Math.min(300, this.now() - m.at)) }); if (this.near(m.x, m.y)) sfx('turbo', 'missile'); }
    else if (m.t === 'st') { if (!this.traps.some((q) => q.id === m.b)) this.traps.push({ id: m.b, x: m.x, y: m.y, by: m.pid, at: m.at }); }
    else if (m.t === 'stx') { this.traps = this.traps.filter((q) => q.id !== m.b); }
  }
  near(x, y) { return Math.abs(x - this.cam.x) < this.VW && Math.abs(y - this.cam.y) < this.VH; }
  sendState(force) {
    const m = this.me; if (!m) return; const t = performance.now(); if (!force && t - this.lastNet < NET_MS) return; this.lastNet = t;
    this.room.net.pub('a', { id: rid(), t: 'tc', pid: this.pid, x: Math.round(m.x), y: Math.round(m.y), h: r2(m.h), z: Math.round(m.z), s: Math.round(this.progress()), lp: m.laps,
      dr: m.drifting ? 1 : 0, nb: m.boostT > 0 || m.nitroOn ? 1 : 0, sp: m.spin > 0 ? 1 : 0, sh: m.shieldT > 0 ? 1 : 0, r: m.dashT > 0 ? 1 : 0, f: m.finished ? 1 : 0 });
  }
  remoteState(pid) {
    const r = this.remote.get(pid); if (!r || !r.buf.length) return null;
    const t = performance.now() - INTERP_MS, b = r.buf; if (t - b[b.length - 1].t > 3000) return null;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
    const p1 = b[i], p0 = b[i - 1] || p1; if (p1.t <= t || p0 === p1) return { ...p1 };
    const k = Math.max(0, Math.min(1, (t - p0.t) / (p1.t - p0.t)));
    return { ...p1, x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k, h: lerpA(p0.h, p1.h, k), z: p0.z + (p1.z - p0.z) * k, prog: p0.prog + (p1.prog - p0.prog) * k };
  }
  cars() {
    const S = this.view(); if (!S) return []; const out = [];
    for (const p of S.players) {
      if (p.pid === this.pid && this.me) { const m = this.me; out.push({ ...p, x: m.x, y: m.y, h: m.h, z: m.z, prog: this.progress(), lp: m.laps, dr: m.drifting, nb: m.boostT > 0 || m.nitroOn, sp: m.spin > 0, sh: m.shieldT > 0, r: m.dashT > 0, f: m.finished, me: true }); continue; }
      const st = this.remoteState(p.pid); if (st) out.push({ ...p, ...st });
    }
    return out;
  }
  racing() { const S = this.view(); return S && S.phase === 'racing'; }

  // ---- loop
  loop(t) { const dt = Math.min(250, t - this.last); this.last = t; this.acc += dt; while (this.acc >= STEP) { this.tick(); this.acc -= STEP; } this.draw(); this.raf = requestAnimationFrame(this.loop); }
  stepMissile(q) {
    const tg = q.tg && (this.carsCache || []).find((c) => c.pid === q.tg);
    if (tg) { const dd = Math.hypot(tg.x - q.x, tg.y - q.y), want = Math.atan2(tg.y - q.y, tg.x - q.x); q.h = lerpA(q.h, want, dd < 160 ? 0.32 : 0.1); }   // turns harder up close, so it can't orbit
    q.x += Math.cos(q.h) * q.v; q.y += Math.sin(q.h) * q.v; q.life--;
    if (this.frame % 2 === 0) this.parts.push({ x: q.x, y: q.y, vx: 0, vy: 0, life: 26, c: 'rgba(200,200,200,.5)', r: 3, drag: 1 });
    const nr = nearest(this.T, q.x, q.y, q.ni); q.ni = nr.i; if (Math.abs(nr.d) > ROAD / 2 + RUNOFF) return 'wall';
    for (const c of this.carsCache || []) { if (c.pid === q.by || c.z > 6 || Math.hypot(c.x - q.x, c.y - q.y) > 20) continue; return c; }
    return q.life <= 0 ? 'gone' : null;
  }
  tick() {
    this.frame++;
    const S = this.view(); if (!S) return; const now = this.now();
    this.carsCache = this.cars();
    const m = this.me;
    // weapon boxes I won
    const mine = (S.got && S.got[this.pid]) || [];
    while (this.gotN < mine.length) { const g = mine[this.gotN++]; if (!m) continue; sfx('turbo', 'pickup'); this.pop(m.x, m.y - 26, `${ITEM_ICON[g.kind]} ${g.kind}`, '#7cf29c'); if (g.kind === 'nitro') m.nitro = Math.min(100, m.nitro + 50); else m.item = g.kind; }
    if (m) this.drive(S, now);
    // missiles
    for (const q of this.missiles) {
      const hit = this.stepMissile(q); if (!hit) continue; q.dead = true;
      this.boom(q.x, q.y); if (this.near(q.x, q.y)) sfx('turbo', 'explode');
      if (hit.me) this.hitMe(q.by, 'missile');
    }
    this.missiles = this.missiles.filter((q) => !q.dead);
    this.traps = this.traps.filter((q) => now - q.at < 30000);
    // camera: me, or (spectating / finished) the chosen or leading car
    const w = this.o.watch && this.o.watch(); let focus = m && !(m.finished && this.followOthers) ? m : null;
    if (!focus) { const cs = this.carsCache.filter((c) => !c.me); focus = cs.find((c) => c.pid === w) || cs.filter((c) => !c.f).sort((a, b) => b.prog - a.prog)[0] || cs[0] || m; this.watching = focus && !focus.me && focus.name ? focus : null; }
    else this.watching = null;
    if (focus) {
      const sp = Math.hypot(focus.vx || 0, focus.vy || 0), la = 14;
      const tx = focus.x + (focus.vx || 0) * la, ty = focus.y + (focus.vy || 0) * la;
      this.cam.x += (tx - this.cam.x) * 0.12; this.cam.y += (ty - this.cam.y) * 0.12;
      this.zoom += ((1 - Math.min(0.18, sp / 45)) - this.zoom) * 0.05;
    }
    for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vx *= q.drag || 0.95; q.vy *= q.drag || 0.95; q.life--; } this.parts = this.parts.filter((q) => q.life > 0);
    for (const q of this.pops) { q.life--; q.y -= 0.35; } this.pops = this.pops.filter((q) => q.life > 0);
    if (this.shake) this.shake *= 0.85; if (this.shake < 0.2) this.shake = 0;
    // remote cars: drift smoke + skid marks
    for (const c of this.carsCache) if (!c.me && (c.dr || c.sp) && !c.z && this.frame % 3 === 0) { this.skidMark(c); this.puff(c.x - Math.cos(c.h) * 12, c.y - Math.sin(c.h) * 12, 'rgba(230,230,230,.5)', 1); }
  }
  drive(S, now) {
    const m = this.me, k = this.keys, inp = this.input, T = this.T, racing = S.phase === 'racing';
    if (m.lapStart == null && racing) m.lapStart = S.startAt;
    const steerK = (k.has('a') || k.has('arrowleft') ? -1 : 0) + (k.has('d') || k.has('arrowright') ? 1 : 0);
    const ctl = {
      thr: racing && !m.finished ? !!(k.has('w') || k.has('arrowup') || inp.thr || (this.o.auto && !inp.brk && !k.has('s') && !k.has('arrowdown'))) : false,
      brk: !!(k.has('s') || k.has('arrowdown') || inp.brk) || (m.finished && racing),
      steer: Math.max(-1, Math.min(1, steerK || inp.steer)), drift: !!(k.has(' ') || inp.drift), nitro: racing && !!(k.has('shift') || k.has('n') || inp.nitro),
    };
    if (inp.fire) { inp.fire = false; this.useItem(); }
    if (inp.ram) { inp.ram = false; this.dash(); }
    if (!racing) { this.sendState(); if (this.engine) this.engine.set(0.05, false); return; }
    const prevS = m.s, wasDrift = m.drifting;
    const ev = carStep(T, m, ctl, this.o.me.cls);
    for (const e of ev) {
      if (e === 'land') { sfx('turbo', 'land'); this.puff(m.x, m.y, '#c9b18a', 12); this.shake = 4; }
      if (e === 'wall') { sfx('turbo', 'thud'); this.shake = 6; this.spark(m.x, m.y); }
      if (e === 'miniturbo') { sfx('turbo', 'boost'); this.pop(m.x, m.y - 24, 'Mini-turbo! 🔥', '#ffb020'); }
    }
    if (m.drifting && !wasDrift) sfx('turbo', 'screech');
    if (m.shieldT > 0) m.shieldT--;
    const L = T.L, s = m.s;
    // ramps (forward over the lip, on the ground, at speed)
    if (!m.z) for (const rp of T.rampList) { if (prevS < rp.s && s >= rp.s && s - prevS < 40) { const sp = Math.hypot(m.vx, m.vy); if (sp > 2.5) { m.z = 0.1; m.vz = 2 + sp * 0.33; sfx('turbo', 'jump'); } } }
    if (!m.z) {
      for (const b of T.boostPads) if (Math.hypot(m.x - b.x, m.y - b.y) < 28 && m.boostT < 40) { m.boostT = 60; sfx('turbo', 'boost'); }
      if (m.oilCd > 0) m.oilCd--;
      for (const o of T.oils) if (Math.hypot(m.x - o.x, m.y - o.y) < o.r && !m.spin && !(m.oilCd > 0) && Math.hypot(m.vx, m.vy) > 2.5) { if (m.shieldT > 0) continue; m.oilCd = 150; m.spin = 42; m.spinDir = Math.sign(m.vx * Math.sin(m.h) - m.vy * Math.cos(m.h)) || 1; sfx('turbo', 'spin'); this.pop(m.x, m.y - 24, 'Oil! 🛢️', '#fff'); }
      for (const b of T.blockList) { const bp = blockPos(T, b, now), d = Math.hypot(m.x - bp.x, m.y - bp.y); if (d < 30) { const nx = (m.x - bp.x) / (d || 1), ny = (m.y - bp.y) / (d || 1); m.x = bp.x + nx * 30; m.y = bp.y + ny * 30; m.vx *= 0.35; m.vy *= 0.35; this.shake = 7; sfx('turbo', 'thud'); this.spark(m.x - nx * 12, m.y - ny * 12); } }
      for (const q of this.traps) if (Math.hypot(m.x - q.x, m.y - q.y) < 18 && !(q.by === this.pid && this.now() - q.at < 1500)) { q.dead = true; this.room.net.pub('a', { id: 'stx' + q.id, t: 'stx', pid: this.pid, b: q.id }); this.boom(q.x, q.y, '#7cd4ff'); this.hitMe(q.by, 'trap'); }
      this.traps = this.traps.filter((q) => !q.dead);
    }
    // bumping other cars (a ramming car spins you out)
    for (const c of this.carsCache) {
      if (c.me || c.z > 6 || m.z > 6) continue; const d = Math.hypot(m.x - c.x, m.y - c.y); if (d >= 26 || d < 0.1) continue;
      const nx = (m.x - c.x) / d, ny = (m.y - c.y) / d, push = (26 - d) / 2; m.x += nx * push; m.y += ny * push;
      const vn = m.vx * nx + m.vy * ny; if (vn < 0) { m.vx -= nx * vn * 1.2; m.vy -= ny * vn * 1.2; }
      if (c.r && !m.spin) this.hitMe(c.pid, 'ram');
    }
    // laps and sectors
    if (!m.finished) {
      if (prevS < L / 3 && s >= L / 3 && s - prevS < 200 && !m.p1) { m.p1 = true; m.t1 = now - m.lapStart; this.split(0, m.t1); }
      if (prevS < (2 * L) / 3 && s >= (2 * L) / 3 && s - prevS < 200 && m.p1 && !m.p2) { m.p2 = true; m.t2 = now - m.lapStart; this.split(1, m.t2 - m.t1); }
      if (prevS > L * 0.8 && s < L * 0.2) {   // crossed the line going forward
        if (m.p1 && m.p2) {
          const ms = Math.round(now - m.lapStart), sec = [Math.round(m.t1), Math.round(m.t2 - m.t1), Math.round(ms - m.t2)];
          this.split(2, sec[2]); m.laps++; const pb = this.best == null || ms < this.best; if (pb) this.best = ms; this.lastLap = { ms, sec, pb, at: performance.now() };
          this.room.act('lap', { lap: m.laps, ms, sec }); m.lapStart = now; m.p1 = m.p2 = false;
          if (m.laps >= S.laps) { m.finished = true; sfx('turbo', 'finish'); setTimeout(() => { this.followOthers = true; }, 3500); } else sfx('turbo', pb && m.laps > 1 ? 'best' : 'lap');
        }
      } else if (prevS < L * 0.2 && s > L * 0.8) { m.p1 = m.p2 = false; }   // backed over the line: the lap restarts
      // wrong way: moving against the track direction for a while
      const along = m.vx * T.tx[m.ni] + m.vy * T.ty[m.ni]; m.wrong = along < -1 ? m.wrong + 1 : Math.max(0, m.wrong - 3);
    }
    // weapon boxes
    if (S.weapons) for (const b of T.boxes) {
      const n = S.pickN[b.k] || 0, at = S.pickAt[b.k] != null ? S.pickAt[b.k] : S.startAt, key = b.k + ':' + n;
      if (now < at || this.sentPick.has(key) || m.z > 6) continue;
      if (Math.hypot(m.x - b.x, m.y - b.y) < 22) { this.sentPick.add(key); this.room.act('pick', { k: b.k, n }); this.puff(b.x, b.y, '#ffd766', 10); }
    }
    // effects
    if ((m.drifting || m.spin) && !m.z) { this.skidMark(m); if (this.frame % 2 === 0) this.puff(m.x - Math.cos(m.h) * 12, m.y - Math.sin(m.h) * 12, m.drifting && m.charge > 0.6 ? 'rgba(255,170,60,.7)' : 'rgba(230,230,230,.55)', 1); }
    if (m.off && !m.z && Math.hypot(m.vx, m.vy) > 2 && this.frame % 3 === 0) this.puff(m.x, m.y, T.theme.dirt, 1);
    if (this.engine) this.engine.set(Math.hypot(m.vx, m.vy) / 9, m.boostT > 0 || m.nitroOn);
    this.sendState();
  }
  split(i, ms) {
    const b = this.bestSec[i], delta = b == null ? null : ms - b; if (b == null || ms < b) this.bestSec[i] = ms;
    this.splitShow = { i, ms, delta, at: performance.now() };
  }

  // ---- effects
  puff(x, y, c, n = 3) { for (let i = 0; i < n; i++) this.parts.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, life: 30 + Math.random() * 20, c, r: 3 + Math.random() * 4, grow: 0.08 }); }
  spark(x, y) { for (let i = 0; i < 10; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 2.5; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 18, c: i % 2 ? '#ffe08a' : '#fff', r: 1.6 }); } }
  boom(x, y, c = '#ff8a3d') { for (let i = 0; i < 26; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 3.5; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 24 + Math.random() * 16, c: i % 3 ? c : '#fff1a8', r: 2 + Math.random() * 2 }); } this.shake = Math.max(this.shake, this.near(x, y) ? 5 : 0); }
  pop(x, y, text, color) { this.pops.push({ x, y, text, color, life: 70 }); }
  skidMark(c) {
    const g = this.sk, f = [Math.cos(c.h), Math.sin(c.h)], l = [-f[1], f[0]]; g.fillStyle = 'rgba(20,20,20,.22)';
    for (const sd of [-1, 1]) { const x = (c.x - f[0] * 10 + l[0] * 7 * sd) / 2, y = (c.y - f[1] * 10 + l[1] * 7 * sd) / 2; g.fillRect(x - 1, y - 1, 2, 2); }
  }

  // ---- drawing
  paintTrack() {
    const T = this.T, th = T.theme, cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; const c = cv.getContext('2d');
    c.fillStyle = th.ground; c.fillRect(0, 0, TW, TH);
    const rnd = seeded(T.name);
    for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? th.ground2 : 'rgba(0,0,0,.05)'; c.fillRect(rnd() * TW, rnd() * TH, 3 + rnd() * 6, 3 + rnd() * 6); }
    const path = () => { c.beginPath(); T.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
    c.lineJoin = 'round'; c.lineCap = 'round';
    // decorations away from the road
    const far = (x, y) => nearest(T, x, y).dist > ROAD / 2 + RUNOFF + 40;
    for (let i = 0; i < 220; i++) { const x = rnd() * TW, y = rnd() * TH; if (far(x, y)) this.deco(c, th.deco, x, y, rnd); }
    path(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = ROAD + RUNOFF * 2 + 10; c.stroke();
    path(); c.strokeStyle = th.dirt; c.lineWidth = ROAD + RUNOFF * 2; c.stroke();
    path(); c.strokeStyle = '#e8e8e8'; c.lineWidth = ROAD + 12; c.stroke();
    path(); c.strokeStyle = '#e03a3a'; c.lineWidth = ROAD + 12; c.setLineDash([16, 16]); c.stroke(); c.setLineDash([]);
    path(); c.strokeStyle = th.road; c.lineWidth = ROAD; c.stroke();
    path(); c.strokeStyle = 'rgba(255,255,255,.04)'; c.lineWidth = ROAD * 0.6; c.stroke();
    path(); c.strokeStyle = th.line; c.globalAlpha = 0.55; c.lineWidth = 3; c.setLineDash([22, 26]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    // start / finish line and sector marks
    const across = (i, draw) => { const p = T.pts[i], nx = -T.ty[i], ny = T.tx[i]; c.save(); c.translate(p[0], p[1]); c.rotate(Math.atan2(ny, nx)); draw(); c.restore(); };
    across(0, () => { for (let a = 0; a < 12; a++) for (let b = 0; b < 2; b++) { c.fillStyle = (a + b) % 2 ? '#111' : '#fff'; c.fillRect(-ROAD / 2 + a * (ROAD / 12), -8 + b * 8, ROAD / 12, 8); } });
    for (const u of [1 / 3, 2 / 3]) across(T.at(u), () => { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-ROAD / 2, -1.5, ROAD, 3); });
    // ramps and oil are painted on the road
    for (const r of T.rampList) across(r.i, () => { for (let a = 0; a < 8; a++) { c.fillStyle = a % 2 ? '#1a1a1a' : '#ffc83d'; c.fillRect(-ROAD / 2 + a * (ROAD / 8), -14, ROAD / 8, 28); } c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-ROAD / 2, -14, ROAD, 4); });
    for (const o of T.oils) { const g = c.createRadialGradient(o.x - 4, o.y - 4, 2, o.x, o.y, o.r); g.addColorStop(0, '#2b2540'); g.addColorStop(0.5, '#120f1c'); g.addColorStop(1, 'rgba(10,10,15,.6)'); c.fillStyle = g; c.beginPath(); c.ellipse(o.x, o.y, o.r, o.r * 0.72, 0.5, 0, 7); c.fill(); c.strokeStyle = 'rgba(160,120,255,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(o.x - 5, o.y - 3, o.r * 0.35, 0, 4); c.stroke(); }
    return cv;
  }
  deco(c, kind, x, y, rnd) {
    if (kind === 'building') { const w = 30 + rnd() * 40, h = 30 + rnd() * 40; c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 6, y + 6, w, h); c.fillStyle = ['#8b93b8', '#a3aac8', '#6f789e'][Math.floor(rnd() * 3)]; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(255,240,180,.5)'; for (let i = 4; i < w - 6; i += 9) for (let j = 4; j < h - 6; j += 9) if (rnd() < 0.5) c.fillRect(x + i, y + j, 4, 4); }
    else if (kind === 'cactus') { c.fillStyle = rnd() < 0.5 ? '#3f7d3a' : '#8a6a4a'; if (c.fillStyle === '#3f7d3a') { c.fillRect(x, y, 6, 22); c.fillRect(x - 6, y + 6, 6, 4); c.fillRect(x - 6, y + 2, 3, 8); c.fillRect(x + 6, y + 10, 6, 4); c.fillRect(x + 9, y + 5, 3, 9); } else { c.beginPath(); c.ellipse(x, y, 14, 9, rnd(), 0, 7); c.fill(); } }
    else if (kind === 'crate') { const col = ['#e24a4a', '#2f8fd8', '#f2b233', '#3fae6a'][Math.floor(rnd() * 4)]; c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 4, y + 4, 52, 22); c.fillStyle = col; c.fillRect(x, y, 52, 22); c.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 4; i < 52; i += 6) c.fillRect(x + i, y, 2, 22); }
    else if (kind === 'neon') { const col = ['#ff6fa8', '#3ad1ff', '#b69cff', '#ffd766'][Math.floor(rnd() * 4)]; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 12; c.lineWidth = 2; c.strokeRect(x, y, 20 + rnd() * 30, 20 + rnd() * 30); c.shadowBlur = 0; }
    else if (kind === 'pine') { c.fillStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.ellipse(x + 4, y + 18, 12, 5, 0, 0, 7); c.fill(); c.fillStyle = '#2f6b4a'; c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x - 12, y + 14); c.lineTo(x + 12, y + 14); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x - 5, y - 6); c.lineTo(x + 5, y - 6); c.fill(); }
    else { c.fillStyle = ['#e24a4a', '#2f8fd8', '#f2b233'][Math.floor(rnd() * 3)]; c.fillRect(x, y, 40, 12); c.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 2; i < 40; i += 5) c.fillRect(x + i, y + 2, 2, 2); }
  }
  draw() {
    const c = this.ctx, S = this.view(), T = this.T, now = this.now(), z = this.zoom;
    const W = this.VW, H = this.VH;
    c.setTransform(this.S, 0, 0, this.S, 0, 0); c.fillStyle = T.theme.ground; c.fillRect(0, 0, W, H);
    if (!S) return;
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    c.save(); c.translate(W / 2 + sx, H / 2 + sy); c.scale(z, z); c.translate(-this.cam.x, -this.cam.y);
    // only the visible part of the big track images
    const vw = W / z, vh = H / z, x0 = Math.max(0, this.cam.x - vw / 2 - 20), y0 = Math.max(0, this.cam.y - vh / 2 - 20), w0 = Math.min(TW - x0, vw + 40), h0 = Math.min(TH - y0, vh + 40);
    if (w0 > 0 && h0 > 0) { c.drawImage(this.bg, x0, y0, w0, h0, x0, y0, w0, h0); c.drawImage(this.skid, x0 / 2, y0 / 2, w0 / 2, h0 / 2, x0, y0, w0, h0); }
    // boost pads (animated arrows), roadblocks, weapon boxes, traps
    for (const b of T.boostPads) { c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.ty, b.tx)); c.fillStyle = 'rgba(58,209,255,.25)'; c.fillRect(-22, -16, 44, 32); const ph = (now / 120) % 3; for (let i = 0; i < 3; i++) { c.fillStyle = `rgba(120,230,255,${(i + ph) % 3 < 1 ? 1 : 0.45})`; c.beginPath(); c.moveTo(-16 + i * 12, -10); c.lineTo(-6 + i * 12, 0); c.lineTo(-16 + i * 12, 10); c.lineTo(-11 + i * 12, 0); c.fill(); } c.restore(); }
    for (const b of T.blockList) { const p = blockPos(T, b, now); c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(b.ty, b.tx) + Math.PI / 2); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(-26, -7, 56, 18); for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff4d4d'; c.fillRect(-28 + i * 9.3, -9, 9.3, 16); } c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(-24, -11, 3, 0, 7); c.arc(24, -11, 3, 0, 7); c.fill(); c.restore(); }
    if (S.weapons && S.phase !== 'lobby') for (const b of T.boxes) {
      const at = S.pickAt[b.k] != null ? S.pickAt[b.k] : S.startAt; if (now < at) continue;
      const r = now / 400 + b.k; c.save(); c.translate(b.x, b.y + Math.sin(r * 2) * 2); c.rotate(r * 0.6);
      const g = c.createLinearGradient(-9, -9, 9, 9); g.addColorStop(0, '#ff6fa8'); g.addColorStop(0.5, '#ffd766'); g.addColorStop(1, '#3ad1ff'); c.fillStyle = g; c.globalAlpha = 0.9; c.fillRect(-9, -9, 18, 18); c.globalAlpha = 1;
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(-9, -9, 18, 18); c.rotate(-r * 0.6); c.fillStyle = '#fff'; c.font = 'bold 12px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 1); c.textBaseline = 'alphabetic'; c.restore();
    }
    for (const q of this.traps) { const p = 0.6 + Math.sin(now / 90) * 0.4; c.fillStyle = `rgba(124,212,255,${0.25 * p})`; c.beginPath(); c.arc(q.x, q.y, 16, 0, 7); c.fill(); c.strokeStyle = '#7cd4ff'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + now / 300; c.lineTo(q.x + Math.cos(a) * (i % 2 ? 6 : 11), q.y + Math.sin(a) * (i % 2 ? 6 : 11)); } c.closePath(); c.stroke(); }
    // smoke under cars
    for (const q of this.parts) if (q.grow) { c.globalAlpha = Math.max(0, q.life / 50); c.fillStyle = q.c; c.beginPath(); c.arc(q.x, q.y, q.r + (50 - q.life) * q.grow, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    const cars = (this.carsCache || []).slice().sort((a, b) => (a.z || 0) - (b.z || 0));
    for (const car of cars) this.drawCar(car, now);
    for (const q of this.missiles) { c.save(); c.translate(q.x, q.y); c.rotate(q.h); c.fillStyle = '#e8e8e8'; c.fillRect(-7, -2.5, 12, 5); c.fillStyle = '#ff4d4d'; c.beginPath(); c.moveTo(5, -2.5); c.lineTo(9, 0); c.lineTo(5, 2.5); c.fill(); c.fillStyle = 'rgba(255,160,60,.9)'; c.beginPath(); c.arc(-9, 0, 3 + Math.random() * 1.5, 0, 7); c.fill(); c.restore(); }
    for (const q of this.parts) if (!q.grow) { c.globalAlpha = Math.max(0, Math.min(1, q.life / 20)); c.fillStyle = q.c; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.font = 'bold 10px Inter, sans-serif'; c.textAlign = 'center';
    for (const q of this.pops) { c.globalAlpha = Math.min(1, q.life / 30); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(q.text, q.x, q.y); c.fillStyle = q.color || '#fff'; c.fillText(q.text, q.x, q.y); }
    c.globalAlpha = 1; c.restore();
    this.hud(S, now, cars);
  }
  drawCar(car, now) {
    const c = this.ctx, col = teamColor(car.team), z = car.z || 0, cls = car.cls || 'speed', sc = 1 + z / 70;
    c.save(); c.translate(car.x + z * 0.5, car.y + z * 0.9); c.rotate(car.h); c.fillStyle = `rgba(0,0,0,${0.35 - Math.min(0.2, z / 120)})`; c.beginPath(); c.roundRect(-14, -8, 28, 16, 5); c.fill(); c.restore();
    c.save(); c.translate(car.x, car.y - z * 0.4); c.rotate(car.h); c.scale(sc, sc);
    if (car.nb) { const fl = 6 + Math.random() * 7; const g = c.createLinearGradient(-14, 0, -14 - fl, 0); g.addColorStop(0, '#fff6b0'); g.addColorStop(0.4, '#ff9a3d'); g.addColorStop(1, 'rgba(255,60,60,0)'); c.fillStyle = g; for (const y of [-4, 4]) { c.beginPath(); c.moveTo(-13, y - 2.5); c.lineTo(-14 - fl, y); c.lineTo(-13, y + 2.5); c.fill(); } }
    c.fillStyle = '#15171f'; for (const [x, y] of [[-8, -8], [7, -8], [-8, 5.5], [7, 5.5]]) c.fillRect(x - 2.5, y, 6, 2.5);   // wheels
    const g = c.createLinearGradient(0, -7, 0, 7); g.addColorStop(0, shade(col, 35)); g.addColorStop(1, shade(col, -30)); c.fillStyle = g;
    c.beginPath();
    if (cls === 'speed') { c.moveTo(15, 0); c.quadraticCurveTo(12, -6, 4, -6.5); c.lineTo(-12, -6); c.lineTo(-13, 6); c.lineTo(4, 6.5); c.quadraticCurveTo(12, 6, 15, 0); }
    else if (cls === 'drift') { c.roundRect(-13, -7.5, 27, 15, 4); }
    else { c.roundRect(-13, -8, 25, 16, 2.5); }
    c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(-12, -1.2, cls === 'ram' ? 22 : 24, 2.4);   // stripe
    c.fillStyle = '#1d2a44'; c.beginPath(); c.roundRect(cls === 'speed' ? 0 : -1, -4.8, 7, 9.6, 2); c.fill();   // windscreen
    c.fillStyle = 'rgba(150,200,255,.5)'; c.fillRect(cls === 'speed' ? 1 : 0, -4, 2, 8);
    if (cls === 'drift') { c.fillStyle = shade(col, -45); c.fillRect(-15, -8, 3, 16); }   // spoiler
    if (cls === 'ram') { c.fillStyle = '#c9ced6'; c.fillRect(12, -8, 3.5, 16); c.fillStyle = '#8b93a5'; for (let y = -6; y < 7; y += 4) c.fillRect(12.5, y, 2.5, 2); }   // bull bar
    c.fillStyle = '#fff6c2'; c.fillRect(cls === 'ram' ? 10 : 12, -5.5, 2, 2); c.fillRect(cls === 'ram' ? 10 : 12, 3.5, 2, 2);
    c.rotate(-car.h); const img = avatarImg(car.avatar);
    if (img) { c.save(); c.beginPath(); c.arc(-3, 0, 4, 0, 7); c.clip(); c.drawImage(img, -7, -4, 8, 8); c.restore(); }
    if (car.sh) { c.strokeStyle = `rgba(124,212,255,${0.6 + Math.sin(now / 100) * 0.3})`; c.lineWidth = 1.8; c.beginPath(); c.arc(0, 0, 19, 0, 7); c.stroke(); c.fillStyle = 'rgba(124,212,255,.12)'; c.fill(); }
    c.restore();
    const name = String(car.name || '').split(/\s+/)[0].slice(0, 12); c.font = 'bold 8px Inter, sans-serif'; c.textAlign = 'center'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.75)';
    c.strokeText(name, car.x, car.y - 20 - z * 0.4); c.fillStyle = car.me ? '#fff' : col; c.fillText(name, car.x, car.y - 20 - z * 0.4);
  }
  hud(S, now, cars) {
    const c = this.ctx, W = this.VW, H = this.VH, m = this.me;
    const order = cars.slice().sort((a, b) => (b.f ? 1e9 : 0) + b.prog - ((a.f ? 1e9 : 0) + a.prog));
    // finished drivers keep their finishing order from the log
    const fin = S.rank.filter((p) => S.res[p.pid].finishedAt).map((p) => p.pid), place = (pid) => { const i = fin.indexOf(pid); return i >= 0 ? i : fin.length + order.filter((x) => !fin.includes(x.pid)).findIndex((x) => x.pid === pid); };
    const box = (x, y, w, h) => { c.fillStyle = 'rgba(10,15,36,.62)'; c.beginPath(); c.roundRect(x, y, w, h, 7); c.fill(); };
    if (m) {
      const pos = place(this.pid) + 1, total = cars.length || 1;
      box(6, 6, 88, 44); c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = 'bold 22px Sora, Inter, sans-serif'; c.fillText(`P${pos}`, 13, 31); c.font = 'bold 10px Inter, sans-serif'; c.fillStyle = '#a9b2d6'; c.fillText(`/${total}`, 13 + c.measureText(`P${pos}`).width * 2.25, 31);
      c.font = 'bold 9px Inter, sans-serif'; c.fillStyle = '#ffd766'; c.fillText(`LAP ${Math.min(S.laps, m.laps + 1)}/${S.laps}`, 13, 44);
      const cur = m.lapStart != null && S.phase === 'racing' && !m.finished ? now - m.lapStart : null;
      box(100, 6, 128, 44); c.fillStyle = '#fff'; c.font = 'bold 13px Inter, sans-serif'; c.fillText(cur != null ? fmt(cur) : m.finished ? 'FINISHED' : '0.00', 108, 24);
      c.font = '9px Inter, sans-serif'; c.fillStyle = '#a9b2d6'; c.fillText(`Best ${fmt(this.best)}`, 108, 38); if (this.lastLap) c.fillText(`Last ${fmt(this.lastLap.ms)}`, 168, 38);
      const sp = this.splitShow; if (sp && performance.now() - sp.at < 3500) { box(234, 6, 92, 22); c.font = 'bold 9px Inter, sans-serif'; c.fillStyle = sp.delta == null ? '#fff' : sp.delta <= 0 ? '#c084fc' : '#ffc83d'; c.fillText(`S${sp.i + 1} ${fmt(sp.ms)}${sp.delta != null ? ` ${sp.delta <= 0 ? '−' : '+'}${(Math.abs(sp.delta) / 1000).toFixed(2)}` : ''}`, 240, 21); }
      // speed, nitro, drift charge, item (top-left under the position when the touch controls are on)
      const spd = Math.round(Math.hypot(m.vx, m.vy) * 28), by = this.o.auto ? 56 + 46 : H;
      box(6, by - 46, 170, 40); c.fillStyle = '#fff'; c.font = 'bold 16px Sora, Inter, sans-serif'; c.fillText(`${spd}`, 14, by - 20); c.font = 'bold 7px Inter, sans-serif'; c.fillStyle = '#a9b2d6'; c.fillText('KM/H', 14, by - 11);
      c.fillStyle = '#333a55'; c.fillRect(60, by - 38, 70, 6); c.fillStyle = m.nitroOn ? '#ffb020' : '#ff6b3d'; c.fillRect(60, by - 38, 0.7 * m.nitro, 6); c.fillStyle = '#fff'; c.fillText('NITRO', 60, by - 26);
      c.fillStyle = '#333a55'; c.fillRect(60, by - 22, 70, 5); c.fillStyle = m.charge > 0.6 ? '#ffb020' : '#3ad1ff'; c.fillRect(60, by - 22, 70 * m.charge, 5); c.fillStyle = '#fff'; c.fillText('DRIFT', 60, by - 10);
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.strokeRect(138, by - 40, 30, 30); if (m.item) { c.font = '18px serif'; c.textAlign = 'center'; c.fillText(ITEM_ICON[m.item], 153, by - 18); c.textAlign = 'left'; }
      if (m.wrong > 50 && !m.finished) { c.fillStyle = 'rgba(200,20,20,.85)'; c.beginPath(); c.roundRect(W / 2 - 70, H / 2 - 40, 140, 30, 8); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 14px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText('WRONG WAY ↺', W / 2, H / 2 - 20); }
      if (m.finished) { c.fillStyle = 'rgba(10,15,36,.75)'; c.beginPath(); c.roundRect(W / 2 - 100, 56, 200, 30, 8); c.fill(); c.fillStyle = '#ffd766'; c.font = 'bold 13px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(`🏁 Finished P${place(this.pid) + 1}${this.followOthers ? ' · watching live' : ''}`, W / 2, 76); }
      if (this.lastLap && performance.now() - this.lastLap.at < 2500 && !m.finished) { c.fillStyle = this.lastLap.pb ? '#c084fc' : '#fff'; c.font = 'bold 14px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(`Lap ${fmt(this.lastLap.ms)}${this.lastLap.pb ? ' ⚡ best' : ''}`, W / 2, 76); }
    } else if (this.watching) { box(6, 6, 190, 22); c.fillStyle = '#fff'; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left'; c.fillText(`👁 Watching ${String(this.watching.name).split(/\s+/)[0]} · P${place(this.watching.pid) + 1} · lap ${Math.min(S.laps, (this.watching.lp || 0) + 1)}/${S.laps}`, 12, 21); }
    // the clock
    if (S.phase === 'racing') { const left = Math.max(0, Math.ceil((S.endAt - now) / 1000)); c.textAlign = 'center'; c.font = 'bold 10px Inter, sans-serif'; c.fillStyle = left <= 30 ? '#ff6b6b' : '#fff'; c.fillText(`⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, H - 10); }
    // minimap with every car
    if (this.minimap) {
      const mw = Math.min(130, W * 0.24), k = mw / TW, mh = TH * k, mx = W - mw - 6, my = 6;
      c.fillStyle = 'rgba(10,15,36,.55)'; c.beginPath(); c.roundRect(mx - 3, my - 3, mw + 6, mh + 6, 6); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.beginPath(); this.T.pts.forEach(([x, y], i) => (i % 4 === 0 ? (i ? c.lineTo(mx + x * k, my + y * k) : c.moveTo(mx + x * k, my + y * k)) : null)); c.closePath(); c.stroke();
      const p0 = this.T.pts[0]; c.fillStyle = '#fff'; c.fillRect(mx + p0[0] * k - 2, my + p0[1] * k - 2, 4, 4);
      for (const car of cars) { c.fillStyle = teamColor(car.team); c.beginPath(); c.arc(mx + car.x * k, my + car.y * k, car.me ? 3.4 : 2.6, 0, 7); c.fill(); if (car.me) { c.strokeStyle = '#fff'; c.lineWidth = 1; c.stroke(); } }
    }
  }
}
export const TURBO_VIEW = { h: 340, maxW: 820 };
export { turboItem, BOX_EVERY };
