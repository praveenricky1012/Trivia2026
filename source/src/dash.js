// Office Dash: an original 2D platformer (canvas). Our office hero dashes to the WEEKEND flag:
// stomp Monday bugs, grab chai, pick up a samosa for a double jump, avoid deadline tape.
const T = 16, ROWS = 14, VW = 480, VH = ROWS * T;   // 30 × 14 tiles on screen
const SOLID = new Set(['#', 'B', 'T', 'U']);

/* ---------- levels (built with small helpers so they're easy to tweak) ---------- */
function builder(width) {
  const g = Array.from({ length: ROWS }, () => Array(width).fill('.'));
  const put = (x, y, ch) => { if (x >= 0 && x < width && y >= 0 && y < ROWS) g[y][x] = ch; };
  const api = {
    ground(a, b, top = 12) { for (let x = a; x <= b; x++) for (let y = top; y < ROWS; y++) put(x, y, '#'); return api; },
    plat(x, y, len, ch = '=') { for (let i = 0; i < len; i++) put(x + i, y, ch); return api; },
    tower(x, h, top = 12, w = 1) { for (let i = 0; i < w; i++) for (let k = 1; k <= h; k++) put(x + i, top - k, 'B'); return api; },
    coins(x, y, n, dx = 1) { for (let i = 0; i < n; i++) put(x + i * dx, y, 'C'); return api; },
    put(x, y, ch) { put(x, y, ch); return api; },
    spikes(a, b, y = 11) { for (let x = a; x <= b; x++) put(x, y, 'x'); return api; },
    grid: g,
  };
  return api;
}
function level0() {   // Monday Morning: learn to run, jump and stomp
  const L = builder(156);
  L.ground(0, 40).ground(44, 80).ground(84, 118).ground(122, 155);
  L.put(3, 11, 'P');
  L.put(12, 8, 'T').put(14, 8, 'B').put(15, 8, 'T').put(16, 8, 'B').coins(14, 6, 3);
  L.put(22, 11, 'b').tower(28, 2).tower(34, 3).coins(41, 9, 3);
  L.plat(48, 8, 4).coins(48, 7, 4).put(55, 11, 'b').put(62, 11, 'b');
  L.tower(66, 2).tower(67, 3).put(67, 7, 'S');
  L.put(74, 11, 'K').coins(81, 9, 3);
  L.plat(88, 9, 3, 'B').put(89, 6, 'T').put(96, 11, 'b').put(100, 11, 'b').tower(106, 2).plat(110, 8, 5).coins(110, 7, 5);
  L.coins(119, 9, 3).put(128, 11, 'b').tower(134, 1).tower(135, 2).tower(136, 3).tower(137, 4).coins(140, 7, 3);
  L.put(150, 11, 'F');
  return { id: 0, name: 'Monday Morning', sky: ['#7ec8ff', '#cfeeff'], grid: L.grid };
}
function level1() {   // Deadline Rush: gaps, deadline tape, more bugs
  const L = builder(176);
  L.ground(0, 24).ground(28, 46).ground(51, 70).ground(75, 96).ground(101, 124).ground(129, 150).ground(154, 175);
  L.put(3, 11, 'P');
  L.put(10, 8, 'T').coins(25, 9, 3).put(18, 11, 'b').spikes(36, 38).coins(36, 8, 3);
  L.plat(46, 8, 5).coins(47, 7, 3).put(56, 11, 'b').put(60, 11, 'b').tower(64, 3).put(67, 7, 'T');
  L.coins(71, 8, 4).put(78, 11, 'K').spikes(84, 86).plat(84, 8, 3).put(85, 7, 'S');
  L.plat(97, 9, 4).put(106, 11, 'b').put(110, 11, 'b').tower(114, 2).tower(115, 4).spikes(116, 118).tower(119, 2);
  L.coins(125, 8, 4).plat(131, 8, 3, 'B').put(132, 5, 'T').put(138, 11, 'b').spikes(142, 145).plat(141, 7, 6).coins(141, 6, 6);
  L.coins(151, 9, 3).put(160, 11, 'b').tower(164, 1).tower(165, 2).tower(166, 3).put(172, 11, 'F');
  return { id: 1, name: 'Deadline Rush', sky: ['#ffb27a', '#ffe3c4'], grid: L.grid };
}
function level2() {   // Rooftop Chai Break: rooftops over the city, one-way ledges
  const L = builder(186);
  L.ground(0, 18).ground(23, 34, 10).ground(39, 52, 11).ground(57, 66, 9).ground(71, 90, 10).ground(95, 110, 12).ground(113, 124, 10).ground(129, 146, 11).ground(151, 160, 10).ground(165, 185, 12);
  L.put(3, 11, 'P').put(8, 11, 'S').coins(19, 9, 3).put(28, 9, 'b').coins(35, 8, 3);
  L.put(49, 10, 'b').put(42, 7, 'T').coins(53, 7, 3).spikes(60, 61, 8).plat(58, 5, 6).coins(58, 4, 6);
  L.coins(67, 6, 3).put(76, 9, 'K').put(82, 9, 'b').plat(86, 6, 4).put(87, 3, 'T');
  L.coins(91, 8, 3).put(103, 11, 'b').plat(105, 9, 4).coins(109, 7, 3);
  L.spikes(116, 118, 9).plat(115, 6, 5).coins(115, 5, 5).coins(125, 6, 3).put(135, 10, 'b').put(140, 10, 'b').spikes(143, 144, 10);
  L.plat(146, 7, 4).coins(161, 7, 3).put(170, 11, 'b').tower(176, 1).tower(177, 2).tower(178, 3).put(182, 11, 'F');
  return { id: 2, name: 'Rooftop Chai Break', sky: ['#2b2f77', '#f58b6e'], grid: L.grid };
}
export const LEVELS = [level0, level1, level2];
export const levelWidth = (i) => LEVELS[i]().grid[0].length * T;

