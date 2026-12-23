// Devil's Door: a troll platformer in 21 short levels. Every level looks simple and hides one nasty trick.
// DevilSim is the pure game logic (fixed 60 steps a second, deterministic, no DOM) so levels can be checked by a bot;
// DevilGame draws it on a canvas, reads the keys/touch pad, and reports progress to the race.
import { sfx } from './sfx.js';
import { avatarImage } from './avatar.jsx';

export const T = 16, ROWS = 14, VH = ROWS * T;
const COLS = 30;
// Map legend: # block · P start · D door · ^ spike · v ceiling spike · c collapsing floor · h hidden spike (pops when near)
// f fake block (looks solid) · o greedy coin · H spike that appears when the coin is taken · J spring · i ice
// d vanishing block · g gravity-flip zone · < reverse-controls zone · n "rule change" zone · t pulsing ceiling spike
// p→q, r→s portals · X fake door
// M magnet (pulls you up while it hums) · L laser emitter (beam below it, on a rhythm) · G gravity switch pad
// k checkpoint (you come back here) · K fake checkpoint · B bridge that collapses behind you once you step on it
const L = (name, hint, rows, extra = {}) => ({ name, hint, rows, ...extra });
export const DEVIL_MAPS = [
  L('Floor Is Lying', 'Just walk to the door. Easy, right?', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P........................D..', '#######ccccccccccccccCCC######', '#######.................######']),
  L('Surprise Spikes', 'Nothing to see here…', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P......h.....^.....h.....D..', '##############################', '##############################']),
  L('Wall Ambush', 'Jump the gap. What could go wrong?', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P........................D..', '############...###############', '############...###############'],
  { walls: [{ x: 31 * T, y: 2 * T, w: 2 * T, h: 10 * T, to: 15 * T, trigger: 8 * T, speed: 5, hold: 70 }] }),
  L('Greedy Coin', 'Shiny! Grab it… or not.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P........o..HH.HH..HH...D...', '##############################', '##############################']),
  L('Backwards Day', 'Left is right. Right is left.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '...........<..................', '..P........<.....^.....^...D..', '##############################', '##############################']),
  L('Trust Issues', 'Not every block is real.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '.............##...............',
    '..............................', '..P......##..ff...##ff....D...', '#######................#######', '#######................#######']),
  L('Shy Door', 'The door is… shy.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '...........######.............', '..P...........................', '##############################', '##############################'],
  { doors: [[27, 11], [14, 9], [3, 11], [20, 11]] }),
  L('Boing Boing Ouch', 'Springs are fun. Timing is everything.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '............############......', '.............t..t..t..t.D.....', '.........################.....', '..............................', '..............................',
    '..............................', '..P...J.......................', '##############################', '##############################']),
  L('Upside Down', 'What goes up…', [
    '##############################', '##############################', '..........g...v...v...g.......', '..........g...........g.......', '..........g...........g.......',
    '..........g...........g.......', '..........g...........g.......', '..........g...........g.......', '..........g...........g.......', '..........g...........g.......',
    '..........g...........g.......', '..P.......g.^^.^^.^^.^g....D..', '##############################', '##############################']),
  L('Vanishing Act', 'Keep moving. Seriously.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P....dd..dd..dd..dd.....D...', '######..................######', '######..................######']),
  L('Saw You Coming', 'Run!', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P.......^.......^....^...D..', '##############################', '##############################'],
  { saw: { y: 11 * T + 4, delay: 50, speed: 1.55 } }),
  L('Slippery Slope', 'Watch your step on the ice.', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P.......^..........^....D...', '#####iiiiiiiiiffiiiiiiiii#####', '#####iiiiiiiii..iiiiiiiii#####']),
  L('Rule Change', 'You can double jump! (for now)', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '................n.............',
    '................n.............', '..P.............n..........D..', '#######......########...######', '#######......########...######'],
  { double: true }),
  L('Portal Panic', 'Pick the right portal.', [
    '..............................', '..............................', '.s..........#.................', '###.........#.................', '............#.................',
    '............#.................', '............#.................', '............#.................', '............#.................', '............#.................',
    '............#.................', '..P...r..p..#..q...........D..', '##############################', '##############################']),
  L('The Real Door', 'One last door. Or is it?', [
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P........h..^...X.........D.', '####ccccc############.d..#####', '####.....############....#####']),
  // ---- Devil's Return: six new levels, each with a trap the first fifteen never used
  L('Magnet Ceiling', 'Feeling… attracted? 🧲', [
    '..............................', '..............................', '..............................', '..............................', '..............................', '..............................',
    '..........MMMM....MMMM........', '..........vvvv....vvvv........', '..............................', '..............................',
    '..............................', '..P........................D..', '##############################', '##############################'],
  { magnet: { on: 70, off: 70, split: 16, offset: 80 } }),
  L('Laser Rhythm', 'Dance to the beat. 🔦', [
    '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................',
    '.......#...#...#...#...#......', '.......L...L...L...L...L......', '..............................',
    '..............................', '..P........................D..', '##############################', '##############################'],
  { laser: { period: 96, on: 42, shift: 9 } }),
  L('Gravity Switch', 'Flip the script. 🔃', [
    '..............................', '..............................', '##############################', '..............vv......G.......', '..............................', '..............................',
    '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P...G..^^^^^^^^^^^^.......D.', '##############################', '##############################']),
  L('Fake Checkpoint', 'Checkpoints save your progress. Mostly. 🚩', [
    '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................',
    '..................h...........', '..P...^..k....^...K...^^....D.', '##############################', '##############################']),
  L('Bridge Collapse', "Don't look down. Don't slow down. 🌉", [
    '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P........^.....^.........D..', '#####BBBBBBBBBBBBBBBBBBB######', '#####...................######']),
  L('Shadow Chaser', 'Something is following you… 👤', [
    '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................', '..............................',
    '..............................', '..P....^........^^......h..D..', '################..############', '################..############'],
  { shadow: { delay: 75 } }),
];
export const levelWidth = () => COLS * T;

const SOLID = new Set(['#', 'c', 'C', 'i', 'd', 'J', 'M', 'L']);
const SPIKE = new Set(['^']);
const rect = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class DevilSim {
  constructor(levelIdx) { this.load(levelIdx); }
  load(i) {
    this.li = i; this.def = DEVIL_MAPS[i]; this.deaths = 0; this.frame = 0; this.won = false; this.cp = null;
    this.reset();
  }
  // everything a death puts back
  reset() {
    const d = this.def;
    this.grid = d.rows.map((r) => r.split(''));
    this.st = { collapse: {}, fallen: {}, popped: {}, vanish: {}, gone: {}, coin: false, grav: 1, reverse: false, twist: false, doorIx: 0, portalCd: 0, inG: false, walls: (d.walls || []).map((w) => ({ ...w, cx: w.x, phase: 'idle', t: 0 })), saw: d.saw ? { x: -40, on: false } : null, t: 0, dead: 0, events: [], gArm: true, bridge: null, bfall: {}, trail: [], shadow: null };
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.grid[y][x] === 'P') { this.spawn = { x: x * T + 3, y: y * T + 2 }; this.grid[y][x] = '.'; }
    if (this.cp) this.spawn = { ...this.cp };   // a real checkpoint brings you back here
    this.p = { x: this.spawn.x, y: this.spawn.y, w: 10, h: 14, vx: 0, vy: 0, onGround: false, coyote: 0, buf: 0, jumps: 0, face: 1, held: false, t: 0, ice: false };
  }
  door() { const d = this.def; if (d.doors) { const [x, y] = d.doors[Math.min(this.st.doorIx, d.doors.length - 1)]; return { x: x * T + 2, y: y * T - 8, w: 12, h: 24 }; } for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.grid[y][x] === 'D') return { x: x * T + 2, y: y * T - 8, w: 12, h: 24 }; return null; }
  fakeDoor() { for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.grid[y][x] === 'X') return { x: x * T + 2, y: y * T - 8, w: 12, h: 24 }; return null; }
  tile(x, y) { if (x < 0 || x >= COLS) return '#'; if (y < 0 || y >= ROWS) return '.'; return this.grid[y][x]; }
  key(x, y) { return x + ',' + y; }
  solidTile(x, y) {
    const ch = this.tile(x, y), k = this.key(x, y);
    if (ch === 'c' || ch === 'C') return !this.st.fallen[k];
    if (ch === 'd') return !this.st.gone[k];
    if (ch === 'B') return !this.st.bfall[k];
    return SOLID.has(ch);
  }
  solidRect(r) {
    for (let y = Math.floor(r.y / T); y <= Math.floor((r.y + r.h - 0.01) / T); y++) for (let x = Math.floor(r.x / T); x <= Math.floor((r.x + r.w - 0.01) / T); x++) if (this.solidTile(x, y)) return true;
    for (const w of this.st.walls) if (rect(r, { x: w.cx, y: w.y, w: w.w, h: w.h })) return true;
    return false;
  }
  event(k, x, y, text) { this.st.events.push({ k, x, y, text }); }
  die(why) { if (this.st.dead) return; this.st.dead = 5; this.deaths++; this.event('die', this.p.x + 5, this.p.y + 7, why); }   // respawn in 5 frames (~83 ms)

  // one 60 Hz step. input: { l, r, j } (j = jump held)
  step(input) {
    const st = this.st, p = this.p, d = this.def; st.events = []; this.frame++; st.t++;
    if (this.won) return;
    if (st.dead) { st.dead--; if (!st.dead) { this.reset(); this.event('spawn', this.p.x, this.p.y); } return; }
    p.t++;
    let l = !!input.l, r = !!input.r; if (st.reverse) [l, r] = [r, l];
    const g = st.grav;
    // ---- horizontal
    const want = (r ? 1 : 0) - (l ? 1 : 0), ice = p.onGround && p.ice;
    const accel = ice ? 0.05 : p.onGround ? 0.45 : 0.3, max = 1.9;
    if (want) { p.vx += want * accel; p.face = want; } else { p.vx *= ice ? 0.985 : p.onGround ? 0.6 : 0.9; if (Math.abs(p.vx) < 0.05) p.vx = 0; }
    p.vx = Math.max(-max * (ice ? 1.3 : 1), Math.min(max * (ice ? 1.3 : 1), p.vx));
    // ---- jumping (coyote time + buffer + variable height)
    const pressed = input.j && !p.held; p.held = !!input.j;
    if (pressed) p.buf = 7; else if (p.buf) p.buf--;
    if (p.onGround) { p.coyote = 6; p.jumps = 0; } else if (p.coyote) p.coyote--;
    if (p.buf && p.coyote) { p.vy = -6.9 * g; p.buf = 0; p.coyote = 0; p.jumps = 1; this.event('jump', p.x, p.y); }
    else if (pressed && !p.onGround && d.double && p.jumps < 2) {
      p.jumps = 2; p.buf = 0;
      if (st.twist) { p.vy = 7 * g; this.event('twist', p.x, p.y, 'Nope! No more double jumps 😈'); }
      else { p.vy = -6.2 * g; this.event('jump2', p.x, p.y); }
    }
    if (!input.j && p.vy * g < -2.4) p.vy = -2.4 * g;   // let go early for a small hop
    p.vy += 0.42 * g;
    if (this.magnetPull()) p.vy -= 0.95;   // a humming magnet overhead yanks you up
    p.vy = Math.max(-8, Math.min(8, p.vy));
    // ---- move and collide (x then y)
    p.x += p.vx;
    if (this.solidRect(p)) { const step = Math.sign(p.vx) || 1; while (this.solidRect(p)) p.x -= step * 0.5; p.vx = 0; }
    p.y += p.vy; p.onGround = false;
    if (this.solidRect(p)) {
      const dir = Math.sign(p.vy) || g; while (this.solidRect(p)) p.y -= dir * 0.5;
      if (dir === g) { p.onGround = true; } p.vy = 0;
    }
    // what's under the feet
    const footY = g > 0 ? p.y + p.h + 1 : p.y - 1, fx0 = Math.floor(p.x / T), fx1 = Math.floor((p.x + p.w - 0.01) / T), fty = Math.floor(footY / T);
    p.ice = false;
    if (p.onGround) for (let x = fx0; x <= fx1; x++) {
      const ch = this.tile(x, fty), k = this.key(x, fty);
      if (ch === 'i') p.ice = true;
      if ((ch === 'c' || ch === 'C') && st.collapse[k] == null) st.collapse[k] = ch === 'C' ? st.t - 11 : st.t;
      if (ch === 'd' && st.vanish[k] == null) st.vanish[k] = st.t;
      if (ch === 'J') { p.vy = -10.6 * g; p.onGround = false; this.event('spring', p.x, p.y); }
      if (ch === 'B' && st.bridge == null) { st.bridge = st.t; this.event('trap', p.x, p.y, 'The bridge is going! 🌉'); }
    }
    for (const k in st.collapse) if (!st.fallen[k] && st.t - st.collapse[k] >= 14) { st.fallen[k] = st.t; const [x, y] = k.split(',').map(Number); this.event('crumble', x * T + 8, y * T + 8); }
    if (st.bridge != null) {   // the bridge falls behind you, plank by plank, left to right
      const bx = this.bridgeX0 ??= Math.min(...d.rows.map((r) => r.indexOf('B')).filter((i) => i >= 0));
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.grid[y][x] === 'B') { const k = this.key(x, y); if (!st.bfall[k] && st.t >= st.bridge + 20 + (x - bx) * 10) { st.bfall[k] = st.t; this.event('crumble', x * T + 8, y * T + 8); } }
    }
    for (const k in st.vanish) if (!st.gone[k] && st.t - st.vanish[k] >= 26) { st.gone[k] = st.t; const [x, y] = k.split(',').map(Number); this.event('vanish', x * T + 8, y * T + 8); }
    // sliding walls: wait for the trigger, slide in, hold, slide back
    for (const w of st.walls) {
      if (w.phase === 'idle' && p.x > w.trigger) { w.phase = 'in'; this.event('trap', w.cx, w.y); }
      else if (w.phase === 'in') { w.cx = Math.max(w.to, w.cx - w.speed); if (w.cx === w.to) { w.phase = 'hold'; w.t = 0; } }
      else if (w.phase === 'hold') { if (++w.t > w.hold) w.phase = 'out'; }
      else if (w.phase === 'out') { w.cx = Math.min(w.x, w.cx + w.speed * 0.5); if (w.cx === w.x) w.phase = 'done'; }
      if (rect(p, { x: w.cx, y: w.y, w: w.w, h: w.h })) { if (w.phase === 'in') p.x = w.cx - p.w; }
    }
    // ---- tiles the body touches
    const cx = p.x + p.w / 2, body = { x: p.x + 1.5, y: p.y + 1.5, w: p.w - 3, h: p.h - 3 };
    let inG = false, inRev = false, inN = false, inSwitch = false;
    for (let y = Math.floor(p.y / T); y <= Math.floor((p.y + p.h) / T); y++) for (let x = Math.floor(p.x / T); x <= Math.floor((p.x + p.w) / T); x++) {
      const ch = this.tile(x, y), k = this.key(x, y), tr = { x: x * T, y: y * T, w: T, h: T };
      if (!rect(p, tr)) continue;
      if (SPIKE.has(ch) && rect(body, { x: x * T + 3, y: y * T + 7, w: 10, h: 9 })) return this.die('Spikes! 📌');
      if (ch === 'v' && rect(body, { x: x * T + 3, y: y * T, w: 10, h: 9 })) return this.die('Ceiling spikes! 📌');
      if (ch === 't' && this.pulseOn() && rect(body, { x: x * T + 3, y: y * T, w: 10, h: 16 })) return this.die('Bad timing! ⏱️');
      if (ch === 'h' && st.popped[k] && rect(body, { x: x * T + 3, y: y * T + 7, w: 10, h: 9 })) return this.die('Surprise! 📌');
      if (ch === 'H' && st.coin && rect(body, { x: x * T + 3, y: y * T + 7, w: 10, h: 9 })) return this.die('Greed is a trap 🪙');
      if (ch === 'o' && !st.coin) { st.coin = true; this.grid[y][x] = '.'; this.event('coin', x * T + 8, y * T + 8, 'Uh oh… 😈'); }
      if (ch === 'g') inG = true;
      if (ch === 'G') inSwitch = true;
      if (ch === 'K' && rect(body, { x: x * T + 4, y: y * T, w: 8, h: 16 })) return this.die('Fake checkpoint! 🚩😈');
      if (ch === 'k' && !(this.cp && this.cp.k === k) && rect(body, tr)) { this.cp = { x: x * T + 3, y: y * T + 2, k }; this.event('rule', x * T, y * T, 'Checkpoint! ✅'); }
      if (ch === 'L' || ch === 'M') continue;
      if (ch === '<') inRev = true;
      if (ch === 'n') inN = true;
      if ((ch === 'p' || ch === 'r') && !st.portalCd) {
        const out = ch === 'p' ? 'q' : 's';
        for (let yy = 0; yy < ROWS; yy++) for (let xx = 0; xx < COLS; xx++) if (this.grid[yy][xx] === out) { p.x = xx * T + 3; p.y = yy * T + 2; }
        st.portalCd = 40; this.event('portal', p.x, p.y);
      }
    }
    if (st.portalCd) st.portalCd--;
    if (inSwitch && st.gArm) { st.grav = -st.grav; p.vy = 0; st.gArm = false; this.event('flip', p.x, p.y, 'Gravity switched! 🔃'); }
    if (!inSwitch) st.gArm = true;
    // laser beams: on for part of every beat, each emitter a little later than the one before
    if (d.laser) for (const b of this.beams()) if (this.laserOn(b.x) && rect(body, { x: b.x * T + 5, y: b.y0 * T, w: 6, h: (b.y1 - b.y0) * T })) return this.die('Zapped! 🔦');
    // your shadow replays your path a moment later: stand still and it catches you
    if (d.shadow) {
      st.trail.push([p.x, p.y]); const i = st.trail.length - 1 - d.shadow.delay;
      st.shadow = i >= 0 ? st.trail[i] : null;
      if (st.shadow && Math.abs(st.shadow[0] - p.x) < 7 && Math.abs(st.shadow[1] - p.y) < 9) return this.die('Your shadow caught you 👤');
    }
    if (inG && !st.inG) { st.grav = -st.grav; p.vy = 0; this.event('flip', p.x, p.y); }
    st.inG = inG;
    if (inRev && !st.reverse) { st.reverse = true; this.event('reverse', p.x, p.y, 'Controls reversed! 🔄'); }
    if (inN && !st.twist) { st.twist = true; this.event('rule', p.x, p.y, 'New rule: no double jumps 📜'); }
    // hidden spikes pop up when you get close
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.grid[y][x] === 'h' && !st.popped[this.key(x, y)] && Math.abs(x * T + 8 - cx) < 30 && Math.abs(y * T + 8 - (p.y + p.h / 2)) < 26) { st.popped[this.key(x, y)] = st.t; this.event('trap', x * T + 8, y * T + 8); }
    // the saw chases from the left
    if (st.saw) { if (st.t > d.saw.delay) { st.saw.on = true; st.saw.x += d.saw.speed; } if (st.saw.on && Math.hypot(st.saw.x - cx, d.saw.y - (p.y + p.h / 2)) < 15) return this.die('Sawed! 🪚'); }
    // the shy door runs away until its last spot
    if (d.doors && st.doorIx < d.doors.length - 1) { const dr = this.door(); if (Math.hypot(dr.x + 6 - cx, dr.y + 12 - (p.y + p.h / 2)) < 44) { st.doorIx++; this.event('door', dr.x, dr.y, ['Nope! 🚪💨', 'Catch me! 😜', 'Too slow! 🏃'][st.doorIx - 1] || 'Nope!'); } }
    // fake door
    const fd = this.fakeDoor(); if (fd && rect(body, fd)) return this.die('Wrong door! 😈');
    // fell off the world
    if (p.y > VH + 30 || p.y < -60) return this.die('Into the void! 🕳️');
    const dr = this.door(); if (dr && rect(body, dr)) { this.won = true; this.event('win', p.x, p.y); }
  }
  pulseOn() { return (this.st.t % 100) < 50; }
  magnetOn(x) { const m = this.def.magnet; if (!m) return false; const ph = (x >= m.split ? m.on : 0) + (m.offset || 0); return ((this.st.t + ph) % (m.on + m.off)) < m.on; }
  magnetPull() {
    if (!this.def.magnet) return false; const p = this.p, x0 = Math.floor(p.x / T), x1 = Math.floor((p.x + p.w - 0.01) / T);
    for (let x = x0; x <= x1; x++) for (let y = 0; y < Math.floor(p.y / T); y++) if (this.tile(x, y) === 'M' && this.magnetOn(x)) return true;
    return false;
  }
  laserOn(x) { const L = this.def.laser; return !!L && ((this.st.t + 400 - x * L.shift) % L.period) < L.on; }
  beams() { if (this._beams) return this._beams; const out = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.def.rows[y][x] === 'L') { let y1 = y + 1; while (y1 < ROWS && !SOLID.has(this.def.rows[y1][x])) y1++; out.push({ x, y0: y + 1, y1 }); } this._beams = out; return out; }
  // for the level checker: copy the whole state
  clone() { const s = Object.create(DevilSim.prototype); s.li = this.li; s.def = this.def; s.deaths = this.deaths; s.frame = this.frame; s.won = this.won; s.spawn = this.spawn; s.cp = this.cp; s.bridgeX0 = this.bridgeX0; s._beams = this._beams; s.grid = this.grid.map((r) => r.slice()); s.st = structuredClone({ ...this.st, events: [] }); s.p = { ...this.p }; return s; }
}

