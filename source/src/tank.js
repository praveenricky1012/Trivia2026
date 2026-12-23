// Tank Fire: the playable arena. Each device drives its own tank (fixed 60 Hz steps on requestAnimationFrame),
// shares its position 12× a second, and draws everyone else smoothly ~110 ms in the past between the last two
// updates (snapshot interpolation). Shells are shared as "fired at time t from x,y at angle a" and simulated on
// every device; each device decides only damage to its OWN tank and reports its destruction (the kill) to the log.
// Crates, barrels and power-ups come from the shared log, so everyone sees the same arena.
import { buildArena, TILE, TCOLS, TROWS } from './tankmaps.js';
import { tankStorm, TANK_TEAMS, tankItem } from './boards.js';
import { sfx } from './sfx.js';

const STEP = 1000 / 60, R = 10, MAXHP = 100, MAG = 5, RELOAD_MS = 1600, COOL_MS = 330, SPEED = 1.9, SHELL_V = 6.2, SHELL_LIFE = 95, RESPAWN_MS = 3000;
const SPAWN_SHIELD = 2200, PAD_HEAL_EVERY = 8, BARREL_R = 64, MISSILE_R = 46, NET_MS = 80, INTERP_MS = 110;
const DMG = { shell: 25, missile: 60, boom: 70 };
const SPECIALS = { missile: { uses: 3, icon: '🚀', name: 'Missiles' }, triple: { uses: 1, icon: '🔱', name: 'Triple shot' }, shield: { uses: 1, icon: '🛡️', name: 'Shield' }, speed: { uses: 1, icon: '⚡', name: 'Turbo' } };
export const ITEM_ICON = { missile: '🚀', triple: '🔱', shield: '🛡️', speed: '⚡', repair: '🔧' };
const rid = () => Math.random().toString(36).slice(2, 10);
const teamColor = (t) => (TANK_TEAMS.find((x) => x.id === t) || TANK_TEAMS[0]).color;
const ang = (a) => Math.round(a * 100) / 100;
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const avatarCache = new Map();
function avatarImg(a) {
  if (!a || !String(a).startsWith('data:')) return null;
  if (!avatarCache.has(a)) { const im = new Image(); im.src = a; avatarCache.set(a, im); }
  const im = avatarCache.get(a); return im.complete && im.naturalWidth ? im : null;
}

// ---- pure helpers (shared by the game and the tests)
export function tileAt(A, broken, booms, px, py) {
  const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
  if (x < 0 || y < 0 || x >= TCOLS || y >= TROWS) return '#';
  const ch = A.grid[y][x], id = y * TCOLS + x;
  if (ch === 'c' && broken[id]) return '.';
  if (ch === 'b' && booms[id]) return '.';
  return ch;
}
const blocksTank = (ch) => ch === '#' || ch === 'S' || ch === 'c' || ch === 'b' || ch === '~';
export function tankHits(A, broken, booms, x, y) {   // does a tank centred at x,y overlap anything solid?
  for (const [dx, dy] of [[-R, -R], [R, -R], [-R, R], [R, R], [0, -R], [0, R], [-R, 0], [R, 0]]) if (blocksTank(tileAt(A, broken, booms, x + dx * 0.9, y + dy * 0.9))) return true;
  return false;
}
// advance one shell by one step; returns what happened: null | {k:'wall'|'steel'|'crate'|'barrel'|'out', id?}
export function stepShell(A, broken, booms, b) {
  const sub = 3;
  for (let i = 0; i < sub; i++) {
    const nx = b.x + b.vx / sub, ny = b.y + b.vy / sub;
    if (nx < 0 || ny < 0 || nx >= A.w || ny >= A.h) return { k: 'out' };
    const ch = tileAt(A, broken, booms, nx, ny);
    if (ch === 'S' && b.kind !== 'missile' && b.bounces < 2) {
      const cx = tileAt(A, broken, booms, nx, b.y) === 'S', cy = tileAt(A, broken, booms, b.x, ny) === 'S';
      if (cx || !cy) b.vx = -b.vx; if (cy || !cx) b.vy = -b.vy; b.bounces++; return { k: 'steel', bounce: true };
    }
    if (ch === '#' || ch === 'S') return { k: ch === 'S' ? 'steel' : 'wall' };
    const id = Math.floor(ny / TILE) * TCOLS + Math.floor(nx / TILE);
    if (ch === 'c') return { k: 'crate', id };
    if (ch === 'b') return { k: 'barrel', id };
    b.x = nx; b.y = ny;
  }
  return null;
}