import { sfx } from './sfx.js';
import { avatarImage } from './avatar.jsx';
/* ---------- the game ---------- */
const keysDown = new Set();
export class DashGame {
  // opts: { levels:[ids], color, name, onLevelDone(levelIndex, ms, coins), onAllDone(), onPos(pos), ghosts: () => [{name,color,lv,x,y,f}] }
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.o = opts; this.VW = opts.viewW || VW; this.S = opts.scale || 2; this.li = 0; this.input = { l: false, r: false, j: false };
    this.coinsTotal = 0; this.stompsTotal = 0; this.done = false; this.paused = true; this.msg = null;
    this.onKey = (e) => {
      const k = e.key.toLowerCase(), down = e.type === 'keydown';
      if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'w'].includes(k)) e.preventDefault();
      if (down) keysDown.add(k); else keysDown.delete(k);
      this.input.l = keysDown.has('arrowleft') || keysDown.has('a'); this.input.r = keysDown.has('arrowright') || keysDown.has('d');
      this.input.jk = keysDown.has(' ') || keysDown.has('arrowup') || keysDown.has('w');
    };
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey);
    this.load(0); this.last = performance.now(); this.acc = 0; this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
    this.posT = setInterval(() => this.sendPos(), 250);
  }
  destroy() { cancelAnimationFrame(this.raf); clearInterval(this.posT); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); keysDown.clear(); }
  load(i) {
    this.li = i; const lv = LEVELS[this.o.levels[i]](); this.lv = lv; this.grid = lv.grid.map((r) => r.slice()); this.W = this.grid[0].length;
    this.enemies = []; this.parts = []; this.coins = 0; this.stomps = 0; this.power = false; this.checkpoint = null; this.flagAt = null;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < this.W; x++) {
      const ch = this.grid[y][x];
      if (ch === 'P') { this.spawn = { x: x * T + 3, y: y * T + 2 }; this.grid[y][x] = '.'; }
      if (ch === 'b') { this.enemies.push({ x: x * T + 2, y: y * T + 6, w: 12, h: 10, vx: -0.6, vy: 0, alive: true, t: Math.random() * 10 }); this.grid[y][x] = '.'; }
      if (ch === 'F') this.flagAt = x * T;
    }
    this.p = { x: this.spawn.x, y: this.spawn.y, w: 10, h: 14, vx: 0, vy: 0, onGround: false, coyote: 0, buf: 0, jumps: 0, face: 1, dead: 0, t: 0, inv: 0 };
    this.cam = 0; this.levelStart = null; this.finished = false;
  }
  start(atMs) { this.paused = false; this.levelStart = atMs; }
  resize(viewW, scale) { this.VW = viewW; this.S = scale; }   // race clock (synced) in ms
  tile(x, y) { if (y < 0) return '.'; if (y >= ROWS || x < 0 || x >= this.W) return y >= ROWS ? 'void' : '#'; return this.grid[y][x]; }
  solidAt(px, py) { return SOLID.has(this.tile(Math.floor(px / T), Math.floor(py / T))); }
  respawn() {
    const c = this.checkpoint || this.spawn; Object.assign(this.p, { x: c.x, y: c.y, vx: 0, vy: 0, dead: 0, inv: 60 });
    this.burst(this.p.x, this.p.y, ['#fff', '#ffc83d'], 10);
  }
  hurt() { if (this.p.inv || this.p.dead) return; sfx('dash', 'hurt'); this.p.dead = 40; this.p.vy = -5; this.msg = { text: ['Oops! 🙈', 'Bug got you! 🐞', 'Back to the coffee machine ☕'][Math.floor(Math.random() * 3)], until: performance.now() + 1200 }; }
  burst(x, y, cols, n) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 4, life: 40, c: cols[i % cols.length] }); }
  // spectators: no player of their own; the camera follows one runner's live position (opts.watch())
  watchStep() {
    const t = this.o.watch(); for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vy += 0.2; q.life--; } this.parts = this.parts.filter((q) => q.life > 0);
    if (!t) return;
    if (t.lv !== this.li && this.o.levels[t.lv] != null) this.load(t.lv);
    this.p.x = t.x; this.p.y = -999;
    const target = Math.max(0, Math.min(this.W * T - this.VW, t.x - this.VW * 0.4)); this.cam += (target - this.cam) * 0.15;
  }
  step(now) {
    if (this.o.watch) { this.watchStep(); return; }
    const p = this.p, inp = this.input; p.t++;
    for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vy += 0.2; q.life--; } this.parts = this.parts.filter((q) => q.life > 0);
    if (this.paused || this.finished) return;
    if (p.dead) { p.dead--; p.vy += 0.38; p.y += p.vy; if (!p.dead) this.respawn(); return; }
    if (p.inv) p.inv--;
    // horizontal
    const accel = p.onGround ? 0.35 : 0.25, max = 2.6;
    if (inp.l && !inp.r) { p.vx = Math.max(-max, p.vx - accel); p.face = -1; } else if (inp.r && !inp.l) { p.vx = Math.min(max, p.vx + accel); p.face = 1; } else p.vx *= p.onGround ? 0.75 : 0.92;
    if (Math.abs(p.vx) < 0.05) p.vx = 0;
    // jump with coyote time + buffer, variable height, samosa double jump
    const jumpHeld = inp.j || inp.jk;
    if (jumpHeld && !this.jumpWas) p.buf = 7; this.jumpWas = jumpHeld; if (p.buf) p.buf--;
    if (p.onGround) { p.coyote = 7; p.jumps = 0; } else if (p.coyote) p.coyote--;
    if (p.buf && (p.coyote || (this.power && p.jumps < 2))) { p.vy = p.coyote ? -6.6 : -5.8; p.jumps = p.coyote ? 1 : 2; p.coyote = 0; p.buf = 0; sfx('dash', p.jumps === 2 ? 'double' : 'jump'); if (p.jumps === 2) this.burst(p.x + 5, p.y + 14, ['#ffc83d', '#fff'], 8); }
    if (!jumpHeld && p.vy < -2.2) p.vy *= 0.55;
    p.vy = Math.min(6.2, p.vy + 0.38);
    // move + collide (x then y)
    p.x += p.vx;
    if (p.vx > 0 && (this.solidAt(p.x + p.w, p.y + 1) || this.solidAt(p.x + p.w, p.y + p.h - 1))) { p.x = Math.floor((p.x + p.w) / T) * T - p.w - 0.01; p.vx = 0; }
    if (p.vx < 0 && (this.solidAt(p.x, p.y + 1) || this.solidAt(p.x, p.y + p.h - 1))) { p.x = Math.floor(p.x / T + 1) * T + 0.01; p.vx = 0; }
    p.x = Math.max(0, p.x);
    const prevBottom = p.y + p.h; p.y += p.vy; p.onGround = false;
    if (p.vy > 0) {
      const footL = p.x + 1, footR = p.x + p.w - 1, by = p.y + p.h, ty = Math.floor(by / T);
      const oneway = (px) => this.tile(Math.floor(px / T), ty) === '=' && prevBottom <= ty * T + 0.5;
      if (this.solidAt(footL, by) || this.solidAt(footR, by) || oneway(footL) || oneway(footR)) { p.y = ty * T - p.h; p.vy = 0; p.onGround = true; }
    } else if (p.vy < 0) {
      for (const hx of [p.x + 1, p.x + p.w - 1]) {
        const tx = Math.floor(hx / T), ty = Math.floor(p.y / T);
        if (SOLID.has(this.tile(tx, ty))) {
          p.y = (ty + 1) * T; p.vy = 0.5;
          if (this.tile(tx, ty) === 'T') { sfx('dash', 'box'); this.grid[ty][tx] = 'U'; this.coins++; this.burst(tx * T + 8, ty * T, ['#ffc83d', '#fff', '#c2410c'], 10); this.pop(tx * T + 4, ty * T - 12, '☕'); }
          break;
        }
      }
    }
    if (p.y > ROWS * T + 20) { this.hurt(); p.dead = 1; }
    // tiles the player overlaps: coins, samosa, checkpoint, spikes, flag
    for (let ty = Math.floor(p.y / T); ty <= Math.floor((p.y + p.h - 1) / T); ty++) for (let tx = Math.floor(p.x / T); tx <= Math.floor((p.x + p.w - 1) / T); tx++) {
      const ch = this.tile(tx, ty);
      if (ch === 'C') { sfx('dash', 'coin'); this.grid[ty][tx] = '.'; this.coins++; this.burst(tx * T + 8, ty * T + 8, ['#ffc83d', '#fff'], 5); }
      else if (ch === 'S') { sfx('dash', 'power'); this.grid[ty][tx] = '.'; this.power = true; this.pop(tx * T, ty * T - 10, 'Samosa power! 🥟 Double jump'); this.burst(tx * T + 8, ty * T + 8, ['#ffb020', '#8ee05a', '#fff'], 16); }
      else if (ch === 'K' && (!this.checkpoint || this.checkpoint.x !== tx * T + 3)) { this.checkpoint = { x: tx * T + 3, y: ty * T + 2 }; sfx('dash', 'checkpoint'); this.pop(tx * T - 10, ty * T - 12, 'Checkpoint ✅'); }
      else if (ch === 'x' && p.y + p.h > ty * T + 8) this.hurt();
    }
    // enemies
    for (const e of this.enemies) {
      if (!e.alive) { e.vy += 0.3; e.y += e.vy; continue; }
      e.t += 0.15; e.x += e.vx;
      const ahead = e.vx < 0 ? e.x - 1 : e.x + e.w + 1, foot = e.y + e.h + 2;
      if (this.solidAt(ahead, e.y + 4) || !this.solidAt(ahead, foot)) e.vx = -e.vx;
      if (Math.abs(e.x - p.x) > 400) continue;
      if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
        if (p.vy > 0.5 && prevBottom <= e.y + 5) { sfx('dash', 'stomp'); e.alive = false; e.vy = -2; p.vy = -4.8; this.stomps++; this.burst(e.x + 6, e.y, ['#34d399', '#fff', '#ff6b6b'], 12); this.pop(e.x - 6, e.y - 10, 'Bug fixed! 🐞'); }
        else this.hurt();
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive || e.y < ROWS * T + 40);
    // finish
    if (this.flagAt != null && p.x + p.w >= this.flagAt + 4) {
      this.finished = true; const ms = Math.round(now - this.levelStart); this.coinsTotal += this.coins; this.stompsTotal += this.stomps;
      this.burst(p.x, p.y, ['#ffc83d', '#22c3e6', '#ff6fa8', '#8ee05a', '#fff'], 40);
      this.o.onLevelDone && this.o.onLevelDone(this.li, ms, this.coins, this.stomps);
      const pts = this.o.points ? this.o.points(ms, this.coins, this.stomps) : 0; this.score = (this.score || 0) + pts;
      if (this.li + 1 < this.o.levels.length) { sfx('dash', 'level'); this.banner = { text: `${this.lv.name} cleared! +${pts} pts`, until: performance.now() + 2600 }; setTimeout(() => { this.load(this.li + 1); this.start(this.o.clock()); }, 2600); }
      else { sfx('dash', 'finish'); this.banner = { text: `WEEKEND! 🎉 ${this.score} points`, until: Infinity }; this.done = true; this.o.onAllDone && this.o.onAllDone(); }
    }
    // camera
    const target = Math.max(0, Math.min(this.W * T - this.VW, p.x - this.VW * 0.4)); this.cam += (target - this.cam) * 0.15;
  }
  pop(x, y, text) { this.pops = [...(this.pops || []), { x, y, text, life: 70 }]; }
  sendPos() { if (!this.o.onPos || this.o.watch) return; const p = this.p; this.o.onPos({ lv: this.li, x: Math.round(p.x), y: Math.round(p.y), f: p.face, d: p.dead ? 1 : 0 }); }
  loop(t) {
    const dt = Math.min(100, t - this.last); this.last = t; this.acc += dt;
    while (this.acc >= 1000 / 60) { this.step(this.o.clock()); this.acc -= 1000 / 60; }
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  }
  /* ---------- drawing (all original shapes, bright 3D style) ---------- */
  draw() {
    const c = this.ctx, cam = this.cam, lv = this.lv, now = performance.now(); c.setTransform(this.S, 0, 0, this.S, 0, 0); c.imageSmoothingEnabled = true;
    const W = this.VW;
    const sky = c.createLinearGradient(0, 0, 0, VH); sky.addColorStop(0, lv.sky[0]); sky.addColorStop(1, lv.sky[1]); c.fillStyle = sky; c.fillRect(0, 0, W, VH);
    // sun with glow
    const sg = c.createRadialGradient(W * 0.8, 40, 4, W * 0.8, 40, 60); sg.addColorStop(0, 'rgba(255,244,200,.95)'); sg.addColorStop(0.25, 'rgba(255,220,120,.6)'); sg.addColorStop(1, 'rgba(255,220,120,0)'); c.fillStyle = sg; c.fillRect(W * 0.8 - 60, -20, 120, 120);
    // rolling hills (two layers) and a lit city skyline
    for (const [depth, top, bot, amp, base] of [[0.12, '#9fe0c0', '#6cc39a', 16, 150], [0.25, '#6fd08f', '#3ea56a', 12, 172]]) {
      const g = c.createLinearGradient(0, base - amp, 0, VH); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.beginPath(); c.moveTo(0, VH);
      for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, base - amp * (0.6 + 0.4 * Math.sin((x + cam * depth) / 55) * Math.cos((x + cam * depth) / 131)));
      c.lineTo(W, VH); c.fill();
    }
    { const depth = 0.38, gap = 40;
      for (let i = -1; i < W / gap + 2; i++) {
        const k = i + Math.floor(cam * depth / gap), bx = i * gap - ((cam * depth) % gap), seed = Math.abs(Math.sin(k * 12.9898) * 43758.5); const h = 40 + (seed % 60);
        const g = c.createLinearGradient(bx, 0, bx + gap - 10, 0); g.addColorStop(0, '#7f8fd6'); g.addColorStop(1, '#5d6cb8'); c.fillStyle = g; c.fillRect(bx, VH - 36 - h, gap - 10, h + 36);
        c.fillStyle = '#4a589c'; c.fillRect(bx + gap - 10, VH - 33 - h, 4, h + 33);   // side face
        c.fillStyle = 'rgba(255,240,170,.75)'; for (let wy = VH - 30 - h; wy < VH - 40; wy += 9) for (let wx = bx + 4; wx < bx + gap - 14; wx += 7) if ((wx * 7 + wy * 3 + k) % 5) c.fillRect(wx, wy, 3, 4);
      } }
    for (let i = 0; i < 6; i++) { const cx = ((i * 130 - cam * 0.08) % (W + 120) + W + 120) % (W + 120) - 60, cy = 26 + (i % 3) * 16; c.fillStyle = 'rgba(150,180,225,.45)'; c.beginPath(); c.ellipse(cx + 1, cy + 5, 23, 7, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx, cy, 22, 8, 0, 0, 7); c.ellipse(cx + 14, cy - 5, 13, 9, 0, 0, 7); c.ellipse(cx - 10, cy - 3, 10, 7, 0, 0, 7); c.fill(); }
    const x0 = Math.floor(cam / T), x1 = x0 + Math.ceil(W / T) + 1;
    for (let y = 0; y < ROWS; y++) for (let x = x0; x <= x1; x++) {
      const ch = this.tile(x, y), px = x * T - cam, py = y * T;
      if (ch === '#') {
        const top = this.tile(x, y - 1) !== '#', right = this.tile(x + 1, y) !== '#';
        const g = c.createLinearGradient(0, py, 0, py + T); g.addColorStop(0, '#a0703f'); g.addColorStop(1, '#7c5230'); c.fillStyle = g; c.fillRect(px, py, T + 0.5, T + 0.5);
        c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(px + 3, py + 6, 3, 2); c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(px + 10, py + 10, 3, 2);
        if (right) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(px + T - 3, py, 3, T); }
        if (top) { c.fillStyle = '#4cd17a'; c.fillRect(px, py, T + 0.5, 5); c.fillStyle = '#8ef0a8'; c.fillRect(px, py, T + 0.5, 1.5); c.fillStyle = '#2f9e57'; c.fillRect(px, py + 5, T + 0.5, 1.5); for (let k = 0; k < 3; k++) c.fillRect(px + 2 + k * 5, py + 6, 2, 1.5); }
      } else if (ch === 'B') this.block(px, py, '#f0a04b', '#ffd08a', '#b5651d', true);
      else if (ch === 'T' || ch === 'U') {   // stainless-steel tiffin box (gives chai when bumped)
        if (ch === 'T') { this.block(px, py, '#cfd8ea', '#ffffff', '#7d8aa6'); const b = (Math.sin(now / 250) + 1) / 2; c.fillStyle = `rgba(255,200,61,${0.6 + b * 0.4})`; c.beginPath(); c.arc(px + 8, py + 8.5, 3.2, 0, 7); c.fill(); c.fillStyle = '#7d5300'; c.font = 'bold 6px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('?', px + 8, py + 10.6); }
        else this.block(px, py, '#8f98aa', '#aab2c2', '#5f6779');
        c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(px + 2, py + 5, T - 4, 1); c.fillRect(px + 2, py + 12, T - 4, 1);
      } else if (ch === '=') { c.fillStyle = '#5b6384'; c.fillRect(px + 2, py + 4, 2, 5); c.fillRect(px + 12, py + 4, 2, 5); const g = c.createLinearGradient(0, py, 0, py + 5); g.addColorStop(0, '#d6dcf5'); g.addColorStop(1, '#8b93b8'); c.fillStyle = g; this.rr(px, py, T + 0.5, 4.5, 1.5); c.fill(); }
      else if (ch === 'C') { const b = Math.sin(now / 200 + x) * 1.5, sq = Math.abs(Math.cos(now / 300 + x)); this.coin(px + 8, py + 8 + b, sq); }
      else if (ch === 'S') { const b = Math.sin(now / 160) * 2; c.fillStyle = 'rgba(255,200,61,.35)'; c.beginPath(); c.arc(px + 8, py + 8 + b, 9, 0, 7); c.fill(); c.font = '13px serif'; c.textAlign = 'center'; c.fillText('🥟', px + 8, py + 12.5 + b); }
      else if (ch === 'x') { for (let k = 0; k < 4; k++) { const g = c.createLinearGradient(px + k * 4, 0, px + k * 4 + 4, 0); g.addColorStop(0, '#ff9b9b'); g.addColorStop(1, '#c93b3b'); c.fillStyle = g; c.beginPath(); c.moveTo(px + k * 4, py + 16); c.lineTo(px + k * 4 + 2, py + 7); c.lineTo(px + k * 4 + 4, py + 16); c.fill(); } c.fillStyle = '#ffd400'; c.fillRect(px, py + 13.5, T, 2.5); c.fillStyle = '#111'; for (let k = 0; k < 4; k++) c.fillRect(px + k * 4 + 1, py + 13.5, 2, 2.5); }
      else if (ch === 'K') { const on = this.checkpoint && this.checkpoint.x === x * T + 3; this.rr(px + 2, py + 1, 12, 15, 2); c.fillStyle = '#eef1fb'; c.fill(); c.fillStyle = '#b7bdd4'; c.fillRect(px + 12, py + 2, 2, 13); c.fillStyle = on ? '#34d399' : '#3ad1ff'; c.fillRect(px + 4, py + 3, 8, 5); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(px + 4, py + 3, 8, 1); c.fillStyle = '#6b4226'; c.fillRect(px + 6, py + 10, 4, 3); }
      else if (ch === 'F') { c.fillStyle = '#eef1fb'; c.fillRect(px + 7, py - 96, 2.5, 112); c.fillStyle = '#ffc83d'; c.beginPath(); c.arc(px + 8.2, py - 97, 2.5, 0, 7); c.fill(); const wv = Math.sin(now / 180) * 2; const g = c.createLinearGradient(px + 9, 0, px + 46, 0); g.addColorStop(0, '#ffb020'); g.addColorStop(1, '#ffe066'); c.fillStyle = g; c.beginPath(); c.moveTo(px + 9.5, py - 94); c.quadraticCurveTo(px + 28, py - 92 + wv, px + 46, py - 85 + wv); c.lineTo(px + 9.5, py - 74); c.fill(); c.fillStyle = '#5a3a00'; c.font = 'bold 7px Inter, sans-serif'; c.textAlign = 'left'; c.fillText('WEEKEND', px + 12, py - 83 + wv / 2); }
    }
    for (const e of this.enemies) this.drawBug(e.x - cam, e.y, e);
    const focus = this.o.watch ? this.o.watch() : null;
    for (const g of (this.o.ghosts ? this.o.ghosts() : [])) if (g.lv === this.li && Math.abs(g.x - this.p.x) < W) { const f = focus && g.pid === focus.pid; c.globalAlpha = f ? 1 : 0.5; this.drawHero(g.x - cam, g.y, g.color, g.f, now / 90, false, !!g.d, g.avatar, g.name, f); c.globalAlpha = 1; }
    const p = this.p; if (!this.o.watch && !(p.inv && Math.floor(p.inv / 4) % 2)) this.drawHero(p.x - cam, p.y, this.o.color, p.face, Math.abs(p.vx) > 0.3 && p.onGround ? p.t / 5 : 0, !p.onGround, p.dead, this.o.avatar, this.o.name, true);
    for (const q of this.parts) { c.fillStyle = q.c; c.globalAlpha = Math.max(0, q.life / 40); c.beginPath(); c.arc(q.x - cam, q.y, 1.8, 0, 7); c.fill(); c.globalAlpha = 1; }
    for (const q of this.pops || []) { q.life--; q.y -= 0.4; c.globalAlpha = Math.max(0, q.life / 70); c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 3; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left'; c.strokeText(q.text, q.x - cam, q.y); c.fillText(q.text, q.x - cam, q.y); c.globalAlpha = 1; }
    this.pops = (this.pops || []).filter((q) => q.life > 0);
    // HUD: glass bar with level, timer, chai, bugs fixed and points
    c.fillStyle = 'rgba(10,15,36,.6)'; c.fillRect(0, 0, W, 19); c.fillStyle = '#fff'; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left';
    const secs = this.levelStart != null && !this.paused ? Math.max(0, ((this.finished ? 0 : this.o.clock() - this.levelStart) / 1000)) : 0;
    c.fillText(`L${this.li + 1}/${this.o.levels.length} ${lv.name}`, 6, 13); c.textAlign = 'center';
    if (this.o.watch) { c.fillText(focus ? `👁 Watching ${focus.name}` : '👁 Waiting for runners…', W / 2, 13); }
    else {
      c.fillText(this.finished ? '' : `⏱ ${secs.toFixed(1)}s`, W / 2, 13);
      c.textAlign = 'right'; c.fillStyle = '#ffc83d'; c.fillText(`⭐ ${this.score || 0}`, W - 6, 13); c.fillStyle = '#fff';
      c.fillText(`☕ ${this.coinsTotal + this.coins}  🐞 ${this.stompsTotal + this.stomps}${this.power ? '  🥟×2' : ''}`, W - 46, 13);
    }
    const pr = Math.min(1, p.x / ((this.flagAt || this.W * T) || 1)); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, 19, W, 2); c.fillStyle = this.o.color; c.fillRect(0, 19, W * pr, 2);
    for (const m of [this.msg, this.banner]) if (m && now < m.until) { this.rr(W / 2 - 130, VH / 2 - 24, 260, 36, 10); c.fillStyle = 'rgba(10,15,36,.8)'; c.fill(); c.fillStyle = m === this.banner ? '#ffc83d' : '#fff'; c.font = 'bold 13px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(m.text, W / 2, VH / 2 - 1); }
  }
  rr(x, y, w, h, r) { const c = this.ctx; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  block(px, py, mid, light, dark, bricks) {   // a bevelled block: light top-left edge, dark bottom-right edge
    const c = this.ctx; c.fillStyle = mid; c.fillRect(px, py, T, T);
    c.fillStyle = light; c.fillRect(px, py, T, 2); c.fillRect(px, py, 2, T);
    c.fillStyle = dark; c.fillRect(px, py + T - 2, T, 2); c.fillRect(px + T - 2, py, 2, T);
    if (bricks) { c.fillStyle = dark; c.fillRect(px + 2, py + 7, T - 4, 1.2); c.fillRect(px + 8, py + 2, 1.2, 5); c.fillRect(px + 4, py + 8, 1.2, 6); c.fillRect(px + 11, py + 8, 1.2, 6); }
  }
  coin(x, y, sq) {   // a glossy gold chai-coin that spins
    const c = this.ctx, w = 5 * Math.max(0.25, sq);
    const g = c.createRadialGradient(x - 1.5, y - 2, 0.5, x, y, 6); g.addColorStop(0, '#fff6c2'); g.addColorStop(0.5, '#ffc83d'); g.addColorStop(1, '#d48806');
    c.fillStyle = '#a86500'; c.beginPath(); c.ellipse(x + 0.6, y + 0.6, w, 5.5, 0, 0, 7); c.fill(); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, w, 5.5, 0, 0, 7); c.fill();
    if (sq > 0.5) { c.fillStyle = '#9a5b00'; c.font = 'bold 6px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('☕', x, y + 2.2); }
  }
  // our original office hero, drawn ~1.7× the hitbox (10×14): headset, ID badge, coloured shirt, the player's avatar as the face
  drawHero(x, y, col, face, t, air, dead, avatar, name, me) {
    const c = this.ctx, cx = x + 5, feet = y + 14, k = 1.7;
    c.save(); c.translate(cx, feet); c.scale(k, k);
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 0, 6, 1.6, 0, 0, 7); c.fill();
    const leg = air ? 2 : Math.sin(t) * 2.2;
    c.fillStyle = '#273049'; c.fillRect(-3.6 + leg * 0.4, -5, 3, 5); c.fillRect(0.6 - leg * 0.4, -5, 3, 5);
    c.fillStyle = '#111'; this.rr(-4.2 + leg * 0.6, -1.4, 4, 1.6, 0.8); c.fill(); this.rr(0.4 - leg * 0.6, -1.4, 4, 1.6, 0.8); c.fill();
    const g = c.createLinearGradient(-5, -12, 5, -4); g.addColorStop(0, col); g.addColorStop(1, shade(col)); c.fillStyle = g; this.rr(-4.8, -12, 9.6, 7.5, 2.4); c.fill();
    c.fillStyle = shade(col); const arm = air ? -3 : Math.sin(t + 1.6) * 1.6; c.fillRect(face > 0 ? 3.4 : -5.4, -11 + arm * 0.3, 2, 5);
    c.fillStyle = '#fff'; c.fillRect(face > 0 ? 0.6 : -2.6, -10, 2, 2.6); c.fillStyle = '#3ad1ff'; c.fillRect(face > 0 ? 0.6 : -2.6, -10, 2, 0.8);
    // head: avatar photo/emoji, or a friendly face
    const hy = -16.5, r = 4.8, img = avatarImage(avatar);
    c.fillStyle = '#c98a5e'; c.beginPath(); c.arc(0, hy, r, 0, 7); c.fill();
    if (img) { c.save(); c.beginPath(); c.arc(0, hy, r - 0.3, 0, 7); c.clip(); c.drawImage(img, -r, hy - r, r * 2, r * 2); c.restore(); }
    else if (avatar && avatar.startsWith('e:')) { c.font = `${r * 2}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(avatar.slice(2), 0, hy + 0.5); c.textBaseline = 'alphabetic'; }
    else { c.fillStyle = '#1b1400'; c.beginPath(); c.arc(0, hy - 1.5, r, Math.PI, 0); c.fill(); c.fillStyle = '#0a0f24'; c.fillRect(face * 1.6 - 0.5, hy - 0.5, 1, dead ? 0.6 : 1.6); c.fillRect(face * 1.6 - 2.6, hy - 0.5, 1, dead ? 0.6 : 1.6); }
    c.strokeStyle = '#0a0f24'; c.lineWidth = 0.9; c.beginPath(); c.arc(0, hy, r + 0.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.fillStyle = '#0a0f24'; c.fillRect(-face * r - 1, hy - 1, 2, 3); c.strokeStyle = '#0a0f24'; c.beginPath(); c.moveTo(-face * r, hy + 2); c.quadraticCurveTo(-face * 2, hy + 4.6, face * 1.5, hy + 3.2); c.stroke();
    c.restore();
    if (name) {   // name tag above the character
      c.font = 'bold 7px Inter, sans-serif'; const label = String(name).slice(0, 14), w = c.measureText(label).width + 8;
      this.rr(cx - w / 2, feet - 44, w, 10, 5); c.fillStyle = me ? col : 'rgba(10,15,36,.75)'; c.fill(); c.fillStyle = me ? '#0a0f24' : '#fff'; c.textAlign = 'center'; c.fillText(label, cx, feet - 36.5);
    }
  }
  drawBug(x, y, e) {   // "Monday bug": a grumpy glossy beetle with an error mark
    const c = this.ctx, cx = x + 6, cy = y + 6;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(cx, y + 10, 7, 1.5, 0, 0, 7); c.fill();
    c.fillStyle = '#0a0f24'; const k = Math.sin(e.t * 3) * 1.2; c.fillRect(x + 1, y + 8, 1.6, 2.2 + k); c.fillRect(x + 5.2, y + 8, 1.6, 2.2 - k); c.fillRect(x + 9.4, y + 8, 1.6, 2.2 + k);
    const g = c.createRadialGradient(cx - 2, cy - 3, 0.5, cx, cy, 8); g.addColorStop(0, e.alive ? '#a7f3c0' : '#d1d5db'); g.addColorStop(0.45, e.alive ? '#34a853' : '#9ca3af'); g.addColorStop(1, e.alive ? '#16653a' : '#4b5563');
    c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy + 2, 7, 6, 0, Math.PI, 0); c.fill(); c.fillRect(x - 1, cy + 1.5, 14, 2.5);
    c.fillStyle = '#fff'; const ex = e.vx < 0 ? x + 1 : x + 8; c.beginPath(); c.arc(ex + 1.5, cy, 2, 0, 7); c.fill(); c.fillStyle = '#0a0f24'; c.beginPath(); c.arc(ex + 1.5 + (e.vx < 0 ? -0.6 : 0.6), cy + 0.3, 1, 0, 7); c.fill();
    c.strokeStyle = '#0a0f24'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx - 3, cy - 3); c.lineTo(cx - 5, cy - 8); c.moveTo(cx + 3, cy - 3); c.lineTo(cx + 5, cy - 8); c.stroke();
    if (e.alive) { c.fillStyle = '#ff4d4d'; c.beginPath(); c.arc(cx, cy - 2.5, 2.2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 3.5px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('!', cx, cy - 1.2); }
  }
}
function shade(hex) {   // a darker version of a #rrggbb colour for 3D shading
  const n = parseInt(String(hex).slice(1), 16); if (Number.isNaN(n)) return '#333';
  const f = (v) => Math.max(0, Math.round(v * 0.68)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
export const DASH_VIEW = { w: VW, h: VH, narrow: 304 };
export const DASH_TILE = T;