/* ---------------- the playable game ---------------- */
const keysDown = new Set();
const BG = ['#3a0d12', '#6b1620', '#b8322e'];
export class DevilGame {
  // opts: { levels, color, name, avatar, clock, viewW, scale, onLevelDone(i, ms, {deaths}), onAllDone(), onPos(pos), ghosts(), points(ms, deaths) }
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.o = opts; this.VW = opts.viewW || 480; this.S = opts.scale || 2;
    this.input = { l: false, r: false, j: false }; this.idx = 0; this.paused = true; this.done = false; this.totalDeaths = 0; this.score = 0;
    this.parts = []; this.shake = 0; this.pops = []; this.cam = 0;
    this.onKey = (e) => {
      if (/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
      const k = e.key.toLowerCase(), down = e.type === 'keydown';
      if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'w'].includes(k)) e.preventDefault();
      if (down) keysDown.add(k); else keysDown.delete(k);
      this.keys = { l: keysDown.has('arrowleft') || keysDown.has('a'), r: keysDown.has('arrowright') || keysDown.has('d'), j: keysDown.has(' ') || keysDown.has('arrowup') || keysDown.has('w') };
    };
    this.keys = { l: false, r: false, j: false };
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey);
    this.load(0); this.last = performance.now(); this.acc = 0; this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
    this.posT = setInterval(() => this.sendPos(), 250);
  }
  destroy() { cancelAnimationFrame(this.raf); clearInterval(this.posT); removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); keysDown.clear(); }
  load(i) { this.idx = i; this.sim = new DevilSim(this.o.levels[i]); this.levelStart = null; this.banner = { text: `${this.sim.def.name}`, sub: this.sim.def.hint, until: performance.now() + 1800 }; }
  start(atMs) { this.paused = false; this.levelStart = atMs; }
  resize(viewW, scale) { this.VW = viewW; this.S = scale; }
  sendPos() { if (!this.o.onPos || this.o.watch) return; const p = this.sim.p; this.o.onPos({ lv: this.idx, x: Math.round(p.x), y: Math.round(p.y), f: p.face, g: this.sim.st.grav, k: this.sim.deaths }); }
  loop(t) {
    const dt = Math.min(100, t - this.last); this.last = t; this.acc += dt;
    while (this.acc >= 1000 / 60) { this.tick(); this.acc -= 1000 / 60; }
    this.draw(); this.raf = requestAnimationFrame(this.loop);
  }
  tick() {
    if (this.o.watch) {   // spectators: follow one runner's live position
      const t = this.o.watch();
      if (t && t.lv !== this.idx && this.o.levels[t.lv] != null) this.load(t.lv);
      if (t) { if (this.lastK != null && t.k > this.lastK && t.pid === this.lastPid) { this.shake = 6; this.dust(t.x + 5, t.y + 7, 14, '#ff4d4d'); } this.lastK = t.k; this.lastPid = t.pid;
        const target = Math.max(0, Math.min(30 * T - this.VW, t.x - this.VW * 0.45)); this.cam += (target - this.cam) * 0.15; }
      this.sim.st.dead = true; this.age(); return;
    }
    if (this.paused || this.done || !this.sim || this.sim.won) { this.age(); return; }
    const inp = { l: this.keys.l || this.input.l, r: this.keys.r || this.input.r, j: this.keys.j || this.input.j };
    const wasGround = this.sim.p.onGround;
    this.sim.step(inp);
    if (!wasGround && this.sim.p.onGround && !this.sim.st.dead) this.dust(this.sim.p.x + 5, this.sim.st.grav > 0 ? this.sim.p.y + 14 : this.sim.p.y, 5, '#f3c9a8');
    for (const e of this.sim.st.events) this.react(e);
    const target = Math.max(0, Math.min(30 * T - this.VW, this.sim.p.x - this.VW * 0.45)); this.cam += (target - this.cam) * 0.15;
    this.age();
  }
  react(e) {
    const sim = this.sim;
    if (e.k === 'jump' || e.k === 'jump2') { sfx('devil', 'jump'); this.dust(e.x + 5, sim.st.grav > 0 ? e.y + 14 : e.y, 4, '#f3c9a8'); }
    else if (e.k === 'spring') sfx('devil', 'spring');
    else if (e.k === 'trap' || e.k === 'crumble' || e.k === 'vanish') { sfx('devil', 'trap'); this.dust(e.x, e.y, 6, '#2b0b0f'); }
    else if (e.k === 'coin') { sfx('devil', 'coin'); this.pop(e.x, e.y, e.text); }
    else if (e.k === 'portal') { sfx('devil', 'portal'); this.dust(e.x + 5, e.y + 7, 14, '#b69cff'); }
    else if (e.k === 'flip') sfx('devil', 'flip');
    else if (e.k === 'reverse' || e.k === 'rule' || e.k === 'door' || e.k === 'twist') { sfx('devil', 'trap'); this.pop(e.x, e.y - 10, e.text); }
    else if (e.k === 'die') { sfx('devil', 'splat'); this.shake = 10; this.dust(e.x, e.y, 22, '#ff4d4d'); this.pop(e.x - 10, e.y - 16, e.text); }
    else if (e.k === 'win') this.levelDone();
  }
  levelDone() {
    const ms = Math.max(0, Math.round(this.o.clock() - this.levelStart)), deaths = this.sim.deaths; this.totalDeaths += deaths;
    const pts = this.o.points ? this.o.points(ms, deaths) : 0; this.score += pts;
    this.dust(this.sim.p.x + 5, this.sim.p.y, 40, '#ffc83d');
    this.o.onLevelDone && this.o.onLevelDone(this.idx, ms, { deaths });
    if (this.idx + 1 < this.o.levels.length) {
      sfx('devil', 'clear'); this.banner = { text: `Escaped! +${pts} pts`, sub: deaths ? `${deaths} 💀 on the way` : 'Flawless 😎', until: performance.now() + 1500 };
      setTimeout(() => { if (this.done) return; this.load(this.idx + 1); this.start(this.o.clock()); }, 1500);
    } else { sfx('devil', 'clear'); this.done = true; this.banner = { text: `You beat the Devil! ${this.score} pts`, sub: `${this.totalDeaths} deaths in total`, until: Infinity }; this.o.onAllDone && this.o.onAllDone(); }
  }
  dust(x, y, n, col) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.4, life: 26 + Math.random() * 14, c: col }); }
  pop(x, y, text) { if (text) this.pops.push({ x, y, text, life: 80 }); }
  age() { for (const q of this.parts) { q.x += q.vx; q.y += q.vy; q.vy += 0.12; q.life--; } this.parts = this.parts.filter((q) => q.life > 0); for (const q of this.pops) { q.life--; q.y -= 0.3; } this.pops = this.pops.filter((q) => q.life > 0); if (this.shake) this.shake--; }

  draw() {
    const c = this.ctx, sim = this.sim, st = sim.st, now = performance.now();
    const sx = this.shake ? (Math.random() - 0.5) * this.shake * 0.6 : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake * 0.6 : 0;
    c.setTransform(this.S, 0, 0, this.S, 0, 0);
    const W = this.VW, bg = c.createLinearGradient(0, 0, 0, VH); bg.addColorStop(0, BG[0]); bg.addColorStop(0.65, BG[1]); bg.addColorStop(1, BG[2]); c.fillStyle = bg; c.fillRect(0, 0, W, VH);
    // far silhouettes: horns and towers of the devil's office
    c.fillStyle = 'rgba(20,4,8,.35)'; for (let i = 0; i < 9; i++) { const x = ((i * 70 - this.cam * 0.3) % (W + 140) + W + 140) % (W + 140) - 70, h = 50 + ((i * 37) % 50); c.fillRect(x, VH - 40 - h, 34, h + 40); c.beginPath(); c.moveTo(x, VH - 40 - h); c.lineTo(x + 6, VH - 52 - h); c.lineTo(x + 12, VH - 40 - h); c.moveTo(x + 22, VH - 40 - h); c.lineTo(x + 28, VH - 52 - h); c.lineTo(x + 34, VH - 40 - h); c.fill(); }
    c.save(); c.translate(-Math.round(this.cam) + sx, sy);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const ch = sim.grid[y][x], k = sim.key(x, y), px = x * T, py = y * T;
      if (ch === '#' || ch === 'f' || ((ch === 'c' || ch === 'C') && !st.fallen[k]) || (ch === 'd' && !st.gone[k])) {
        let oy = 0; if ((ch === 'c' || ch === 'C') && st.collapse[k] != null) oy = Math.sin((st.t - st.collapse[k]) * 1.4) * 1.2;
        let a = 1; if (ch === 'd' && st.vanish[k] != null) a = 1 - (st.t - st.vanish[k]) / 26;
        c.globalAlpha = Math.max(0.15, a); this.block(px, py + oy, ch === 'f'); c.globalAlpha = 1;
      } else if ((ch === 'c' || ch === 'C') && st.fallen[k]) { const fy = (st.t - st.fallen[k]) * 3; if (fy < 120) this.block(px, py + fy, false); }
      else if (ch === 'i') { c.fillStyle = '#bfe9ff'; c.fillRect(px, py, T, T); c.fillStyle = '#e9f8ff'; c.fillRect(px, py, T, 3); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(px + 3, py + 6, 6, 1.5); c.fillStyle = '#7cc6ea'; c.fillRect(px, py + T - 2, T, 2); }
      else if (ch === '^') this.spikes(px, py, 1);
      else if (ch === 'v') this.spikes(px, py, -1);
      else if (ch === 't') { if (sim.pulseOn()) this.spikes(px, py, -1, 16); else { c.fillStyle = '#2b0b0f'; c.fillRect(px + 2, py, 12, 3); } }
      else if (ch === 'h' && st.popped[k]) this.spikes(px, py, 1, Math.min(9, (st.t - st.popped[k]) * 3));
      else if (ch === 'H' && st.coin) this.spikes(px, py, 1);
      else if (ch === 'o') { const b = Math.sin(now / 200) * 1.5; const g = c.createRadialGradient(px + 6, py + 6 + b, 1, px + 8, py + 8 + b, 7); g.addColorStop(0, '#fff6c2'); g.addColorStop(1, '#e0a10a'); c.fillStyle = g; c.beginPath(); c.arc(px + 8, py + 8 + b, 5.5, 0, 7); c.fill(); }
      else if (ch === 'J') { c.fillStyle = '#2b0b0f'; c.fillRect(px + 1, py + 10, 14, 6); c.strokeStyle = '#ffc83d'; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(px + 3, py + 10 - i * 2); c.lineTo(px + 13, py + 9 - i * 2); } c.stroke(); c.fillStyle = '#ff6fa8'; c.fillRect(px, py + 2, 16, 3); }
      else if (ch === 'p' || ch === 'r' || ch === 'q' || ch === 's') { const inP = ch === 'p' || ch === 'r'; c.strokeStyle = ch === 'p' || ch === 'q' ? '#b69cff' : '#3ad1ff'; c.lineWidth = 2; c.globalAlpha = inP ? 1 : 0.45; c.beginPath(); c.ellipse(px + 8, py + 6, 6, 10 + Math.sin(now / 160) * 1, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
      else if (ch === 'X') this.door(px + 2, py - 8, true);
      else if (ch === 'M') { const on = sim.magnetOn(x); c.fillStyle = '#3a3f4e'; c.fillRect(px, py, T, T); c.fillStyle = on ? '#ff4d4d' : '#8a3a3a'; c.fillRect(px + 2, py + 8, 5, 8); c.fillRect(px + 9, py + 8, 5, 8); c.fillStyle = '#d7dbe3'; c.fillRect(px + 2, py + 13, 5, 3); c.fillRect(px + 9, py + 13, 5, 3);
        if (on) { c.strokeStyle = `rgba(255,120,120,${0.35 + Math.sin(now / 60) * 0.2})`; c.lineWidth = 1; for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(px + 8, py + 16, 4 + k * 5 + (now / 40) % 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); } } }
      else if (ch === 'L') { c.fillStyle = '#2b2f3a'; c.fillRect(px + 2, py, 12, 10); c.fillStyle = sim.laserOn(x) ? '#ff3b3b' : '#7a1f1f'; c.beginPath(); c.arc(px + 8, py + 10, 3, 0, 7); c.fill(); }
      else if (ch === 'G') { c.fillStyle = 'rgba(182,156,255,.25)'; c.fillRect(px + 1, py + 1, 14, 14); c.strokeStyle = '#b69cff'; c.lineWidth = 1.5; c.beginPath(); c.arc(px + 8, py + 8, 5, 0.2, 2.9); c.stroke(); c.beginPath(); c.arc(px + 8, py + 8, 5, 3.3, 6.0); c.stroke(); c.fillStyle = '#b69cff'; c.fillRect(px + 12, py + 6, 2, 3); c.fillRect(px + 2, py + 7, 2, 3); }
      else if (ch === 'k' || ch === 'K') { const got = ch === 'k' && sim.cp && sim.cp.k === sim.key(x, y); c.fillStyle = '#d7dbe3'; c.fillRect(px + 4, py + 1, 2, 15); c.fillStyle = got ? '#34d399' : '#ffc83d'; c.beginPath(); c.moveTo(px + 6, py + 2); c.lineTo(px + 15, py + 5); c.lineTo(px + 6, py + 8); c.fill(); }
      else if (ch === 'B' && !st.bfall[k]) { let oy = 0; if (st.bridge != null) { const due = st.bridge + 20 + (x - (sim.bridgeX0 || 0)) * 10 - st.t; if (due < 12) oy = Math.sin(st.t * 1.6) * 1.2; } c.fillStyle = '#8a5a2b'; c.fillRect(px, py + oy, T, 6); c.fillStyle = '#b07a42'; c.fillRect(px + 1, py + 1 + oy, T - 2, 3); c.fillStyle = '#4a3018'; c.fillRect(px + 7, py + oy, 1.5, 6); }
      else if (ch === 'B' && st.bfall[k]) { const fy = (st.t - st.bfall[k]) * 3; if (fy < 120) { c.fillStyle = '#8a5a2b'; c.fillRect(px, py + fy, T, 6); } }
    }
    for (const w of st.walls) { this.block(w.cx, w.y, false, w.w, w.h); }
    if (sim.def.laser) for (const b of sim.beams()) { const on = sim.laserOn(b.x), bx = b.x * T + 8; if (on) { const g = c.createLinearGradient(bx - 4, 0, bx + 4, 0); g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(0.5, 'rgba(255,90,90,.95)'); g.addColorStop(1, 'rgba(255,40,40,0)'); c.fillStyle = g; c.fillRect(bx - 4, b.y0 * T, 8, (b.y1 - b.y0) * T); c.fillStyle = '#fff'; c.fillRect(bx - 0.5, b.y0 * T, 1, (b.y1 - b.y0) * T); } else { c.strokeStyle = 'rgba(255,80,80,.25)'; c.setLineDash([2, 4]); c.beginPath(); c.moveTo(bx, b.y0 * T); c.lineTo(bx, b.y1 * T); c.stroke(); c.setLineDash([]); } }
    if (st.shadow) { c.globalAlpha = 0.55; this.hero(st.shadow[0], st.shadow[1], '#120308', 1, st.grav, null, null, '👤'); c.globalAlpha = 1; }
    if (st.saw && st.saw.on) this.saw(st.saw.x, sim.def.saw.y, now);
    const dr = sim.door(); if (dr) this.door(dr.x, dr.y, false);
    // ghosts of the other players
    const focus = this.o.watch ? this.o.watch() : null;
    for (const g of (this.o.ghosts ? this.o.ghosts() : [])) if (g.lv === this.idx) { const f = focus && g.pid === focus.pid; c.globalAlpha = f ? 1 : 0.4; this.hero(g.x, g.y, g.color, g.f, g.g || 1, null, g.avatar, f ? `${g.name} 💀${g.k || 0}` : g.name, f); c.globalAlpha = 1; }
    if (!st.dead) this.hero(sim.p.x, sim.p.y, this.o.color, sim.p.face, st.grav, sim.p, this.o.avatar, this.o.name, true);
    for (const q of this.parts) { c.globalAlpha = Math.max(0, q.life / 40); c.fillStyle = q.c; c.fillRect(q.x - 1, q.y - 1, 2.4, 2.4); } c.globalAlpha = 1;
    c.font = 'bold 8px Inter, sans-serif'; c.textAlign = 'center';
    for (const q of this.pops) { c.globalAlpha = Math.min(1, q.life / 30); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(q.text, q.x, q.y); c.fillStyle = '#fff'; c.fillText(q.text, q.x, q.y); } c.globalAlpha = 1;
    c.restore();
    // HUD
    c.fillStyle = 'rgba(10,4,6,.55)'; c.fillRect(0, 0, W, 18); c.fillStyle = '#fff'; c.font = 'bold 9px Inter, sans-serif'; c.textAlign = 'left';
    const secs = this.levelStart != null && !this.paused ? Math.max(0, (this.o.clock() - this.levelStart) / 1000) : 0;
    c.fillText(`${this.idx + 1}/${this.o.levels.length} ${sim.def.name}`, 6, 12); c.textAlign = 'center';
    if (this.o.watch) { c.fillText(focus ? `👁 Watching ${focus.name}` : '👁 Waiting for runners…', W / 2, 12); c.textAlign = 'right'; if (focus) c.fillText(`💀 ${focus.total != null ? focus.total : focus.k || 0} deaths`, W - 6, 12); }
    else {
      c.fillText(sim.won || this.done ? '' : `⏱ ${secs.toFixed(1)}s`, W / 2, 12);
      c.textAlign = 'right'; c.fillText(`💀 ${this.totalDeaths + sim.deaths}  ⭐ ${this.score}${st.reverse ? '  🔄' : ''}${st.grav < 0 ? '  🙃' : ''}`, W - 6, 12);
    }
    if (this.banner && now < this.banner.until) { c.fillStyle = 'rgba(10,4,6,.78)'; c.beginPath(); c.roundRect(W / 2 - 140, VH / 2 - 30, 280, 50, 10); c.fill(); c.fillStyle = '#ffc83d'; c.font = 'bold 14px Sora, Inter, sans-serif'; c.textAlign = 'center'; c.fillText(this.banner.text, W / 2, VH / 2 - 9); if (this.banner.sub) { c.fillStyle = '#fff'; c.font = '9px Inter, sans-serif'; c.fillText(this.banner.sub, W / 2, VH / 2 + 9); } }
  }
  block(px, py, fake, w = T, h = T) {   // dark stone with a warm rim; fake blocks are a shade lighter, if you look closely
    const c = this.ctx; c.fillStyle = fake ? '#2f1114' : '#22070b'; c.fillRect(px, py, w, h);
    c.fillStyle = fake ? '#6b2a2e' : '#5c1a20'; c.fillRect(px, py, w, 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(px, py + h - 2, w, 2); c.fillRect(px + w - 2, py, 2, h);
  }
  spikes(px, py, dir, hgt = 9) {
    const c = this.ctx; c.fillStyle = '#e8e2dc';
    for (let k = 0; k < 3; k++) { c.beginPath(); if (dir > 0) { c.moveTo(px + 1 + k * 5, py + 16); c.lineTo(px + 3.5 + k * 5, py + 16 - hgt); c.lineTo(px + 6 + k * 5, py + 16); } else { c.moveTo(px + 1 + k * 5, py); c.lineTo(px + 3.5 + k * 5, py + hgt); c.lineTo(px + 6 + k * 5, py); } c.fill(); }
  }
  door(x, y, fake) {
    const c = this.ctx; c.fillStyle = '#1a0507'; c.fillRect(x - 2, y - 2, 16, 26);
    const g = c.createLinearGradient(x, y, x + 12, y); g.addColorStop(0, fake ? '#d9a441' : '#ffcc4d'); g.addColorStop(1, fake ? '#a06d17' : '#c98a12'); c.fillStyle = g; c.fillRect(x, y, 12, 24);
    c.fillStyle = '#1a0507'; c.beginPath(); c.arc(x + 9, y + 13, 1.2, 0, 7); c.fill();
  }
  saw(x, y, now) {
    const c = this.ctx; c.save(); c.translate(x, y); c.rotate(now / 60); c.fillStyle = '#c9ced6';
    c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 9 : 12.5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
    c.fillStyle = '#6b7280'; c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); c.restore();
  }
  hero(x, y, col, face, grav, p, avatar, name, me) {   // a round little runner with horns, wearing the player's avatar
    const c = this.ctx, cx = x + 5, cy = y + 7; c.save(); c.translate(cx, cy); if (grav < 0) c.scale(1, -1);
    const squash = p && !p.onGround ? 1.08 : 1;
    c.fillStyle = col; c.beginPath(); c.ellipse(0, 1, 6.5, 7.5 * squash, 0, 0, 7); c.fill();
    c.fillStyle = '#1a0507'; c.beginPath(); c.moveTo(-5, -5); c.lineTo(-6.5, -10); c.lineTo(-2.5, -6.5); c.moveTo(5, -5); c.lineTo(6.5, -10); c.lineTo(2.5, -6.5); c.fill();
    const img = avatarImage(avatar);
    if (img) { c.save(); c.beginPath(); c.arc(0, 0, 4.6, 0, 7); c.clip(); if (grav < 0) c.scale(1, -1); c.drawImage(img, -4.6, -4.6, 9.2, 9.2); c.restore(); }
    else if (avatar && String(avatar).startsWith('e:')) { if (grav < 0) c.scale(1, -1); c.font = '9px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(avatar.slice(2), 0, 0.5); c.textBaseline = 'alphabetic'; }
    else { c.fillStyle = '#fff'; c.beginPath(); c.arc(face * 2, -1, 1.6, 0, 7); c.arc(face * 2 - 3.2, -1, 1.6, 0, 7); c.fill(); c.fillStyle = '#1a0507'; c.beginPath(); c.arc(face * 2.4, -1, 0.8, 0, 7); c.arc(face * 2.4 - 3.2, -1, 0.8, 0, 7); c.fill(); }
    c.restore();
    if (name) { c.font = 'bold 6px Inter, sans-serif'; const w = c.measureText(name).width + 6, ty = grav < 0 ? y + 26 : y - 12; c.fillStyle = me ? col : 'rgba(10,4,6,.7)'; c.beginPath(); c.roundRect(cx - w / 2, ty - 7, w, 9, 4); c.fill(); c.fillStyle = me ? '#1a0507' : '#fff'; c.textAlign = 'center'; c.fillText(name, cx, ty); }
  }
}
export const DEVIL_VIEW = { w: 480, h: VH, narrow: 304 };
