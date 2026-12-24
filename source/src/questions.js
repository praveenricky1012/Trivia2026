// M&C Trivia: rounds, quiz bank access, play history and game building.
// The real question bank is downloaded from the game server only after the organiser logs in (setBank), so
// players' browsers never hold the answers. The practice demo uses its own small public set (demo_bank.json),
// which the server leaves out of real games. Plus questions the organiser fetched online.
import DEMO from '../data/demo_bank.json';
let LOADED = null;
export function setBank(b) { if (b && Array.isArray(b.questions) && b.questions.length) LOADED = b; }
export const bankLoaded = () => !!LOADED;

// Each round draws from its own pool (roundType). Double-or-Nothing draws from every pool, hardest first.
export const THEMES = [
  { id: 'weird', name: 'Funny Trivia & Weird Facts', short: 'Weird Facts', icon: '🤯', kind: 'Funny', blurb: 'Strange-but-true facts and funny general knowledge', secs: 20, mult: 1 },
  { id: 'decode', name: 'Emoji, Meme & Pop-Culture Decode', short: 'Decode', icon: '🎬', kind: 'Funny', blurb: 'Crack emoji films, office phrases, pop culture and desi proverbs', secs: 20, mult: 1 },
  { id: 'emoji', name: 'Emoji Quiz', short: 'Emoji Quiz', icon: '😜', kind: 'Funny', blurb: 'Guess the movie, word, phrase or place from the emojis', secs: 20, mult: 1, pool: 'emoji' },
  { id: 'factfiction', name: 'Fact or Fiction: Work & Tech MythBusters', short: 'Fact or Fiction', icon: '🔍', kind: 'Productive', blurb: 'Myth or truth? Learn something with every answer', secs: 15, mult: 1 },
  { id: 'office', name: 'Office Survival & Workplace Scenarios', short: 'Office Survival', icon: '💼', kind: 'Funny + Productive', blurb: 'Real work situations: pick the smartest move', secs: 20, mult: 1 },
  { id: 'brain', name: 'Brain Teasers, Logic & Lateral Thinking', short: 'Brain Teasers', icon: '🧩', kind: 'Productive', blurb: 'Logic puzzles and riddles. Read every word!', secs: 25, mult: 1 },
  { id: 'rapid', name: 'Rapid Fire Lightning Round', short: 'Rapid Fire', icon: '⚡', kind: 'Quick thinking', blurb: 'Quick-fire questions. Trust your gut!', secs: 10, mult: 1 },
  { id: 'risk', name: 'Double-or-Nothing Risk Round', short: 'Double or Nothing', icon: '🎲', kind: 'Strategy', blurb: 'Bet it all: double points if right, lose 100 if wrong', secs: 25, mult: 1, pool: 'any', risk: true },
];
export const MAX_PER_ROUND = 20;
export const DIFFS = [{ id: 'easy', name: 'Easy' }, { id: 'moderate', name: 'Moderate' }, { id: 'hard', name: 'Hard' }];
export const DEFAULT_PLAN = { weird: 3, decode: 3, emoji: 0, factfiction: 3, office: 3, brain: 2, rapid: 4, risk: 2 };
export const EMOJI_PLAN = { emoji: 15 };
export const DEFAULT_MIX = 50;   // % of questions about India; the rest are global
export const MIX_PRESETS = [{ id: 'india', label: 'India-focused', mix: 100 }, { id: 'half', label: '50 / 50', mix: 50 }, { id: 'global', label: 'Global', mix: 0 }];
export function mixLabel(mix, diffs) {
  const m = Number(mix == null ? DEFAULT_MIX : mix);
  const reg = m >= 100 ? 'India-related' : m <= 0 ? 'Global' : `${m}% India · ${100 - m}% Global`;
  const d = !diffs || !diffs.length || diffs.length === 3 ? 'All difficulties' : diffs.map((x) => (x === 'easy' ? 'Easy' : x === 'hard' ? 'Hard' : 'Moderate')).join(' + ');
  return `${reg} | ${d}`;
}
export const RISK_LOSS = 100;
export const themeOf = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
export const streakMult = (streak) => (streak >= 5 ? 2 : streak >= 3 ? 1.5 : streak >= 2 ? 1.2 : 1);

const okBank = (b) => b && Array.isArray(b.questions) && b.questions.length > 0;
export const usable = (q) => q && q.id && typeof q.question === 'string' && Array.isArray(q.options) && q.options.length === (q.format === 'tf' ? 2 : 4) && q.options.includes(q.correctAnswer);
const fixDiff = (d) => (d === 'medium' ? 'moderate' : ['easy', 'moderate', 'hard'].includes(d) ? d : 'moderate');