export class TankGame {
  // opts: { room, pid, me: {name, avatar, team} | null (spectator), arena, view: () => S, watch: () => pid | null, onHud(hud) }
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.o = opts; this.room = opts.room; this.pid = opts.pid;
    this.A = buildArena(opts.arena); this.VW = 560; this.VH = 330; this.S = 2;
    this.bullets = []; this.parts = []; this.rings = []; this.pops = []; this.remote = new Map(); this.crateHp = {}; this.localBroken = {}; this.localBooms = {};
    this.seenBooms = new Set(); this.gotN = 0; this.sentPick = new Set(); this.shake = 0; this.hurtFlash = 0; this.hurtFrom = null; this.cam = { x: this.A.w / 2, y: this.A.h / 2 };
    this.input = { mx: 0, my: 0, ax: 0, ay: 0, aim: false, fire: false, special: false, reload: false, mouse: null };
    this.keys = new Set(); this.me = null; this.lastNet = 0; this.frame = 0; this.minimap = true;
    if (opts.me) this.spawn(true);
    this.bg = this.paintStatic();
    this.onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
      const k = e.key.toLowerCase(), down = e.type === 'keydown';
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
      if (down) this.keys.add(k); else this.keys.delete(k);
      if (down && !e.repeat && (k === ' ' || k === 'f' || k === 'j' || k === 'k')) this.fire('shell');   // a quick tap still fires
      if (down && k === 'r') this.reload();
      if (down && !e.repeat && (k === 'e' || k === 'q' || k === 'shift')) this.useSpecial();
      if (down && k === 'm') this.minimap = !this.minimap;
    };
    this.onMove = (e) => { const r = this.c.getBoundingClientRect(); this.input.mouse = { x: (e.clientX - r.left) / r.width * this.VW, y: (e.clientY - r.top) / r.height * this.VH }; };
    this.onDown = (e) => { if (e.pointerType === 'mouse') { this.onMove(e); if (e.button === 0) this.input.mfire = true; } };
    this.onUp = (e) => { if (e.pointerType === 'mouse') this.input.mfire = false; };
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey);
    canvas.addEventListener('pointermove', this.onMove); canvas.addEventListener('pointerdown', this.onDown); addEventListener('pointerup', this.onUp);
    this.unsub = this.room.net.sub('a', (m) => m && this.onNet(m));
    this.last = performance.now(); this.acc = 0; this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  destroy() {
    cancelAnimationFrame(this.raf); this.unsub && this.unsub();
    removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); removeEventListener('pointerup', this.onUp);
    this.c.removeEventListener('pointermove', this.onMove); this.c.removeEventListener('pointerdown', this.onDown);
  }
  resize(vw, scale) { this.VW = vw; this.S = scale; this.VH = Math.round(this.c.height / scale); }
  now() { return this.room.now(); }
  view() { return this.o.view(); }
  broken() { const S = this.view(); return { ...(S ? S.broken : {}), ...this.localBroken }; }
  booms() { const S = this.view(); return { ...(S ? S.booms : {}), ...this.localBooms }; }

  // ---- my tank
  spawn(first) {
    const sp = this.A.spawns[this.o.me.team] || this.A.spawns.A, p = sp[Math.floor(Math.random() * sp.length)];
    const face = Math.atan2(this.A.h / 2 - p.y, this.A.w / 2 - p.x);
    this.me = { x: p.x, y: p.y, a: face, g: face, hp: MAXHP, alive: true, ammo: MAG, reloadUntil: 0, cool: 0, shieldUntil: this.now() + SPAWN_SHIELD, speedUntil: 0, tripleUntil: 0, special: null, killedBy: null, respawnAt: 0, healTick: 0 };
    if (!first) { sfx('tank', 'respawn'); this.burst(p.x, p.y, ['#fff', teamColor(this.o.me.team)], 18, 2.5); }
  }
  reload() { const m = this.me; if (!m || !m.alive || m.ammo === MAG || m.reloadUntil > this.now()) return; m.reloadUntil = this.now() + RELOAD_MS; sfx('tank', 'reload'); }
  useSpecial() {
    const m = this.me; if (!m || !m.alive || !m.special || !this.fighting()) return;
    const sp = m.special, now = this.now();
    if (sp.kind === 'missile') { this.fire('missile'); sp.uses--; }
    else if (sp.kind === 'triple') { m.tripleUntil = now + 10000; sp.uses--; sfx('tank', 'special'); this.pop(m.x, m.y - 20, 'Triple shot! 🔱', '#ffd766'); }
    else if (sp.kind === 'shield') { m.shieldUntil = now + 5000; sp.uses--; sfx('tank', 'shield'); }
    else if (sp.kind === 'speed') { m.speedUntil = now + 7000; sp.uses--; sfx('tank', 'special'); this.pop(m.x, m.y - 20, 'Turbo! ⚡', '#3ad1ff'); }
    if (sp.uses <= 0) m.special = null;
  }
  fighting() { const S = this.view(); return S && S.phase === 'battle'; }
  fire(kind = 'shell') {
    const m = this.me, now = this.now(); if (!m || !m.alive || !this.fighting()) return;
    if (kind === 'shell') {
      if (now < m.cool || now < m.reloadUntil) return;
      if (m.ammo <= 0) { this.reload(); sfx('tank', 'empty'); return; }
      m.ammo--; m.cool = now + COOL_MS; if (!m.ammo) setTimeout(() => this.reload(), 150);
    }
    const spread = kind === 'shell' && m.tripleUntil > now ? [-0.18, 0, 0.18] : [0];
    for (const d of spread) {
      const a = m.g + d, x = m.x + Math.cos(a) * 16, y = m.y + Math.sin(a) * 16, id = rid();
      this.addShell({ id, owner: this.pid, team: this.o.me.team, x, y, a, kind });
      this.room.net.pub('a', { id: 'sh' + id, t: 'sh', pid: this.pid, b: id, x: Math.round(x), y: Math.round(y), a: ang(a), k: kind === 'missile' ? 'm' : 's', at: Math.round(now) });
    }
    this.flash(m.x + Math.cos(m.g) * 18, m.y + Math.sin(m.g) * 18, m.g); this.shake = Math.max(this.shake, kind === 'missile' ? 5 : 2.5);
    sfx('tank', kind === 'missile' ? 'missile' : 'fire');
  }
  addShell({ id, owner, team, x, y, a, kind, advance = 0 }) {
    if (this.bullets.some((b) => b.id === id)) return;
    const v = kind === 'missile' ? SHELL_V * 0.8 : SHELL_V;
    const b = { id, owner, team, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: SHELL_LIFE, bounces: 0, kind, trail: [] };
    const steps = Math.min(20, Math.floor(advance / STEP));   // catch up on network delay
    for (let i = 0; i < steps && b.life > 0; i++) { if (this.stepBullet(b)) { b.dead = true; break; } }
    if (!b.dead) this.bullets.push(b);
  }
  hurt(dmg, by, w, fromX, fromY) {
    const m = this.me, now = this.now(); if (!m || !m.alive || m.shieldUntil > now || !this.fighting()) return;
    m.hp -= dmg; this.hurtFlash = 1; this.hurtFrom = fromX != null ? Math.atan2(fromY - m.y, fromX - m.x) : null; this.shake = Math.max(this.shake, 6); sfx('tank', 'hurt');
    this.pop(m.x, m.y - 18, `-${dmg}`, '#ff6b6b');
    if (m.hp <= 0) {
      m.hp = 0; m.alive = false; m.respawnAt = now + RESPAWN_MS; m.killedBy = by; this.explode(m.x, m.y, 1.4); sfx('tank', 'boom');
      this.room.act('kill', { by: by || null, w: w || 'shell' });
      this.sendState(true);
    }
  }

  // ---- network
  onNet(m) {
    if (m.pid === this.pid) return;
    if (m.t === 'tk') {
      let r = this.remote.get(m.pid); if (!r) { r = { buf: [] }; this.remote.set(m.pid, r); }
      const wasAlive = r.buf.length ? r.buf[r.buf.length - 1].al : true;
      r.buf.push({ t: performance.now(), x: m.x, y: m.y, a: m.a, g: m.g, hp: m.hp, al: !!m.al, sh: !!m.sh }); if (r.buf.length > 12) r.buf.shift();
      if (wasAlive && !m.al) { this.explode(m.x, m.y, 1.3); this.near(m.x, m.y) ? sfx('tank', 'boom') : null; }
    } else if (m.t === 'sh') {
      const S = this.view(); const owner = S && S.players.find((p) => p.pid === m.pid); if (!owner) return;
      const kind = m.k === 'm' ? 'missile' : 'shell';
      this.addShell({ id: m.b, owner: m.pid, team: owner.team, x: m.x, y: m.y, a: m.a, kind, advance: Math.max(0, Math.min(300, this.now() - m.at)) });
      this.flash(m.x + Math.cos(m.a) * 2, m.y + Math.sin(m.a) * 2, m.a);
      if (this.near(m.x, m.y)) sfx('tank', kind === 'missile' ? 'missile' : 'fireFar');
    }
  }
  near(x, y) { return Math.abs(x - this.cam.x) < this.VW * 0.7 && Math.abs(y - this.cam.y) < this.VH * 0.8; }
  sendState(force) {
    const m = this.me; if (!m) return; const t = performance.now(); if (!force && t - this.lastNet < NET_MS) return; this.lastNet = t;
    this.room.net.pub('a', { id: rid(), t: 'tk', pid: this.pid, x: Math.round(m.x), y: Math.round(m.y), a: ang(m.a), g: ang(m.g), hp: Math.max(0, Math.round(m.hp)), al: m.alive ? 1 : 0, sh: m.shieldUntil > this.now() ? 1 : 0 });
  }
  // where another tank is drawn now: ~110 ms in the past, between two updates
  remoteState(pid) {
    const r = this.remote.get(pid); if (!r || !r.buf.length) return null;
    const t = performance.now() - INTERP_MS, b = r.buf;
    if (t - b[b.length - 1].t > 3000) return null;   // gone quiet
    let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
    const p1 = b[i], p0 = b[i - 1] || p1;
    if (p1.t <= t || p0 === p1) return { ...p1 };
    const k = Math.max(0, Math.min(1, (t - p0.t) / (p1.t - p0.t)));
    if (!p0.al && p1.al) return { ...p1 };   // respawned: jump
    return { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k, a: lerpA(p0.a, p1.a, k), g: lerpA(p0.g, p1.g, k), hp: p1.hp, al: p1.al, sh: p1.sh };
  }
  tanks() {   // everyone to draw: [{pid, name, team, avatar, x, y, a, g, hp, al, sh, me}]
    const S = this.view(); if (!S) return [];
    const out = [];
    for (const p of S.players) {
      if (p.pid === this.pid && this.me) { const m = this.me; out.push({ ...p, x: m.x, y: m.y, a: m.a, g: m.g, hp: m.hp, al: m.alive, sh: m.shieldUntil > this.now(), me: true }); continue; }
      const st = this.remoteState(p.pid); if (st) out.push({ ...p, ...st });
    }
    return out;
  }

  // ---- simulation
  loop(t) {
    const dt = Math.min(250, t - this.last); this.last = t; this.acc += dt;
    while (this.acc >= STEP) { this.tick(); this.acc -= STEP; }
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  }
  stepBullet(b) {
    const br = this.broken(), bo = this.booms();
    const hit = stepShell(this.A, br, bo, b); b.life--;
    if (b.life <= 0) return true;
    if (hit) {
      if (hit.bounce) { this.spark(b.x, b.y, '#ffe08a'); if (this.near(b.x, b.y)) sfx('tank', 'ricochet'); return false; }
      this.impact(b, hit); return true;
    }
    // tanks
    for (const tk of this.tanksCache || []) {
      if (!tk.al || tk.pid === b.owner || Math.hypot(tk.x - b.x, tk.y - b.y) > R + 3) continue;
      const friendly = tk.team === b.team && !(this.view() || {}).ff;
      if (friendly) continue;
      if (tk.me) { if (b.kind === 'missile') this.splash(b); else this.hurt(DMG.shell, b.owner, 'shell', b.x - b.vx * 4, b.y - b.vy * 4); }
      else { if (b.owner === this.pid && !tk.sh) { this.pop(tk.x, tk.y - 18, `-${b.kind === 'missile' ? DMG.missile : DMG.shell}`, '#ffd766'); sfx('tank', 'hit'); } if (b.kind === 'missile') this.explode(b.x, b.y, 0.8); }
      this.spark(b.x, b.y, '#fff'); return true;
    }
    return false;
  }
  splash(b) {   // missile: damage to my tank by distance
    this.explode(b.x, b.y, 0.9); if (this.near(b.x, b.y)) sfx('tank', 'boom');
    const m = this.me; if (!m || !m.alive) return;
    const d = Math.hypot(m.x - b.x, m.y - b.y), friendly = b.team === this.o.me.team && !(this.view() || {}).ff && b.owner !== this.pid;
    if (d < MISSILE_R && !friendly) this.hurt(Math.round(DMG.missile * (1 - d / (MISSILE_R * 1.6))), b.owner === this.pid ? null : b.owner, 'missile', b.x, b.y);
  }
  impact(b, hit) {
    if (b.kind === 'missile') { this.splash(b); }
    else this.spark(b.x, b.y, '#ffcf6b');
    if (hit.k === 'crate') {
      this.crateHp[hit.id] = (this.crateHp[hit.id] == null ? 3 : this.crateHp[hit.id]) - (b.kind === 'missile' ? 3 : 1);
      this.burst(b.x, b.y, ['#a5753f', '#d9a86c'], 5, 1.5); if (this.near(b.x, b.y)) sfx('tank', 'crate');
      if (this.crateHp[hit.id] <= 0 && b.owner === this.pid && !this.localBroken[hit.id]) { this.localBroken[hit.id] = 1; this.room.act('crate', { id: hit.id }); this.burst(b.x, b.y, ['#a5753f', '#d9a86c', '#6b4b2a'], 16, 2.5); }
    } else if (hit.k === 'barrel' && b.owner === this.pid && !this.localBooms[hit.id]) { this.localBooms[hit.id] = { at: this.now(), by: this.pid }; this.room.act('boom', { id: hit.id, by: this.pid }); }
  }
  tick() {
    this.frame++;
    const S = this.view(); if (!S) return;
    const now = this.now();
    this.tanksCache = this.tanks();
    // explosions from the log (barrels): everyone sees them; my device applies damage to my tank
    for (const [id, bm] of Object.entries(S.booms || {})) {
      if (this.seenBooms.has(id)) continue; this.seenBooms.add(id);
      const x = (id % TCOLS) * TILE + TILE / 2, y = Math.floor(id / TCOLS) * TILE + TILE / 2;
      if (now - bm.at > 4000) continue;   // old news (joined late)
      this.explode(x, y, 1.6); this.shake = Math.max(this.shake, this.near(x, y) ? 9 : 0); sfx('tank', this.near(x, y) ? 'boom' : 'boomFar');
      const m = this.me;
      if (m && m.alive) { const d = Math.hypot(m.x - x, m.y - y); if (d < BARREL_R) this.hurt(Math.round(DMG.boom * (1 - d / (BARREL_R * 1.5))), bm.by === this.pid ? null : bm.by, 'boom', x, y); }
      if (bm.by === this.pid) for (const other of this.A.barrels) {   // chain reaction, credited to whoever lit the first one
        if (S.booms[other] || this.localBooms[other]) continue;
        const ox = (other % TCOLS) * TILE + TILE / 2, oy = Math.floor(other / TCOLS) * TILE + TILE / 2;
        if (Math.hypot(ox - x, oy - y) < BARREL_R) { this.localBooms[other] = { at: now, by: this.pid }; setTimeout(() => this.room.act('boom', { id: other, by: this.pid }), 180); }
      }
    }
    // power-ups I won: apply them
    const mine = (S.got && S.got[this.pid]) || [];
    while (this.gotN < mine.length) {
      const g = mine[this.gotN++]; const m = this.me; if (!m) continue;
      sfx('tank', 'pickup'); this.pop(m.x, m.y - 22, `${ITEM_ICON[g.kind]} ${g.kind === 'repair' ? '+50 HP' : SPECIALS[g.kind].name}`, '#7cf29c');
      if (g.kind === 'repair') m.hp = Math.min(MAXHP, m.hp + 50); else m.special = { kind: g.kind, uses: SPECIALS[g.kind].uses };
    }
    if (this.me) this.driveMe(S, now);
    for (const b of this.bullets) if (!b.dead) { b.trail.push([b.x, b.y]); if (b.trail.length > 6) b.trail.shift(); if (this.stepBullet(b)) b.dead = true; }
    this.bullets = this.bullets.filter((b) => !b.dead);
    // camera
    let focus = this.me && (this.me.alive || !this.o.watch) ? this.me : null;
    if (!focus) { const w = this.o.watch && this.o.watch(); const t = (this.tanksCache || []).find((x) => x.pid === w) || (this.tanksCache || []).find((x) => x.al); if (t) focus = t; this.watching = t || null; }
    else this.watching = null;
    if (focus) {
      const tx = Math.max(this.VW / 2, Math.min(this.A.w - this.VW / 2, focus.x)), ty = Math.max(this.VH / 2, Math.min(this.A.h - this.VH / 2, focus.y));
      this.cam.x += (tx - this.cam.x) * 0.14; this.cam.y += (ty - this.cam.y) * 0.14;
      if (this.VW >= this.A.w) this.cam.x = this.A.w / 2; if (this.VH >= this.A.h) this.cam.y = this.A.h / 2;
    }
    for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vx *= q.drag || 0.96; q.vy *= q.drag || 0.96; q.life--; }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const r of this.rings) r.life--; this.rings = this.rings.filter((r) => r.life > 0);
    for (const q of this.pops) { q.life--; q.y -= 0.35; } this.pops = this.pops.filter((q) => q.life > 0);
    if (this.shake) this.shake *= 0.86; if (this.shake < 0.2) this.shake = 0;
    if (this.hurtFlash) this.hurtFlash = Math.max(0, this.hurtFlash - 0.04);
  }
  driveMe(S, now) {
    const m = this.me, k = this.keys, inp = this.input;
    if (!m.alive) { if (S.phase === 'battle' && now >= m.respawnAt) this.spawn(false); this.sendState(); return; }
    if (S.phase !== 'battle') { m.ammo = MAG; this.sendState(); return; }
    if (m.reloadUntil && now >= m.reloadUntil) { m.reloadUntil = 0; m.ammo = MAG; }
    // move: keys or the left stick
    let mx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0), my = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (Math.abs(inp.mx) + Math.abs(inp.my) > 0.15) { mx = inp.mx; my = inp.my; }
    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag > 0.1) {
      const want = Math.atan2(my, mx); m.a = lerpA(m.a, want, 0.22);
      const onTile = tileAt(this.A, {}, {}, m.x, m.y);
      const sp = SPEED * mag * (onTile === 'm' ? 0.5 : 1) * (m.speedUntil > now ? 1.6 : 1);
      const vx = Math.cos(want) * sp, vy = Math.sin(want) * sp, br = this.broken(), bo = this.booms();
      if (!tankHits(this.A, br, bo, m.x + vx, m.y)) m.x += vx;
      if (!tankHits(this.A, br, bo, m.x, m.y + vy)) m.y += vy;
      if (this.frame % 4 === 0) this.parts.push({ x: m.x - Math.cos(m.a) * 9, y: m.y - Math.sin(m.a) * 9, vx: 0, vy: 0, life: 40, c: onTile === 'm' ? 'rgba(70,45,20,.5)' : 'rgba(0,0,0,.18)', r: 2.2, drag: 1 });
    }
    // other tanks push me out
    for (const t of this.tanksCache) { if (t.me || !t.al) continue; const d = Math.hypot(m.x - t.x, m.y - t.y); if (d < R * 2 && d > 0.1) { const push = (R * 2 - d) / 2, nx = (m.x - t.x) / d, ny = (m.y - t.y) / d; if (!tankHits(this.A, this.broken(), this.booms(), m.x + nx * push, m.y + ny * push)) { m.x += nx * push; m.y += ny * push; } } }
    // aim: mouse, right stick, or (on touch, no stick) the nearest enemy in sight
    if (inp.aim && Math.hypot(inp.ax, inp.ay) > 0.2) m.g = lerpA(m.g, Math.atan2(inp.ay, inp.ax), 0.35);
    else if (inp.mouse) m.g = Math.atan2(inp.mouse.y + this.cam.y - this.VH / 2 - m.y, inp.mouse.x + this.cam.x - this.VW / 2 - m.x);
    else if (inp.assist) { const foe = this.tanksCache.filter((t) => t.al && t.team !== this.o.me.team).map((t) => ({ t, d: Math.hypot(t.x - m.x, t.y - m.y) })).filter((o) => o.d < 260).sort((a, b) => a.d - b.d)[0]; m.g = lerpA(m.g, foe ? Math.atan2(foe.t.y - m.y, foe.t.x - m.x) : m.a, 0.2); }
    else if (mag > 0.1 && !inp.mouse) m.g = lerpA(m.g, m.a, 0.2);
    if (inp.fire || inp.mfire || k.has(' ') || k.has('f') || k.has('j') || k.has('k') || (inp.aim && Math.hypot(inp.ax, inp.ay) > 0.85)) this.fire('shell');
    if (inp.special) { inp.special = false; this.useSpecial(); }
    if (inp.reload) { inp.reload = false; this.reload(); }
    // repair pad
    if (tileAt(this.A, {}, {}, m.x, m.y) === 'r' && m.hp < MAXHP && ++m.healTick % PAD_HEAL_EVERY === 0) { m.hp = Math.min(MAXHP, m.hp + 2); if (m.healTick % 40 === 0) this.pop(m.x, m.y - 18, '+HP', '#7cf29c'); }
    // power-up spots
    for (const pk of this.A.picks) {
      const n = S.pickN[pk.k], key = pk.k + ':' + n;
      if (n == null || now < S.pickAt[pk.k] || this.sentPick.has(key)) continue;
      if (Math.hypot(m.x - pk.x, m.y - pk.y) < R + 10) { this.sentPick.add(key); this.room.act('pick', { k: pk.k, n }); }
    }
    // the storm
    const st = tankStorm(S, now, this.A.w, this.A.h);
    if (st && st.on && Math.hypot(m.x - st.x, m.y - st.y) > st.r && this.frame % 10 === 0) { this.hurt(2, null, 'storm'); if (this.frame % 60 === 0) sfx('tank', 'storm'); }
    this.sendState();
  }

  // ---- effects
  burst(x, y, cols, n, sp = 2) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = Math.random() * sp + 0.4; this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 22 + Math.random() * 20, c: cols[i % cols.length], r: 1.6 + Math.random() * 1.6 }); } }
  spark(x, y, c) { this.burst(x, y, [c, '#fff'], 6, 1.8); }
  flash(x, y, a) { this.parts.push({ x, y, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6, life: 5, c: 'rgba(255,230,140,.95)', r: 6, drag: 1 }); this.parts.push({ x, y, vx: Math.cos(a) * 0.4, vy: Math.sin(a) * 0.4, life: 26, c: 'rgba(180,180,180,.35)', r: 4, drag: 0.98 }); }
  explode(x, y, size = 1) {
    this.burst(x, y, ['#ffdd55', '#ff8a3d', '#ff4d4d', '#fff1a8'], Math.round(26 * size), 3.2 * size);
    for (let i = 0; i < 10 * size; i++) { const a = Math.random() * 7; this.parts.push({ x, y, vx: Math.cos(a) * 0.8, vy: Math.sin(a) * 0.8 - 0.3, life: 60 + Math.random() * 30, c: 'rgba(60,60,60,.45)', r: 5 + Math.random() * 5, drag: 0.97 }); }
    this.rings.push({ x, y, life: 22, max: 22, r: 50 * size });
  }
  pop(x, y, text, color) { this.pops.push({ x, y, text, color, life: 70 }); }

  // ---- drawing
  paintStatic() {   // floor, walls, steel, mud, water edges, repair pads: drawn once per arena
    const A = this.A, pal = A.pal, cv = document.createElement('canvas'); cv.width = A.w * 2; cv.height = A.h * 2;
    const c = cv.getContext('2d'); c.scale(2, 2);
    for (let y = 0; y < TROWS; y++) for (let x = 0; x < TCOLS; x++) {
      const ch = A.grid[y][x], px = x * TILE, py = y * TILE;
      c.fillStyle = (x + y) % 2 ? pal.floor : pal.floor2; c.fillRect(px, py, TILE, TILE);
      const n = (x * 73856093 ^ y * 19349663) >>> 0;
      c.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 3; i++) c.fillRect(px + ((n >> (i * 5)) % 22), py + ((n >> (i * 7 + 3)) % 22), 2, 2);
      if (ch === 'm') { c.fillStyle = pal.mud; c.beginPath(); c.ellipse(px + 12, py + 12, 13, 11, (n % 10) / 10, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.arc(px + 7 + (n % 8), py + 8, 2, 0, 7); c.fill(); }
      if (ch === 'r') { c.fillStyle = 'rgba(52,211,153,.25)'; c.fillRect(px + 1, py + 1, TILE - 2, TILE - 2); c.strokeStyle = '#34d399'; c.lineWidth = 1.5; c.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4); c.fillStyle = '#34d399'; c.fillRect(px + 10, py + 5, 4, 14); c.fillRect(px + 5, py + 10, 14, 4); }
      if (ch === '~') { c.fillStyle = '#2a7fb8'; c.fillRect(px, py, TILE, TILE); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(px, py, TILE, 2); }
      if (ch === '#') { c.fillStyle = pal.wall; c.fillRect(px, py, TILE, TILE); c.fillStyle = pal.edge; c.fillRect(px, py, TILE, 4); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(px, py + TILE - 3, TILE, 3); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(px + 11, py + 6, 1, TILE - 9); }
      if (ch === 'S') {
        const g = c.createLinearGradient(px, py, px + TILE, py + TILE); g.addColorStop(0, '#c9d1de'); g.addColorStop(1, '#7b8596'); c.fillStyle = g; c.fillRect(px, py, TILE, TILE);
        c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
        c.fillStyle = '#5b6474'; for (const [ox, oy] of [[4, 4], [20, 4], [4, 20], [20, 20]]) { c.beginPath(); c.arc(px + ox, py + oy, 1.4, 0, 7); c.fill(); }
      }
    }
    return cv;
  }
  draw() {
    const c = this.ctx, S = this.view(), A = this.A, now = this.now(), W = this.VW, H = this.VH;
    c.setTransform(this.S, 0, 0, this.S, 0, 0);
    c.fillStyle = '#0a0f24'; c.fillRect(0, 0, W, H);
    if (!S) return;
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const ox = Math.round(W / 2 - this.cam.x + sx), oy = Math.round(H / 2 - this.cam.y + sy);
    c.save(); c.translate(ox, oy);
    c.drawImage(this.bg, 0, 0, A.w, A.h);
    const br = this.broken(), bo = this.booms();
    // water shimmer, crates, barrels
    const x0 = Math.max(0, Math.floor((this.cam.x - W / 2) / TILE) - 1), x1 = Math.min(TCOLS, Math.ceil((this.cam.x + W / 2) / TILE) + 1);
    const y0 = Math.max(0, Math.floor((this.cam.y - H / 2) / TILE) - 1), y1 = Math.min(TROWS, Math.ceil((this.cam.y + H / 2) / TILE) + 1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const ch = A.grid[y][x], px = x * TILE, py = y * TILE, id = y * TCOLS + x;
      if (ch === '~') { c.fillStyle = 'rgba(255,255,255,.12)'; const w = Math.sin(now / 400 + x + y) * 4; c.fillRect(px + 4 + w, py + 9, 8, 1.5); c.fillRect(px + 10 - w, py + 16, 7, 1.5); }
      if (ch === 'c' && !br[id]) {
        const hp = this.crateHp[id] == null ? 3 : this.crateHp[id];
        c.fillStyle = '#8a5a2b'; c.fillRect(px + 1, py + 1, TILE - 2, TILE - 2); c.fillStyle = '#b07a42'; c.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        c.strokeStyle = '#6b4220'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + 3, py + 3); c.lineTo(px + TILE - 3, py + TILE - 3); c.moveTo(px + TILE - 3, py + 3); c.lineTo(px + 3, py + TILE - 3); c.stroke();
        if (hp < 3) { c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px + 6, py + 4); c.lineTo(px + 12, py + 12); c.lineTo(px + 9, py + 19); if (hp < 2) { c.moveTo(px + 18, py + 5); c.lineTo(px + 14, py + 14); } c.stroke(); }
      }
      if (ch === 'b' && !bo[id]) {
        c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(px + 13, py + 15, 9, 7, 0, 0, 7); c.fill();
        const g = c.createRadialGradient(px + 9, py + 9, 1, px + 12, py + 12, 10); g.addColorStop(0, '#ff8a6b'); g.addColorStop(1, '#c0281f'); c.fillStyle = g; c.beginPath(); c.arc(px + 12, py + 12, 9, 0, 7); c.fill();
        c.strokeStyle = '#ffd23f'; c.lineWidth = 2; c.beginPath(); c.arc(px + 12, py + 12, 6, 0, 7); c.stroke(); c.fillStyle = '#1a0507'; c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; c.fillText('!', px + 12, py + 14.5);
      }
      if (ch === 'b' && bo[id]) { c.fillStyle = 'rgba(20,10,5,.55)'; c.beginPath(); c.arc(px + 12, py + 12, 13, 0, 7); c.fill(); }
    }
    // power-ups
    for (const pk of A.picks) {
      if (S.phase !== 'battle' || S.pickN[pk.k] == null || now < S.pickAt[pk.k]) continue;
      const kind = this.itemAt(S, pk.k), bob = Math.sin(now / 250 + pk.k) * 2;
      c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.arc(pk.x, pk.y, 14 + Math.sin(now / 200) * 1.5, 0, 7); c.fill();
      c.fillStyle = 'rgba(10,15,36,.72)'; c.beginPath(); c.arc(pk.x, pk.y, 10.5, 0, 7); c.fill();
      c.strokeStyle = A.pal.accent; c.lineWidth = 2; c.beginPath(); c.arc(pk.x, pk.y, 11, 0, 7); c.stroke();
      c.font = '13px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ITEM_ICON[kind], pk.x, pk.y + bob); c.textBaseline = 'alphabetic';
    }
    // tracks + smoke under tanks
    for (const q of this.parts) if (q.drag === 1 && q.r < 3) { c.globalAlpha = Math.min(1, q.life / 30); c.fillStyle = q.c; c.fillRect(q.x - q.r, q.y - q.r, q.r * 2, q.r * 2); }
    c.globalAlpha = 1;
    for (const t of this.tanksCache || []) if (t.al) this.drawTank(t, now); else this.drawWreck(t);
    // shells
    for (const b of this.bullets) {
      c.strokeStyle = b.kind === 'missile' ? 'rgba(255,120,60,.6)' : 'rgba(255,230,150,.5)'; c.lineWidth = b.kind === 'missile' ? 3 : 2; c.beginPath(); b.trail.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineTo(b.x, b.y); c.stroke();
      c.fillStyle = b.kind === 'missile' ? '#ff6b3d' : '#fff3b0'; c.beginPath(); c.arc(b.x, b.y, b.kind === 'missile' ? 3.6 : 2.4, 0, 7); c.fill();
    }
    // particles, shockwaves, numbers
    for (const q of this.parts) if (!(q.drag === 1 && q.r < 3)) { c.globalAlpha = Math.max(0, Math.min(1, q.life / 25)); c.fillStyle = q.c; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    for (const r of this.rings) { const k = 1 - r.life / r.max; c.strokeStyle = `rgba(255,220,150,${0.6 * (1 - k)})`; c.lineWidth = 3 * (1 - k) + 0.5; c.beginPath(); c.arc(r.x, r.y, r.r * k, 0, 7); c.stroke(); }
    c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'center';
    for (const q of this.pops) { c.globalAlpha = Math.min(1, q.life / 30); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(q.text, q.x, q.y); c.fillStyle = q.color || '#fff'; c.fillText(q.text, q.x, q.y); }
    c.globalAlpha = 1;
    // the storm
    const st = tankStorm(S, now, A.w, A.h);
    if (st && st.on) {
      c.fillStyle = 'rgba(110,40,160,.32)'; c.beginPath(); c.rect(-50, -50, A.w + 100, A.h + 100); c.arc(st.x, st.y, st.r, 0, Math.PI * 2, true); c.fill('evenodd');
      c.strokeStyle = `rgba(200,120,255,${0.6 + Math.sin(now / 200) * 0.3})`; c.lineWidth = 3; c.beginPath(); c.arc(st.x, st.y, st.r, 0, 7); c.stroke();
    }
    c.restore();
    this.hud(S, now, st);
  }
  itemAt(S, k) { const n = S.pickN[k]; return tankItem(S.seed || '', k, n); }
  drawTank(t, now) {
    const c = this.ctx, col = teamColor(t.team);
    c.save(); c.translate(t.x, t.y);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(2, 3, 13, 11, 0, 0, 7); c.fill();
    c.rotate(t.a);
    c.fillStyle = '#1d2233'; c.fillRect(-12, -11, 24, 5); c.fillRect(-12, 6, 24, 5);   // treads
    c.fillStyle = 'rgba(255,255,255,.2)'; const off = ((t.x + t.y) / 2) % 4; for (let i = -12 + off; i < 12; i += 4) { c.fillRect(i, -11, 1.2, 5); c.fillRect(i, 6, 1.2, 5); }
    const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, shade(col, 30)); g.addColorStop(1, shade(col, -25)); c.fillStyle = g;
    c.beginPath(); c.roundRect(-11, -7, 22, 14, 3); c.fill(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.stroke();
    c.rotate(t.g - t.a);
    c.fillStyle = '#2a2f40'; c.fillRect(2, -2.2, 15, 4.4); c.fillStyle = shade(col, -40); c.fillRect(14, -2.8, 4, 5.6);
    c.fillStyle = shade(col, 10); c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.stroke();
    c.rotate(-t.g);
    const img = avatarImg(t.avatar);
    if (img) { c.save(); c.beginPath(); c.arc(0, 0, 5, 0, 7); c.clip(); c.drawImage(img, -5, -5, 10, 10); c.restore(); }
    else if (t.avatar && String(t.avatar).startsWith('e:')) { c.font = '8px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.avatar.slice(2), 0, 0.5); c.textBaseline = 'alphabetic'; }
    if (t.sh) { c.strokeStyle = `rgba(120,220,255,${0.55 + Math.sin(now / 120) * 0.25})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.stroke(); c.fillStyle = 'rgba(120,220,255,.12)'; c.fill(); }
    c.restore();
    // name + health
    const name = String(t.name || '').split(/\s+/)[0].slice(0, 12), w = 26;
    c.font = 'bold 7px Inter, sans-serif'; c.textAlign = 'center'; c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.75)'; c.strokeText(name, t.x, t.y - 21); c.fillStyle = t.me ? '#fff' : col; c.fillText(name, t.x, t.y - 21);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(t.x - w / 2, t.y - 18, w, 3.5); c.fillStyle = t.hp > 50 ? '#34d399' : t.hp > 25 ? '#ffc83d' : '#ff4d4d'; c.fillRect(t.x - w / 2, t.y - 18, (w * Math.max(0, t.hp)) / MAXHP, 3.5);
  }
  drawWreck(t) { const c = this.ctx; c.fillStyle = 'rgba(20,20,20,.55)'; c.beginPath(); c.ellipse(t.x, t.y, 12, 9, t.a || 0, 0, 7); c.fill(); }
  hud(S, now, st) {
    const c = this.ctx, W = this.VW, H = this.VH, m = this.me;
    // hit direction + red edges
    if (this.hurtFlash > 0) {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,30,${0.45 * this.hurtFlash})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (this.hurtFrom != null && m) { c.save(); c.translate(W / 2, H / 2); c.rotate(this.hurtFrom); c.fillStyle = `rgba(255,70,70,${this.hurtFlash})`; c.beginPath(); c.moveTo(64, 0); c.lineTo(48, -9); c.lineTo(48, 9); c.fill(); c.restore(); }
    }
    // top: clock + team scores
    c.fillStyle = 'rgba(10,15,36,.62)'; c.fillRect(0, 0, W, 20);
    const left = S.phase === 'battle' ? Math.max(0, Math.ceil((S.endAt - now) / 1000)) : Math.round(S.limitMs / 1000);
    c.font = 'bold 10px Inter, sans-serif'; c.textAlign = 'center'; c.fillStyle = left <= 30 && S.phase === 'battle' ? '#ff6b6b' : '#fff';
    c.fillText(`⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, 14);
    const teams = S.rank.length ? S.rank : S.teams.map((t) => ({ ...t, kills: 0 }));
    let x = 6; c.textAlign = 'left';
    for (const t of teams) { const txt = `${t.kills}`; c.fillStyle = t.color; c.beginPath(); c.roundRect(x, 4, 26, 12, 4); c.fill(); c.fillStyle = '#0a0f24'; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'center'; c.fillText(txt, x + 13, 13.5); x += 30; }
    if (st && st.on) { c.textAlign = 'right'; c.fillStyle = '#d6a6ff'; c.font = 'bold 9px Inter, sans-serif'; c.fillText('🌀 Storm closing', W - 6, 14); }
    // kill feed
    const feed = S.events.filter((e) => (e.kind === 'kill' || e.kind === 'streak') && now - e.at < 6000).slice(0, 4);
    c.textAlign = 'right'; c.font = 'bold 8px Inter, sans-serif';
    feed.forEach((e, i) => { const y = 32 + i * 12, w = c.measureText(e.text).width + 10; c.fillStyle = 'rgba(10,15,36,.6)'; c.fillRect(W - w - 4, y - 9, w, 11); c.fillStyle = e.kind === 'streak' ? '#ffd766' : '#fff'; c.fillText(e.text, W - 9, y); });
    // my status: health, ammo, special
    if (m) {
      const hy = this.input.assist ? 52 : H;   // with touch controls on, above the sticks
      c.fillStyle = 'rgba(10,15,36,.62)'; c.beginPath(); c.roundRect(6, hy - 30, 150, 24, 6); c.fill();
      c.fillStyle = '#333a55'; c.fillRect(12, hy - 24, 70, 6); c.fillStyle = m.hp > 50 ? '#34d399' : m.hp > 25 ? '#ffc83d' : '#ff4d4d'; c.fillRect(12, hy - 24, (70 * Math.max(0, m.hp)) / MAXHP, 6);
      c.fillStyle = '#fff'; c.font = 'bold 7px Inter, sans-serif'; c.textAlign = 'left'; c.fillText(`${Math.max(0, Math.round(m.hp))} HP`, 12, hy - 10);
      if (m.reloadUntil > now) { const k = 1 - (m.reloadUntil - now) / RELOAD_MS; c.strokeStyle = '#ffc83d'; c.lineWidth = 2; c.beginPath(); c.arc(100, hy - 18, 7, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke(); c.fillStyle = '#ffc83d'; c.fillText('Reloading', 90, hy - 3); }
      else for (let i = 0; i < MAG; i++) { c.fillStyle = i < m.ammo ? '#ffd766' : 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(90 + i * 7, hy - 25, 4, 12, 2); c.fill(); }
      if (m.special) { c.font = '12px serif'; c.textAlign = 'center'; c.fillText(SPECIALS[m.special.kind].icon, 140, hy - 13); c.font = 'bold 7px Inter, sans-serif'; c.fillStyle = '#fff'; c.fillText(`×${m.special.uses}`, 148, hy - 8); }
      const fx = []; if (m.shieldUntil > now) fx.push('🛡️'); if (m.speedUntil > now) fx.push('⚡'); if (m.tripleUntil > now) fx.push('🔱');
      if (fx.length) { c.font = '10px serif'; c.textAlign = 'left'; c.fillText(fx.join(' '), 162, hy - 13); }
      if (!m.alive && S.phase === 'battle') {
        const by = m.killedBy && S.players.find((p) => p.pid === m.killedBy), secs = Math.max(1, Math.ceil((m.respawnAt - now) / 1000));
        c.fillStyle = 'rgba(10,4,6,.7)'; c.beginPath(); c.roundRect(W / 2 - 110, H / 2 - 26, 220, 46, 10); c.fill();
        c.fillStyle = '#ff6b6b'; c.font = 'bold 13px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(by ? `Destroyed by ${String(by.name).split(/\s+/)[0]}` : 'Destroyed!', W / 2, H / 2 - 6);
        c.fillStyle = '#fff'; c.font = '9px Inter, sans-serif'; c.fillText(`Back in ${secs}…`, W / 2, H / 2 + 10);
      }
    } else if (this.watching) {
      c.fillStyle = 'rgba(10,15,36,.62)'; c.beginPath(); c.roundRect(6, H - 24, 170, 18, 6); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 8px Inter, sans-serif'; c.textAlign = 'left';
      c.fillText(`👁 Watching ${String(this.watching.name).split(/\s+/)[0]} · ${S.kills[this.watching.pid] || 0} kills`, 12, H - 12);
    }
    // minimap
    if (this.minimap) {
      const mw = Math.min(110, W * 0.22), k = mw / this.A.w, mh = this.A.h * k, mx = W - mw - 6, my = H - mh - 6;
      c.globalAlpha = 0.85; c.drawImage(this.bg, mx, my, mw, mh); c.globalAlpha = 1; c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.strokeRect(mx, my, mw, mh);
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.strokeRect(mx + (this.cam.x - W / 2) * k, my + (this.cam.y - H / 2) * k, W * k, H * k);
      if (st && st.on) { c.strokeStyle = '#c084fc'; c.beginPath(); c.arc(mx + st.x * k, my + st.y * k, st.r * k, 0, 7); c.stroke(); }
      for (const t of this.tanksCache || []) if (t.al) { c.fillStyle = teamColor(t.team); c.beginPath(); c.arc(mx + t.x * k, my + t.y * k, t.me ? 3 : 2.2, 0, 7); c.fill(); if (t.me) { c.strokeStyle = '#fff'; c.stroke(); } }
    }
  }
}
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, v + amt)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
export const TANK_VIEW = { h: 330, maxW: 760 };
