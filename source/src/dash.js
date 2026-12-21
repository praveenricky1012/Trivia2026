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

/* ---------- the game ---------- */
const keysDown = new Set();
export class DashGame {
  // opts: { levels:[ids], color, name, onLevelDone(levelIndex, ms, coins), onAllDone(), onPos(pos), ghosts: () => [{name,color,lv,x,y,f}] }
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.o = opts; this.VW = opts.viewW || VW; this.S = opts.scale || 2; this.li = 0; this.input = { l: false, r: false, j: false };
    this.coinsTotal = 0; this.done = false; this.paused = true; this.msg = null;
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
    this.enemies = []; this.parts = []; this.coins = 0; this.power = false; this.checkpoint = null; this.flagAt = null;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < this.W; x++) {
      const ch = this.grid[y][x];
      if (ch === 'P') { this.spawn = { x: x * T + 3, y: y * T + 2 }; this.grid[y][x] = '.'; }
      if (ch === 'b') { this.enemies.push({ x: x * T + 2, y: y * T + 6, w: 12, h: 10, vx: -0.6, vy: 0, alive: true, t: Math.random() * 10 }); this.grid[y][x] = '.'; }
      if (ch === 'F') this.flagAt = x * T;
    }
    this.p = { x: this.spawn.x, y: this.spawn.y, w: 10, h: 14, vx: 0, vy: 0, onGround: false, coyote: 0, buf: 0, jumps: 0, face: 1, dead: 0, t: 0, inv: 0 };
    this.cam = 0; this.levelStart = null; this.finished = false;
  }
  start(atMs) { this.paused = false; this.levelStart = atMs; }   // race clock (synced) in ms
  tile(x, y) { if (y < 0) return '.'; if (y >= ROWS || x < 0 || x >= this.W) return y >= ROWS ? 'void' : '#'; return this.grid[y][x]; }
  solidAt(px, py) { return SOLID.has(this.tile(Math.floor(px / T), Math.floor(py / T))); }
  respawn() {
    const c = this.checkpoint || this.spawn; Object.assign(this.p, { x: c.x, y: c.y, vx: 0, vy: 0, dead: 0, inv: 60 });
    this.burst(this.p.x, this.p.y, ['#fff', '#ffc83d'], 10);
  }
  hurt() { if (this.p.inv || this.p.dead) return; this.p.dead = 40; this.p.vy = -5; this.msg = { text: ['Oops! 🙈', 'Bug got you! 🐞', 'Back to the coffee machine ☕'][Math.floor(Math.random() * 3)], until: performance.now() + 1200 }; }
  burst(x, y, cols, n) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 4, life: 40, c: cols[i % cols.length] }); }
  step(now) {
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
    if (p.buf && (p.coyote || (this.power && p.jumps < 2))) { p.vy = p.coyote ? -6.6 : -5.8; p.jumps = p.coyote ? 1 : 2; p.coyote = 0; p.buf = 0; if (p.jumps === 2) this.burst(p.x + 5, p.y + 14, ['#ffc83d', '#fff'], 8); }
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
          if (this.tile(tx, ty) === 'T') { this.grid[ty][tx] = 'U'; this.coins++; this.burst(tx * T + 8, ty * T, ['#ffc83d', '#fff', '#c2410c'], 10); this.pop(tx * T + 4, ty * T - 12, '☕'); }
          break;
        }
      }
    }
    if (p.y > ROWS * T + 20) { this.hurt(); p.dead = 1; }
    // tiles the player overlaps: coins, samosa, checkpoint, spikes, flag
    for (let ty = Math.floor(p.y / T); ty <= Math.floor((p.y + p.h - 1) / T); ty++) for (let tx = Math.floor(p.x / T); tx <= Math.floor((p.x + p.w - 1) / T); tx++) {
      const ch = this.tile(tx, ty);
      if (ch === 'C') { this.grid[ty][tx] = '.'; this.coins++; this.burst(tx * T + 8, ty * T + 8, ['#ffc83d', '#fff'], 5); }
      else if (ch === 'S') { this.grid[ty][tx] = '.'; this.power = true; this.pop(tx * T, ty * T - 10, 'Samosa power! 🥟 Double jump'); this.burst(tx * T + 8, ty * T + 8, ['#ffb020', '#8ee05a', '#fff'], 16); }
      else if (ch === 'K' && (!this.checkpoint || this.checkpoint.x !== tx * T)) { this.checkpoint = { x: tx * T + 3, y: ty * T + 2 }; this.pop(tx * T - 10, ty * T - 12, 'Checkpoint ✅'); }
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
        if (p.vy > 0.5 && prevBottom <= e.y + 5) { e.alive = false; e.vy = -2; p.vy = -4.8; this.coins++; this.burst(e.x + 6, e.y, ['#34d399', '#fff', '#ff6b6b'], 12); this.pop(e.x - 6, e.y - 10, 'Bug fixed! 🐞'); }
        else this.hurt();
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive || e.y < ROWS * T + 40);
    // finish
    if (this.flagAt != null && p.x + p.w >= this.flagAt + 4) {
      this.finished = true; const ms = Math.round(now - this.levelStart); this.coinsTotal += this.coins;
      this.burst(p.x, p.y, ['#ffc83d', '#22c3e6', '#ff6fa8', '#8ee05a', '#fff'], 40);
      this.o.onLevelDone && this.o.onLevelDone(this.li, ms, this.coins);
      if (this.li + 1 < this.o.levels.length) { this.banner = { text: `${this.lv.name} cleared! ${(ms / 1000).toFixed(1)}s`, until: performance.now() + 2600 }; setTimeout(() => { this.load(this.li + 1); this.start(this.o.clock()); }, 2600); }
      else { this.banner = { text: 'WEEKEND! 🎉 You finished!', until: Infinity }; this.done = true; this.o.onAllDone && this.o.onAllDone(); }
    }
    // camera
    const target = Math.max(0, Math.min(this.W * T - this.VW, p.x - this.VW * 0.4)); this.cam += (target - this.cam) * 0.15;
  }
  pop(x, y, text) { this.pops = [...(this.pops || []), { x, y, text, life: 70 }]; }
  sendPos() { if (!this.o.onPos) return; const p = this.p; this.o.onPos({ lv: this.li, x: Math.round(p.x), y: Math.round(p.y), f: p.face, d: p.dead ? 1 : 0 }); }
  loop(t) {
    const dt = Math.min(100, t - this.last); this.last = t; this.acc += dt;
    while (this.acc >= 1000 / 60) { this.step(this.o.clock()); this.acc -= 1000 / 60; }
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  }
  /* ---------- drawing (all original shapes) ---------- */
  draw() {
    const c = this.ctx, cam = Math.round(this.cam), lv = this.lv; c.setTransform(this.S, 0, 0, this.S, 0, 0); c.imageSmoothingEnabled = false;
    const sky = c.createLinearGradient(0, 0, 0, VH); sky.addColorStop(0, lv.sky[0]); sky.addColorStop(1, lv.sky[1]); c.fillStyle = sky; c.fillRect(0, 0, this.VW, VH);
    // parallax city: far towers, near buildings with windows, sea line
    for (const [depth, col, hmin, hvar, gap] of [[0.15, 'rgba(255,255,255,.18)', 50, 60, 46], [0.35, 'rgba(20,30,70,.28)', 30, 70, 38]]) {
      c.fillStyle = col;
      for (let i = -1; i < 20; i++) { const bx = i * gap - ((cam * depth) % gap), seed = Math.abs(Math.sin((i + Math.floor(cam * depth / gap)) * 12.9898) * 43758.5); const h = hmin + (seed % hvar); c.fillRect(bx, VH - 40 - h, gap - 8, h + 40); }
    }
    for (let i = 0; i < 6; i++) { const cx = ((i * 130 - cam * 0.08) % (this.VW + 120) + this.VW + 120) % (this.VW + 120) - 60; c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(cx, 30 + (i % 3) * 18, 22, 8, 0, 0, 7); c.ellipse(cx + 16, 26 + (i % 3) * 18, 14, 8, 0, 0, 7); c.fill(); }
    const x0 = Math.floor(cam / T), x1 = x0 + this.VW / T + 1;
    for (let y = 0; y < ROWS; y++) for (let x = x0; x <= x1; x++) {
      const ch = this.tile(x, y), px = x * T - cam, py = y * T;
      if (ch === '#') { const top = this.tile(x, y - 1) !== '#'; c.fillStyle = '#5b4636'; c.fillRect(px, py, T, T); if (top) { c.fillStyle = '#3fae6a'; c.fillRect(px, py, T, 5); c.fillStyle = '#2f8f55'; c.fillRect(px, py + 4, T, 1); } else { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(px + 2, py + 3, 3, 2); c.fillRect(px + 9, py + 9, 4, 2); } }
      else if (ch === 'B') { c.fillStyle = '#c98b4b'; c.fillRect(px, py, T, T); c.fillStyle = '#a86f35'; c.fillRect(px, py + 7, T, 2); c.fillRect(px + 7, py, 2, 7); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(px + 1, py + 1, T - 2, 1); c.strokeStyle = '#7a4f22'; c.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1); }
      else if (ch === 'T' || ch === 'U') {   // stainless-steel tiffin box (gives chai when bumped)
        c.fillStyle = ch === 'T' ? '#c9d3e6' : '#7b8496'; c.fillRect(px + 1, py + 2, T - 2, T - 2); c.fillStyle = ch === 'T' ? '#eef3ff' : '#8f98aa'; c.fillRect(px + 1, py + 6, T - 2, 1); c.fillRect(px + 1, py + 10, T - 2, 1);
        c.fillStyle = '#5f6b80'; c.fillRect(px + 5, py, 6, 3); if (ch === 'T') { c.fillStyle = '#ffc83d'; c.fillRect(px + 6, py + 7, 4, 3); }
      } else if (ch === '=') { c.fillStyle = '#8b93b8'; c.fillRect(px, py, T, 4); c.fillStyle = '#5b6384'; c.fillRect(px + 2, py + 4, 2, 4); c.fillRect(px + 12, py + 4, 2, 4); }
      else if (ch === 'C') { const b = Math.sin(performance.now() / 200 + x) * 1.5; c.font = '12px serif'; c.textAlign = 'center'; c.fillText('☕', px + 8, py + 12 + b); }
      else if (ch === 'S') { const b = Math.sin(performance.now() / 160) * 2; c.font = '13px serif'; c.textAlign = 'center'; c.fillText('🥟', px + 8, py + 12 + b); }
      else if (ch === 'x') { c.fillStyle = '#ff6b6b'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(px + k * 4, py + 16); c.lineTo(px + k * 4 + 2, py + 8); c.lineTo(px + k * 4 + 4, py + 16); c.fill(); } c.fillStyle = '#fff'; c.fillRect(px, py + 14, T, 2); }
      else if (ch === 'K') { const on = this.checkpoint && this.checkpoint.x === x * T + 3; c.fillStyle = '#e5e7f0'; c.fillRect(px + 3, py + 2, 10, 14); c.fillStyle = on ? '#34d399' : '#3ad1ff'; c.fillRect(px + 4, py + 3, 8, 5); c.fillStyle = '#1b2759'; c.fillRect(px + 6, py + 10, 4, 3); }
      else if (ch === 'F') { c.fillStyle = '#e5e7f0'; c.fillRect(px + 7, py - 96, 2, 112); const wv = Math.sin(performance.now() / 180) * 2; c.fillStyle = '#ffc83d'; c.beginPath(); c.moveTo(px + 9, py - 94); c.lineTo(px + 42, py - 86 + wv); c.lineTo(px + 9, py - 76); c.fill(); c.fillStyle = '#1b1400'; c.font = 'bold 7px Inter, sans-serif'; c.textAlign = 'left'; c.fillText('WEEKEND', px + 11, py - 83 + wv / 2); }
    }
    for (const e of this.enemies) this.drawBug(e.x - cam, e.y, e);
    for (const g of (this.o.ghosts ? this.o.ghosts() : [])) if (g.lv === this.li && Math.abs(g.x - this.p.x) < this.VW) { c.globalAlpha = 0.45; this.drawHero(g.x - cam, g.y, g.color, g.f, performance.now() / 90, false); c.globalAlpha = 0.8; c.fillStyle = '#fff'; c.font = 'bold 7px Inter, sans-serif'; c.textAlign = 'center'; c.fillText(g.name, g.x - cam + 5, g.y - 6); c.globalAlpha = 1; }
    const p = this.p; if (!(p.inv && Math.floor(p.inv / 4) % 2)) this.drawHero(p.x - cam, p.y, this.o.color, p.face, Math.abs(p.vx) > 0.3 && p.onGround ? p.t / 5 : 0, !p.onGround, p.dead);
    for (const q of this.parts) { c.fillStyle = q.c; c.globalAlpha = Math.max(0, q.life / 40); c.fillRect(q.x - cam, q.y, 3, 3); c.globalAlpha = 1; }
    for (const q of this.pops || []) { q.life--; q.y -= 0.4; c.globalAlpha = Math.max(0, q.life / 70); c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 3; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left'; c.strokeText(q.text, q.x - cam, q.y); c.fillText(q.text, q.x - cam, q.y); c.globalAlpha = 1; }
    this.pops = (this.pops || []).filter((q) => q.life > 0);
    // HUD
    c.fillStyle = 'rgba(10,15,36,.55)'; c.fillRect(0, 0, this.VW, 18); c.fillStyle = '#fff'; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left';
    const secs = this.levelStart != null && !this.paused ? Math.max(0, ((this.finished ? 0 : this.o.clock() - this.levelStart) / 1000)) : 0;
    c.fillText(`Level ${this.li + 1}/${this.o.levels.length}: ${lv.name}`, 6, 12); c.textAlign = 'center'; c.fillText(this.finished ? '' : `⏱ ${secs.toFixed(1)}s`, this.VW / 2, 12);
    c.textAlign = 'right'; c.fillText(`☕ ${this.coinsTotal + this.coins}${this.power ? '   🥟 double jump' : ''}`, this.VW - 6, 12);
    const pr = Math.min(1, p.x / ((this.flagAt || this.W * T) || 1)); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, 18, this.VW, 2); c.fillStyle = this.o.color; c.fillRect(0, 18, this.VW * pr, 2);
    for (const m of [this.msg, this.banner]) if (m && performance.now() < m.until) { c.fillStyle = 'rgba(10,15,36,.75)'; c.fillRect(this.VW / 2 - 130, VH / 2 - 22, 260, 34); c.fillStyle = m === this.banner ? '#ffc83d' : '#fff'; c.font = 'bold 13px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(m.text, this.VW / 2, VH / 2); }
  }
  drawHero(x, y, col, face, t, air, dead) {   // our original office hero: headset, ID badge, coloured shirt
    const c = this.ctx; x = Math.round(x); y = Math.round(y);
    const leg = air ? 2 : Math.round(Math.sin(t) * 2);
    c.fillStyle = '#273049'; c.fillRect(x + 2, y + 10, 3, 4 + (leg > 0 ? 0 : 0)); c.fillRect(x + 6, y + 10, 3, 4); c.fillRect(x + 1 + leg, y + 13, 4, 1); c.fillRect(x + 6 - leg, y + 13, 4, 1);
    c.fillStyle = col; c.fillRect(x + 1, y + 5, 9, 6); c.fillStyle = '#fff'; c.fillRect(x + (face > 0 ? 6 : 3), y + 7, 2, 3);
    c.fillStyle = '#c98a5e'; c.fillRect(x + 2, y, 7, 6); c.fillStyle = '#1b1400'; c.fillRect(x + 2, y - 1, 7, 2); c.fillRect(x + (face > 0 ? 6 : 3), y + 2, 1, dead ? 1 : 2);
    c.fillStyle = '#0a0f24'; c.fillRect(x + (face > 0 ? 1 : 9), y + 1, 1, 4); c.fillRect(x + (face > 0 ? 1 : 8), y + 4, 2, 1);
  }
  drawBug(x, y, e) {   // "Monday bug": a grumpy beetle with an error mark
    const c = this.ctx; x = Math.round(x); y = Math.round(y);
    c.fillStyle = e.alive ? '#34a853' : '#6b7280'; c.beginPath(); c.ellipse(x + 6, y + 6, 6, 5, 0, Math.PI, 0); c.fill(); c.fillRect(x, y + 5, 12, 3);
    c.fillStyle = '#0a0f24'; c.fillRect(x + (e.vx < 0 ? 1 : 9), y + 3, 2, 2);
    const k = Math.round(Math.sin(e.t * 3)); c.fillRect(x + 1, y + 8, 2, 2 + k); c.fillRect(x + 5, y + 8, 2, 2 - k); c.fillRect(x + 9, y + 8, 2, 2 + k);
    c.strokeStyle = '#0a0f24'; c.beginPath(); c.moveTo(x + 3, y + 1); c.lineTo(x + 1, y - 3); c.moveTo(x + 9, y + 1); c.lineTo(x + 11, y - 3); c.stroke();
    if (e.alive) { c.fillStyle = '#ff6b6b'; c.fillRect(x + 5, y + 1, 2, 3); c.fillRect(x + 5, y + 5, 2, 1); }
  }
}
export const DASH_VIEW = { w: VW, h: VH, narrow: 304 };