// ---- questions fetched online (kept in the organiser's browser)
export const ONLINE_KEY = 'mct-online-bank';
export const online = {
  get() { try { const v = JSON.parse(localStorage.getItem(ONLINE_KEY) || '[]'); return Array.isArray(v) ? v.filter(usable) : []; } catch { return []; } },
  add(list) { const gone = retired.get(); const all = online.get().concat(list.filter((q) => !gone.has(q.id))); /* deleted questions never come back */ try { localStorage.setItem(ONLINE_KEY, JSON.stringify(all)); } catch { /* storage full or off */ } return all.length; },
  clear() { try { localStorage.removeItem(ONLINE_KEY); } catch { /* off */ } },
  remove(ids) { const keep = online.get().filter((q) => !ids.has(q.id)); try { localStorage.setItem(ONLINE_KEY, JSON.stringify(keep)); } catch { /* off */ } return keep.length; },
};

// Questions removed by "Reset & load fresh questions": never used again on this device.
export const RETIRED_KEY = 'mctRetiredIds';
export const retired = {
  get() { try { const v = JSON.parse(localStorage.getItem(RETIRED_KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } },
  add(ids) { const r = retired.get(); for (const id of ids) r.add(id); try { localStorage.setItem(RETIRED_KEY, JSON.stringify([...r])); } catch { /* off */ } return r.size; },
  clear() { try { localStorage.removeItem(RETIRED_KEY); } catch { /* off */ } },
};

export function getBank() {
  const src = okBank(LOADED) ? { ...LOADED, from: 'game server' } : { ...DEMO, from: 'practice set' };
  const gone = retired.get();
  const base = src.questions.filter((q) => usable(q) && !gone.has(q.id)).map((q) => ({ ...q, difficulty: fixDiff(q.difficulty), region: q.region === 'india' ? 'india' : 'global' }));
  const ids = new Set(base.map((q) => q.id));
  const extra = online.get().filter((q) => !ids.has(q.id) && !gone.has(q.id)).map((q) => ({ ...q, difficulty: fixDiff(q.difficulty), region: q.region === 'india' ? 'india' : 'global', online: true }));
  return { ...src, questions: base.concat(extra), onlineCount: extra.length, retiredCount: gone.size };
}

// ---- play history (organiser's browser only). Never cleared automatically: only the organiser's Reset button clears it.
export const PLAYED_KEY = 'playedQuizIds';
export const history = {
  get(key = PLAYED_KEY) { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } },
  add(id, key = PLAYED_KEY) { try { const s = history.get(key); s.add(id); localStorage.setItem(key, JSON.stringify([...s])); } catch { /* storage off */ } },
  addMany(ids, key = PLAYED_KEY) { try { const s = history.get(key); for (const id of ids) s.add(id); localStorage.setItem(key, JSON.stringify([...s])); } catch { /* storage off */ } },
  remove(ids, key = PLAYED_KEY) { try { const s = history.get(key); for (const id of ids) s.delete(id); localStorage.setItem(key, JSON.stringify([...s])); } catch { /* storage off */ } },
  reset(key = PLAYED_KEY) { try { localStorage.removeItem(key); } catch { /* storage off */ } },
};

const inPool = (t, q) => (t.pool === 'any' ? true : t.pool === 'emoji' ? !!q.emoji : q.roundType === t.id);
const diffOk = (diffs, q) => !diffs || !diffs.length || diffs.includes(q.difficulty);
// Fresh (unplayed) question counts per round, for the chosen difficulties.
export function freshStats(bank, played, diffs) {
  const by = {}; let fresh = 0, total = 0; const reg = { india: 0, global: 0 };
  for (const t of THEMES) by[t.id] = { fresh: 0, total: 0 };
  for (const q of bank.questions) {
    if (!diffOk(diffs, q)) continue;
    total++; const f = !played.has(q.id); if (f) { fresh++; reg[q.region === 'india' ? 'india' : 'global']++; }
    for (const t of THEMES) if (inPool(t, q)) { by[t.id].total++; if (f) by[t.id].fresh++; }
  }
  return { fresh, total, by, all: bank.questions.length, reg };
}

function rnd(n) { if (globalThis.crypto && crypto.getRandomValues) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
export function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const HARDNESS = { hard: 0, moderate: 1, easy: 2 };

// Pick `n` questions for round `t` from `pool` (already fresh-only), never anything in `used`.
// Short rounds borrow from other pools (Fact or Fiction only ever takes Fact/Fiction questions).
function pickFor(t, n, pool, used, diffs, mix) {
  const ok = pool.filter((q) => !used.has(q.id) && diffOk(diffs, q));
  const order = (list) => { let l = shuffle(list); if (t.risk) l = l.sort((a, b) => HARDNESS[a.difficulty] - HARDNESS[b.difficulty]); return l; };
  const same = ok.filter((q) => inPool(t, q));
  const m = mix == null ? DEFAULT_MIX : Number(mix);
  const wantIndia = Math.round((n * m) / 100);
  const india = order(same.filter((q) => q.region === 'india')), global = order(same.filter((q) => q.region !== 'india'));
  let pickd = india.slice(0, wantIndia).concat(global.slice(0, n - wantIndia));
  // not enough of one region: top up from the other one (no repeats, ever)
  if (pickd.length < n) pickd = pickd.concat([...india, ...global].filter((q) => !pickd.includes(q)).slice(0, n - pickd.length));
  if (pickd.length < n) {
    const other = order(ok.filter((q) => !inPool(t, q) && !pickd.includes(q) && (t.id === 'factfiction' ? q.format === 'tf' : t.pool === 'emoji' ? !!q.emoji : true)));
    pickd = pickd.concat(other.slice(0, n - pickd.length));
  }
  return shuffle(pickd);
}
// Time limit per question, chosen by the organiser for each round: 5, 10, 15 or 20 seconds.
export const TIME_CHOICES = [5, 10, 15, 20];
export const defaultSecs = (t) => (TIME_CHOICES.includes(t.secs) ? t.secs : 20);
export const secsFor = (t, secs) => (secs && TIME_CHOICES.includes(Number(secs[t.id])) ? Number(secs[t.id]) : defaultSecs(t));
export function toGameQ(q, t, secs) {
  const options = q.format === 'tf' ? q.options.slice() : shuffle(q.options);
  return { id: q.id, round: t.id, kind: 'choice', secs: secsFor(t, secs), mult: t.mult, risk: !!t.risk,
    pub: { prompt: q.question, big: q.emoji || '', letters: q.letters || '', options, category: q.category, tf: q.format === 'tf', difficulty: q.difficulty, online: !!q.online, region: q.region },
    ans: { index: options.indexOf(q.correctAnswer), show: q.correctAnswer, why: q.funFact || '', credit: q.credit || '' } };
}

// Build a game from unplayed questions only. Nothing is ever repeated: if the bank runs short, rounds come out shorter
// (the result says which), and the organiser decides whether to fetch more questions or reset the history.
export function buildGame(bank, plan, played, diffs, mix, secs) {
  const fresh = bank.questions.filter((q) => !played.has(q.id));
  const used = new Set(), qs = [], short = [];
  for (const t of THEMES) {
    const n = Math.min(MAX_PER_ROUND, plan[t.id] || 0); if (!n) continue;
    const chosen = pickFor(t, n, fresh, used, diffs, mix);
    chosen.forEach((q) => used.add(q.id));
    if (chosen.length < n) short.push({ id: t.id, name: t.name, want: n, got: chosen.length });
    for (const q of chosen) qs.push(toGameQ(q, t, secs));
  }
  return { qs, short };
}

// Mid-game shuffle: redraw every question not shown yet, round by round, from that round's queued questions plus any
// other unplayed ones. Round order, round sizes, scores and the current question are untouched.
export function reshuffleRemaining(bank, qs, fromIndex, played, diffs, mix, secs) {
  const shown = new Set(qs.slice(0, fromIndex).map((q) => q.id));
  const queued = qs.slice(fromIndex);
  const byId = new Map(bank.questions.map((q) => [q.id, q]));
  const used = new Set(shown);
  const out = qs.slice(0, fromIndex);
  for (const t of THEMES) {
    const slots = queued.filter((q) => q.round === t.id).length; if (!slots) continue;
    const pool = bank.questions.filter((q) => !played.has(q.id) && !shown.has(q.id));
      const mine = queued.filter((q) => q.round === t.id).map((q) => byId.get(q.id)).filter(Boolean);
    const chosen = pickFor(t, slots, pool, used, diffs, mix);
    const fill = chosen.length < slots ? chosen.concat(mine.filter((q) => !chosen.includes(q) && !used.has(q.id))).slice(0, slots) : chosen;
    fill.forEach((q) => used.add(q.id));
    for (const q of fill) out.push(toGameQ(q, t, secs));
  }
  return out;
}

export function isCorrect(q, answer) { return Number(answer) === q.ans.index; }
