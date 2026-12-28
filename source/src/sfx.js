// Raxy-Gaming.PK sound: every effect and the music are synthesized with the Web Audio API, so there are no audio files
// to download or break. Each game has its own sound pack, and the site has seven original chiptune songs (below).
// Settings (sound effects on/off, music on/off) are saved on this device.
const KEY = 'mct-audio';
let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
const listeners = new Set();
export const audio = {
  settings: (() => { try { return { sfx: true, music: true, ...(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { return { sfx: true, music: true }; } })(),
  set(patch) { Object.assign(this.settings, patch); try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* off */ } listeners.forEach((fn) => fn(this.settings)); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
function ac() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!AC) return null;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = audio.settings.music ? 0.32 : 0; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// browsers only allow sound after the first tap/click/key on the page
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => ac(), { passive: true });
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// no sound at all until the visitor has tapped the page once (otherwise browsers queue it up and play it late)
const activated = () => typeof navigator === 'undefined' || !navigator.userActivation || navigator.userActivation.hasBeenActive;

function tone(f, dur, o = {}) {
  const c = ac(); if (!c) return; const t = (o.at != null ? o.at : c.currentTime) + (o.delay || 0);
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type || 'square'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.slide || dur));
  if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f * 0.03; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur); }
  const v = o.vol == null ? 0.2 : o.vol;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(o.bus || sfxBus); osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(dur, o = {}) {
  const c = ac(); if (!c) return; const t = (o.at != null ? o.at : c.currentTime) + (o.delay || 0);
  const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.f || 2000, t); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + dur); f.Q.value = o.q || 1;
  const g = c.createGain(); const v = o.vol == null ? 0.2 : o.vol; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(o.bus || sfxBus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
const later = (fn, secs) => setTimeout(() => { if (audio.settings.sfx) try { fn(); } catch { /* audio not available */ } }, secs * 1000);
const arp = (notes, step, o = {}) => notes.forEach((m, i) => tone(mtof(m), o.len || step * 1.6, { ...o, delay: (o.delay || 0) + i * step }));

/* ---------- sound packs ---------- */
const PACKS = {
  ui: {
    brand: () => { tone(mtof(67), 0.12, { type: 'triangle', vol: 0.12 }); tone(mtof(74), 0.12, { type: 'triangle', vol: 0.12, delay: 0.11 }); tone(mtof(79), 0.42, { type: 'triangle', vol: 0.13, delay: 0.22, vib: 5 }); },   // the Raxy sound logo: three rising notes
    click: () => tone(1200, 0.05, { type: 'square', vol: 0.08, to: 900 }),
    pop: () => tone(600, 0.09, { type: 'sine', vol: 0.15, to: 1100, slide: 0.06 }),
    whoosh: () => { noise(0.3, { f: 300, fTo: 3600, q: 1.2, vol: 0.06 }); tone(220, 0.22, { type: 'sine', vol: 0.03, to: 660 }); },   // moving between screens
    sparkle: () => arp([84, 88, 91, 96], 0.045, { type: 'sine', vol: 0.09, len: 0.28 }),   // a new theme
    boing: () => tone(150, 0.42, { type: 'triangle', vol: 0.16, to: 520, slide: 0.12, vib: 14 }),
    dingdong: () => { tone(mtof(79), 0.35, { type: 'sine', vol: 0.13 }); tone(mtof(72), 0.55, { type: 'sine', vol: 0.13, delay: 0.22 }); },   // someone joined
    horn: () => { tone(330, 0.6, { type: 'sawtooth', vol: 0.05, to: 690, slide: 0.12, vib: 9 }); tone(332, 0.6, { type: 'square', vol: 0.03, to: 694, slide: 0.12, vib: 9 }); noise(0.3, { f: 2600, q: 3, vol: 0.03 }); },   // party horn
  },
  react: {   // talk-bar reactions: everyone in the room hears them
    '😂': () => arp([84, 86, 84, 86, 84, 81], 0.065, { type: 'triangle', vol: 0.08, len: 0.08 }),
    '🔥': () => { noise(0.45, { f: 500, fTo: 2600, q: 0.8, vol: 0.08 }); tone(140, 0.4, { type: 'sawtooth', vol: 0.03, to: 300 }); },
    '👏': () => { for (let i = 0; i < 6; i++) noise(0.05, { f: 1400 + Math.random() * 900, q: 1.5, vol: 0.12, delay: i * 0.09 + Math.random() * 0.03 }); },
    '😱': () => tone(1100, 0.6, { type: 'sawtooth', vol: 0.05, to: 260, slide: 0.55, vib: 7 }),
    '🎉': () => { PACKS.ui.horn(); arp([79, 84, 88], 0.06, { type: 'square', vol: 0.05, delay: 0.35 }); },
    '😈': () => [0, 1, 2].forEach((i) => tone(mtof(50 - i), 0.18, { type: 'square', vol: 0.06, delay: i * 0.16 })),
    '💀': () => { tone(400, 0.12, { type: 'square', vol: 0.06, to: 120 }); tone(90, 0.3, { type: 'triangle', vol: 0.15, delay: 0.1, to: 60 }); },
    '❤️': () => { tone(mtof(76), 0.18, { type: 'sine', vol: 0.1 }); tone(mtof(84), 0.4, { type: 'sine', vol: 0.1, delay: 0.14, vib: 5 }); },
  },
  trivia: {
    question: () => { tone(500, 0.12, { type: 'sine', vol: 0.12, to: 900 }); noise(0.25, { f: 800, fTo: 3000, vol: 0.05 }); },
    tick: () => tone(1500, 0.04, { type: 'square', vol: 0.06 }),
    lock: () => tone(880, 0.08, { type: 'triangle', vol: 0.15, to: 1320 }),
    correct: () => { arp([76, 79, 84], 0.07, { type: 'sine', vol: 0.2 }); tone(mtof(88), 0.5, { type: 'triangle', vol: 0.08, delay: 0.21 }); },
    wrong: () => { tone(160, 0.35, { type: 'sawtooth', vol: 0.12, to: 90 }); tone(165, 0.35, { type: 'square', vol: 0.06, to: 95 }); },
    reveal: () => noise(0.35, { f: 400, fTo: 4000, vol: 0.06, q: 2 }),
    round: () => arp([60, 64, 67, 72], 0.08, { type: 'square', vol: 0.1 }),
    win: () => { arp([60, 64, 67, 72, 76, 79], 0.09, { type: 'square', vol: 0.12 }); [72, 76, 79, 84].forEach((m) => tone(mtof(m), 0.9, { type: 'triangle', vol: 0.08, delay: 0.6 })); later(PACKS.ui.horn, 1.3); },
    lose: () => [0, 1, 2, 3].forEach((i) => tone(mtof(55 - i), 0.32 + (i === 3 ? 0.5 : 0), { type: 'triangle', vol: 0.18, vib: i === 3 ? 6 : 0, delay: i * 0.3 })),
  },
  ludo: {
    dice: () => { for (let i = 0; i < 7; i++) noise(0.04, { f: 1500 + Math.random() * 2500, q: 8, vol: 0.14, delay: i * 0.055 + Math.random() * 0.02 }); tone(180, 0.06, { type: 'triangle', vol: 0.12, delay: 0.4 }); },
    step: () => tone(520, 0.06, { type: 'triangle', vol: 0.12, to: 420 }),
    six: () => arp([79, 83, 86, 91], 0.05, { type: 'square', vol: 0.08 }),
    capture: () => { tone(900, 0.25, { type: 'sawtooth', vol: 0.12, to: 120 }); noise(0.2, { f: 3000, fTo: 300, vol: 0.1 }); },
    home: () => arp([72, 76, 79, 84, 88], 0.06, { type: 'sine', vol: 0.16 }),
    win: () => PACKS.trivia.win(), lose: () => PACKS.trivia.lose(),
  },
  snakes: {
    dice: () => { for (let i = 0; i < 6; i++) noise(0.045, { f: 900 + Math.random() * 1800, q: 6, vol: 0.13, delay: i * 0.06 }); },
    step: () => tone(740, 0.05, { type: 'sine', vol: 0.14, to: 980 }),
    ladder: () => arp([60, 62, 64, 65, 67, 69, 71, 72], 0.045, { type: 'square', vol: 0.08 }),
    snake: () => { tone(1200, 0.7, { type: 'sine', vol: 0.15, to: 180, slide: 0.7 }); noise(0.6, { f: 5000, q: 0.7, vol: 0.05, delay: 0.1 }); },
    win: () => PACKS.trivia.win(), lose: () => PACKS.trivia.lose(),
  },
  dash: {
    jump: () => tone(330, 0.13, { type: 'square', vol: 0.09, to: 760, slide: 0.1 }),
    double: () => tone(520, 0.12, { type: 'square', vol: 0.09, to: 1180, slide: 0.1 }),
    coin: () => { tone(mtof(88), 0.08, { type: 'square', vol: 0.08 }); tone(mtof(93), 0.25, { type: 'square', vol: 0.08, delay: 0.07 }); },
    box: () => { tone(220, 0.08, { type: 'square', vol: 0.12, to: 140 }); PACKS.dash.coin(); },
    stomp: () => { tone(260, 0.12, { type: 'square', vol: 0.14, to: 70 }); noise(0.08, { f: 600, vol: 0.12 }); },
    power: () => arp([60, 67, 72, 76, 79, 84, 88], 0.05, { type: 'square', vol: 0.09 }),
    hurt: () => { tone(500, 0.5, { type: 'square', vol: 0.12, to: 110, slide: 0.5 }); },
    checkpoint: () => arp([79, 84], 0.09, { type: 'triangle', vol: 0.18 }),
    level: () => { arp([67, 72, 76, 79, 84], 0.08, { type: 'square', vol: 0.11 }); [72, 79, 84].forEach((m) => tone(mtof(m), 0.8, { type: 'triangle', vol: 0.08, delay: 0.42 })); },
    finish: () => { arp([60, 64, 67, 72, 67, 72, 76, 79, 84], 0.085, { type: 'square', vol: 0.11 }); [72, 76, 79, 84].forEach((m) => tone(mtof(m), 1.2, { type: 'triangle', vol: 0.08, delay: 0.8 })); later(PACKS.ui.horn, 1.1); },
    count: () => tone(660, 0.15, { type: 'square', vol: 0.12 }),
    go: () => tone(1320, 0.35, { type: 'square', vol: 0.13 }),
  },
  tank: {   // Tank Fire: heavy cannons, metal and explosions
    fire: () => { noise(0.16, { filter: 'lowpass', f: 1400, fTo: 180, vol: 0.32 }); tone(150, 0.18, { type: 'sine', vol: 0.3, to: 45 }); },
    fireFar: () => { noise(0.12, { filter: 'lowpass', f: 700, fTo: 150, vol: 0.12 }); tone(120, 0.14, { type: 'sine', vol: 0.1, to: 50 }); },
    missile: () => { noise(0.5, { filter: 'bandpass', f: 600, fTo: 2400, q: 2, vol: 0.18 }); tone(90, 0.3, { type: 'sawtooth', vol: 0.12, to: 40 }); },
    boom: () => { noise(0.7, { filter: 'lowpass', f: 900, fTo: 60, vol: 0.5 }); tone(70, 0.6, { type: 'sine', vol: 0.42, to: 28 }); noise(0.25, { f: 3000, vol: 0.12, delay: 0.03 }); },
    boomFar: () => { noise(0.5, { filter: 'lowpass', f: 400, fTo: 60, vol: 0.2 }); tone(60, 0.4, { type: 'sine', vol: 0.15, to: 30 }); },
    hit: () => { tone(1300, 0.08, { type: 'square', vol: 0.1, to: 500 }); noise(0.06, { f: 4000, vol: 0.12 }); },
    hurt: () => { tone(220, 0.16, { type: 'sawtooth', vol: 0.16, to: 90 }); noise(0.12, { f: 1200, vol: 0.16 }); },
    ricochet: () => tone(2200, 0.14, { type: 'triangle', vol: 0.06, to: 900, slide: 0.12 }),
    crate: () => { noise(0.18, { f: 700, q: 3, vol: 0.2 }); tone(180, 0.1, { type: 'square', vol: 0.06, to: 90 }); },
    reload: () => { tone(900, 0.04, { type: 'square', vol: 0.07 }); tone(600, 0.06, { type: 'square', vol: 0.07, delay: 0.12 }); tone(1100, 0.05, { type: 'square', vol: 0.08, delay: 0.3 }); },
    empty: () => tone(1500, 0.03, { type: 'square', vol: 0.05 }),
    pickup: () => arp([69, 73, 76, 81], 0.05, { type: 'triangle', vol: 0.12 }),
    shield: () => tone(300, 0.5, { type: 'sine', vol: 0.15, to: 900, slide: 0.4, vib: 12 }),
    special: () => tone(500, 0.25, { type: 'square', vol: 0.09, to: 1200, slide: 0.2 }),
    respawn: () => { tone(mtof(64), 0.1, { type: 'triangle', vol: 0.1 }); tone(mtof(71), 0.2, { type: 'triangle', vol: 0.1, delay: 0.1 }); },
    kill: () => { tone(mtof(84), 0.08, { type: 'square', vol: 0.09 }); tone(mtof(91), 0.2, { type: 'square', vol: 0.09, delay: 0.08 }); },
    count: () => tone(440, 0.15, { type: 'square', vol: 0.12 }),
    go: () => { tone(880, 0.25, { type: 'square', vol: 0.12 }); noise(0.3, { filter: 'lowpass', f: 600, fTo: 100, vol: 0.2 }); },
    storm: () => tone(80, 0.6, { type: 'sawtooth', vol: 0.05, vib: 6 }),
    win: () => { arp([60, 64, 67, 72, 76, 79, 84], 0.08, { type: 'square', vol: 0.11 }); tone(mtof(72), 1.2, { type: 'triangle', vol: 0.1, delay: 0.6 }); later(PACKS.ui.horn, 1.1); },
  },
  turbo: {   // Turbo Drift: engines, tyres and gadgets
    count: () => tone(392, 0.18, { type: 'square', vol: 0.12 }),
    go: () => { tone(784, 0.35, { type: 'square', vol: 0.13 }); noise(0.4, { filter: 'lowpass', f: 900, fTo: 200, vol: 0.18 }); },
    screech: () => noise(0.35, { f: 2400, q: 6, vol: 0.06 }),
    boost: () => { noise(0.5, { filter: 'bandpass', f: 500, fTo: 3000, q: 1.5, vol: 0.16 }); tone(220, 0.4, { type: 'sawtooth', vol: 0.06, to: 660 }); },
    nitro: () => noise(0.25, { filter: 'bandpass', f: 1200, fTo: 2600, vol: 0.08 }),
    jump: () => tone(300, 0.3, { type: 'triangle', vol: 0.1, to: 600, slide: 0.25 }),
    land: () => { noise(0.18, { filter: 'lowpass', f: 600, fTo: 120, vol: 0.22 }); tone(90, 0.15, { type: 'sine', vol: 0.2, to: 50 }); },
    thud: () => { noise(0.14, { filter: 'lowpass', f: 900, fTo: 150, vol: 0.25 }); tone(120, 0.12, { type: 'square', vol: 0.08, to: 60 }); },
    pickup: () => arp([72, 76, 79, 84], 0.045, { type: 'square', vol: 0.09 }),
    missile: () => { noise(0.6, { filter: 'bandpass', f: 700, fTo: 2600, q: 2, vol: 0.16 }); tone(160, 0.4, { type: 'sawtooth', vol: 0.08, to: 90 }); },
    explode: () => { noise(0.6, { filter: 'lowpass', f: 1000, fTo: 70, vol: 0.4 }); tone(70, 0.5, { type: 'sine', vol: 0.3, to: 30 }); },
    trap: () => { tone(1800, 0.2, { type: 'square', vol: 0.06, vib: 30 }); noise(0.2, { f: 5000, vol: 0.1 }); },
    shield: () => tone(330, 0.5, { type: 'sine', vol: 0.14, to: 990, slide: 0.4, vib: 10 }),
    ram: () => { noise(0.2, { filter: 'lowpass', f: 1400, fTo: 200, vol: 0.3 }); tone(140, 0.2, { type: 'square', vol: 0.1, to: 50 }); },
    spin: () => tone(700, 0.5, { type: 'triangle', vol: 0.08, to: 180, slide: 0.45, vib: 14 }),
    lap: () => { tone(mtof(79), 0.1, { type: 'square', vol: 0.1 }); tone(mtof(86), 0.25, { type: 'square', vol: 0.1, delay: 0.1 }); },
    best: () => arp([79, 83, 86, 91], 0.06, { type: 'triangle', vol: 0.11 }),
    finish: () => { arp([60, 64, 67, 72, 76, 79, 84, 88], 0.07, { type: 'square', vol: 0.11 }); tone(mtof(72), 1.2, { type: 'triangle', vol: 0.1, delay: 0.6 }); later(PACKS.ui.horn, 1.1); },
  },
  devil: {   // Devil's Door: crisp retro synth
    jump: () => tone(300, 0.11, { type: 'square', vol: 0.08, to: 700, slide: 0.09 }),
    spring: () => tone(180, 0.35, { type: 'triangle', vol: 0.2, to: 900, slide: 0.18, vib: 18 }),
    trap: () => { tone(110, 0.22, { type: 'sawtooth', vol: 0.1, to: 70 }); noise(0.1, { f: 900, vol: 0.08 }); },
    coin: () => { tone(mtof(88), 0.07, { type: 'square', vol: 0.08 }); tone(mtof(82), 0.3, { type: 'square', vol: 0.08, delay: 0.07, to: mtof(70) }); },
    portal: () => tone(240, 0.3, { type: 'sine', vol: 0.18, to: 1400, slide: 0.28, vib: 9 }),
    flip: () => tone(900, 0.25, { type: 'triangle', vol: 0.14, to: 200, slide: 0.24 }),
    splat: () => { noise(0.22, { filter: 'lowpass', f: 1800, fTo: 200, vol: 0.28 }); tone(220, 0.25, { type: 'square', vol: 0.1, to: 60 }); },
    clear: () => { arp([64, 67, 71, 76], 0.07, { type: 'square', vol: 0.1 }); tone(mtof(83), 0.6, { type: 'triangle', vol: 0.09, delay: 0.3 }); },
    count: () => tone(520, 0.15, { type: 'square', vol: 0.12 }),
    go: () => { tone(1040, 0.2, { type: 'square', vol: 0.12 }); tone(780, 0.35, { type: 'square', vol: 0.08, delay: 0.1 }); },
    finish: () => { arp([57, 60, 64, 69, 72, 76, 81], 0.08, { type: 'square', vol: 0.11 }); tone(mtof(69), 1.2, { type: 'triangle', vol: 0.09, delay: 0.6 }); later(PACKS.ui.horn, 1.1); },
  },
};
// the sound logo plays once per visit, on the first tap (browsers allow sound only after one)
export function brandChime() {
  try { if (sessionStorage.getItem('raxy-chime')) return; } catch { return; }
  const once = () => { removeEventListener('pointerdown', once, true); try { sessionStorage.setItem('raxy-chime', '1'); } catch { /* off */ } sfx('ui', 'brand'); };
  addEventListener('pointerdown', once, true);
}
export function sfx(pack, name) {
  if (!audio.settings.sfx || !activated()) return;
  const fn = (PACKS[pack] || {})[name] || PACKS.ui[name]; if (!fn || !ac()) return;
  try { fn(); } catch { /* audio not available */ }
}

// a continuous engine note for racing games: set(speed 0..1, boosting) every frame; stop() when done
export function engineSound() {
  const c = ac(); if (!c) return { set() {}, stop() {} };
  const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.0001;
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus); o1.start(); o2.start();
  let last = -1;
  return {
    set(speed, boost) {
      const t = c.currentTime, on = audio.settings.sfx ? 1 : 0, sp = Math.max(0, Math.min(1, speed)), key = Math.round(sp * 60) + (boost ? 100 : 0) + on * 1000;
      if (key === last) return; last = key;
      const fq = 48 + sp * 110 + (boost ? 25 : 0);
      o1.frequency.setTargetAtTime(fq, t, 0.05); o2.frequency.setTargetAtTime(fq * 0.502, t, 0.05); f.frequency.setTargetAtTime(380 + sp * 1300 + (boost ? 500 : 0), t, 0.08);
      g.gain.setTargetAtTime(on * (0.025 + sp * 0.035), t, 0.08);
    },
    stop() { try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.05); o1.stop(c.currentTime + 0.3); o2.stop(c.currentTime + 0.3); } catch { /* stopped */ } },
  };
}

/* ---------- music: original chiptune songs (square lead, triangle bass, noise drums) ----------
   Every tune here is written for Raxy-Gaming.PK. A song is 8 bars of 8 steps (eighth notes): `lead` holds MIDI note
   numbers (0 = rest, -1 = hold the previous note), `chords` names one chord per bar, and the bass, chord layer and
   drums follow the song's style. One song plays at a time: screens ask for theirs with pushMusic(id) (useMusic in
   ui.jsx) and the newest request wins, so leaving a game falls back to the song of the screen underneath. */
export const SONGS = {
  party: {   // home page, lobbies and waiting rooms: bright and bouncy, G major
    name: 'Party Starter', tempo: 132, vol: 0.85, bass: 'bounce', pad: 'stab', drums: { k: 'x...x...', s: '..x...x.', h: 'xxxxxxxx' },
    chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'],
    lead: [79, 0, 74, 79, 0, 81, 79, 74, 76, -1, 79, 76, 71, -1, 74, 76, 72, 0, 76, 79, 84, -1, 83, 79, 81, -1, 78, 74, 78, 81, 86, -1,
      79, 0, 74, 79, 0, 81, 79, 74, 76, -1, 79, 83, 81, 79, 76, 79, 84, -1, 83, 81, 79, -1, 76, 78, 79, -1, -1, 0, 74, 78, 81, 83],
  },
  quiz: {   // trivia and the Daily Challenge: a light quiz-show pulse that sits under the questions, A minor
    name: 'Brain Buzz', tempo: 116, vol: 0.7, bass: 'pulse', pad: 'stab', leadWave: 'triangle', leadVol: 0.1, drums: { k: 'x...x...', s: '........', h: '.x.x.x.x' },
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'],
    lead: [69, 0, 72, 0, 76, 0, 72, 0, 77, 0, 76, 0, 72, 0, 69, 0, 72, 0, 76, 0, 79, 0, 76, 74, 71, -1, 74, 0, 79, -1, 0, 0,
      69, 0, 72, 0, 76, 0, 81, 0, 77, 0, 81, 0, 84, 0, 81, 0, 79, 0, 83, 0, 86, 0, 83, 79, 80, -1, 76, 0, 71, 0, 68, 0],
  },
  board: {   // Ludo and Snakes & Ladders: easy-going and a little swung, F major
    name: 'Dice Day', tempo: 108, vol: 0.8, bass: 'walk', pad: 'arp', swing: 0.22, drums: { k: 'x.......', s: '....x...', h: 'x.x.x.x.' },
    chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Gm', 'C'],
    lead: [72, -1, 69, 72, 77, -1, 76, 74, 74, -1, 69, 74, 77, -1, 74, 72, 70, -1, 74, 77, 82, -1, 81, 79, 79, -1, 76, 72, 76, 79, 76, 72,
      72, -1, 69, 72, 77, -1, 79, 81, 81, -1, 77, 74, 77, 81, 79, 77, 79, -1, 74, 70, 74, 79, 77, 76, 77, -1, -1, 0, 72, 74, 76, -1],
  },
  dash: {   // Office Dash: the original Office Dash melody, C major
    name: 'Office Sprint', tempo: 150, vol: 1, bass: 'bounce', bassOct: 0, drums: { k: 'x...x...', s: '..x...x.', h: 'xxxxxxxx' },
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'],
    lead: [76, 79, 84, 79, 76, 79, 81, 79, 81, 84, 88, 84, 81, 79, 76, 0, 77, 81, 84, 81, 77, 81, 86, 84, 83, 86, 79, 83, 86, 0, 84, 83,
      84, 0, 88, 86, 84, 79, 76, 79, 81, 0, 84, 83, 81, 76, 72, 76, 77, 79, 81, 84, 86, 84, 81, 77, 79, 0, 83, 0, 86, 0, 91, 0],
  },
  troll: {   // Devil's Door: sneaky and mischievous, C minor with a creeping run back to the start
    name: 'Sneaky Steps', tempo: 126, vol: 0.9, bass: 'pulse', pad: 'stab', drums: { k: 'x...x...', s: '....x...', h: '..x...x.' },
    chords: ['Cm', 'Ab', 'Fm', 'G', 'Cm', 'Ab', 'G', 'G'],
    lead: [72, 0, 71, 72, 75, 0, 74, 75, 80, 0, 79, 80, 75, 0, 72, 0, 77, 0, 76, 77, 80, 0, 84, 0, 83, -1, 79, -1, 74, -1, 71, 0,
      72, 0, 71, 72, 75, 0, 79, 78, 80, -1, 77, 75, 72, 75, 77, 80, 79, 0, 77, 0, 74, 0, 71, 0, 67, 68, 69, 70, 71, -1, 0, 0],
  },
  battle: {   // Tank Fire: a driving march, D minor
    name: 'Iron March', tempo: 132, vol: 0.9, bass: 'drive', drums: { k: 'x..xx...', s: '..x...x.', h: 'xxxxxxxx' },
    chords: ['Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'C', 'A'],
    lead: [74, 0, 74, 77, 81, -1, 77, 74, 70, 0, 70, 74, 77, -1, 74, 70, 72, 0, 72, 76, 79, -1, 76, 79, 81, -1, 77, -1, 74, -1, 0, 0,
      74, 0, 74, 77, 81, -1, 86, 84, 82, -1, 81, 79, 77, -1, 74, 77, 79, -1, 76, 72, 76, 79, 84, -1, 81, -1, 76, -1, 73, -1, 69, 0],
  },
  race: {   // Turbo Drift: fast arpeggio runs, E minor
    name: 'Nitro Lines', tempo: 156, vol: 0.85, bass: 'drive', drums: { k: 'x...x...', s: '..x...x.', h: 'xxxxxxxx' },
    chords: ['Em', 'C', 'G', 'D', 'Em', 'C', 'D', 'B'],
    lead: [76, 79, 83, 79, 88, 83, 79, 83, 76, 79, 84, 79, 88, 84, 79, 84, 74, 79, 83, 79, 86, 83, 79, 83, 78, 81, 86, 81, 90, -1, 86, 81,
      88, -1, 86, 83, 79, -1, 83, 86, 88, -1, 84, 79, 76, -1, 79, 84, 86, -1, 81, 78, 74, 78, 81, 86, 87, -1, 83, -1, 78, -1, 75, -1],
  },
};
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
export function chordNotes(name) {   // 'Am' → { root: 9, notes: [69, 72, 76] }: a triad around middle C
  const m = /^([A-G](?:#|b)?)(m?)$/.exec(name); if (!m || PC[m[1]] == null) throw new Error('bad chord ' + name);
  const root = PC[m[1]], third = m[2] ? 3 : 4, base = 60 + root;
  return { root, notes: [base, base + third, base + 7] };
}
// what plays on one step (0..63) of a song: [{ m: MIDI note, len: steps, wave, vol, voice }] plus drum hits
export function songStep(song, i) {
  const out = [], j = i % 8, bar = Math.floor(i / 8) % 8, ch = chordNotes(song.chords[bar]);
  const m = song.lead[i % 64];
  if (m > 0) { let len = 1; while (len < 8 && song.lead[(i + len) % 64] === -1) len++; out.push({ voice: 'lead', m, len, wave: song.leadWave || 'square', vol: song.leadVol || 0.07 }); }
  const low = 36 + ch.root - (ch.root > 4 ? 12 : 0) + (song.bassOct == null ? 12 : song.bassOct), third = ch.notes[1] - ch.notes[0];
  const bass = {
    bounce: () => j % 2 === 0 && low + (j === 2 || j === 6 ? 12 : 0) + (j === 4 ? 7 : 0),
    walk: () => j % 2 === 0 && low + [0, third, 7, 9][j / 2],
    drive: () => low + (j % 2 ? 12 : 0),
    pulse: () => (j === 0 || j === 4) && low + (j === 4 ? 7 : 0),
  }[song.bass || 'bounce']();
  if (bass) out.push({ voice: 'bass', m: bass, len: song.bass === 'drive' ? 1 : song.bass === 'pulse' ? 4 : 2, wave: 'triangle', vol: 0.16 });
  if (song.pad === 'stab' && (j === 2 || j === 6)) ch.notes.forEach((n) => out.push({ voice: 'pad', m: n, len: 0.6, wave: 'triangle', vol: 0.035 }));
  if (song.pad === 'arp') out.push({ voice: 'pad', m: ch.notes[[0, 1, 2, 1][j % 4]] + 12, len: 0.8, wave: 'sine', vol: 0.035 });
  const d = song.drums || {};
  return { notes: out, kick: (d.k || '')[j] === 'x', snare: (d.s || '')[j] === 'x', hat: (d.h || '')[j] === 'x' };
}
let music = null, playing = null, wanted = [];
function setMusicGain() { if (musicBus) musicBus.gain.value = audio.settings.music ? 0.32 * ((SONGS[playing] || {}).vol || 1) : 0; }
audio.onChange(setMusicGain);
function playSong(id) {
  if (id === playing) return;
  playing = id && SONGS[id] ? id : null;
  if (typeof document !== 'undefined') document.documentElement.dataset.music = playing || '';
  clearInterval(music); music = null; if (!playing) return;
  const song = SONGS[playing], step = 60 / song.tempo / 2; let n = 0, next = null;
  setMusicGain();
  const tick = () => {
    const c = activated() ? ac() : null; if (!c) return;
    const now = c.currentTime; if (next == null) { next = now + 0.5; setMusicGain(); }   // a short gap, so the sound logo or the last song can finish
    // music off, the tab hidden, or no tap on the page yet: schedule nothing (and don't build up a backlog)
    if (!audio.settings.music || c.state !== 'running' || (typeof document !== 'undefined' && document.hidden)) { next = Math.max(next, now + 0.1); return; }
    if (next < now - 0.3) next = now + 0.05;   // woke up late (a busy phone): skip ahead instead of rushing
    while (next < now + 0.2) {
      const j = n % 8, at = next + (j % 2 ? (song.swing || 0) * step : 0), st = songStep(song, n % 64);
      for (const x of st.notes) tone(mtof(x.m), step * x.len * 0.9, { type: x.wave, vol: x.vol, at, bus: musicBus });
      if (st.kick) tone(110, 0.12, { type: 'sine', vol: 0.22, to: 45, at, bus: musicBus });
      if (st.snare) noise(0.1, { f: 1800, vol: 0.07, at, bus: musicBus });
      if (st.hat) noise(0.025, { f: 8000, filter: 'highpass', vol: 0.025, at, bus: musicBus });
      next += step; n++;
    }
  };
  music = setInterval(tick, 40); tick();
}
// a screen asks for its song; the returned function gives it back. The highest level wins (0 = the site, 1 = a room,
// 2 = a race or battle in progress), and the newest request breaks a tie, so leaving a game falls back to the song underneath.
let seq = 0;
const pick = () => wanted.reduce((best, t) => (!best || t.level > best.level || (t.level === best.level && t.seq > best.seq) ? t : best), null);
export function pushMusic(id, level = 1) {
  const tok = { id, level, seq: ++seq }; wanted.push(tok); playSong(pick().id);
  return () => { wanted = wanted.filter((t) => t !== tok); const top = pick(); playSong(top ? top.id : null); };
}
export const currentSong = () => playing;
