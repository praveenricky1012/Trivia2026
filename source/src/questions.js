// M&C Trivia: rounds, quiz bank access, play history and game building.
// The bank = quiz_bank.js (window.QUIZ_BANK, or the copy built into index.html) + questions the organiser fetched online.
import EMBEDDED from '../../quiz-bank-tools/data/quiz_bank.json';

// Each round draws from its own pool (roundType). Double-or-Nothing draws from every pool, hardest first.
export const THEMES = [
  { id: 'weird', name: 'Funny Trivia & Weird Facts', short: 'Weird Facts', icon: '🤯', kind: 'Funny', blurb: 'Strange-but-true facts and funny general knowledge', secs: 20, mult: 1 },
  { id: 'decode', name: 'Emoji, Meme & Pop-Culture Decode', short: 'Decode', icon: '🎬', kind: 'Funny', blurb: 'Crack emoji films, office phrases, pop culture and desi proverbs', secs: 20, mult: 1 },
  { id: 'factfiction', name: 'Fact or Fiction: Work & Tech MythBusters', short: 'Fact or Fiction', icon: '🔍', kind: 'Productive', blurb: 'Myth or truth? Learn something with every answer', secs: 15, mult: 1 },
  { id: 'office', name: 'Office Survival & Workplace Scenarios', short: 'Office Survival', icon: '💼', kind: 'Funny + Productive', blurb: 'Real work situations: pick the smartest move', secs: 20, mult: 1 },
  { id: 'brain', name: 'Brain Teasers, Logic & Lateral Thinking', short: 'Brain Teasers', icon: '🧩', kind: 'Productive', blurb: 'Logic puzzles and riddles. Read every word!', secs: 25, mult: 1 },
  { id: 'rapid', name: 'Rapid Fire Lightning Round', short: 'Rapid Fire', icon: '⚡', kind: 'Quick thinking', blurb: '10 seconds a question. Trust your gut!', secs: 10, mult: 1 },
  { id: 'risk', name: 'Double-or-Nothing Risk Round', short: 'Double or Nothing', icon: '🎲', kind: 'Strategy', blurb: 'Bet it all: double points if right, lose 100 if wrong', secs: 25, mult: 1, pool: 'any', risk: true },
];
export const MAX_PER_ROUND = 20;
export const DIFFS = [{ id: 'easy', name: 'Easy' }, { id: 'moderate', name: 'Moderate' }, { id: 'hard', name: 'Hard' }];
export const DEFAULT_PLAN = { weird: 3, decode: 3, factfiction: 3, office: 3, brain: 2, rapid: 4, risk: 2 };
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
  add(list) { const all = online.get().concat(list); try { localStorage.setItem(ONLINE_KEY, JSON.stringify(all)); } catch { /* storage full or off */ } return all.length; },
  clear() { try { localStorage.removeItem(ONLINE_KEY); } catch { /* off */ } },
};

export function getBank() {
  const ext = typeof window !== 'undefined' ? window.QUIZ_BANK : null;
  const src = okBank(ext) ? { ...ext, from: 'quiz_bank.js' } : { ...EMBEDDED, from: 'built-in copy' };
  const base = src.questions.filter(usable).map((q) => ({ ...q, difficulty: fixDiff(q.difficulty) }));
  const ids = new Set(base.map((q) => q.id));
  const extra = online.get().filter((q) => !ids.has(q.id)).map((q) => ({ ...q, difficulty: fixDiff(q.difficulty), online: true }));
  return { ...src, questions: base.concat(extra), onlineCount: extra.length };
}

// ---- play history (organiser's browser only). Never cleared automatically: only the organiser's Reset button clears it.
export const PLAYED_KEY = 'playedQuizIds';
export const history = {
  get(key = PLAYED_KEY) { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } },
  add(id, key = PLAYED_KEY) { try { const s = history.get(key); s.add(id); localStorage.setItem(key, JSON.stringify([...s])); } catch { /* storage off */ } },
  reset(key = PLAYED_KEY) { try { localStorage.removeItem(key); } catch { /* storage off */ } },
};

const inPool = (t, q) => (t.pool === 'any' ? true : q.roundType === t.id);
const diffOk = (diffs, q) => !diffs || !diffs.length || diffs.includes(q.difficulty);
// Fresh (unplayed) question counts per round, for the chosen difficulties.
export function freshStats(bank, played, diffs) {
  const by = {}; let fresh = 0, total = 0;
  for (const t of THEMES) by[t.id] = { fresh: 0, total: 0 };
  for (const q of bank.questions) {
    if (!diffOk(diffs, q)) continue;
    total++; const f = !played.has(q.id); if (f) fresh++;
    for (const t of THEMES) if (inPool(t, q)) { by[t.id].total++; if (f) by[t.id].fresh++; }
  }
  return { fresh, total, by, all: bank.questions.length };
}

function rnd(n) { if (globalThis.crypto && crypto.getRandomValues) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } return Math.floor(Math.random() * n); }
export function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const HARDNESS = { hard: 0, moderate: 1, easy: 2 };

// Pick `n` questions for round `t` from `pool` (already fresh-only), never anything in `used`.
// Short rounds borrow from other pools (Fact or Fiction only ever takes Fact/Fiction questions).
function pickFor(t, n, pool, used, diffs) {
  const ok = pool.filter((q) => !used.has(q.id) && diffOk(diffs, q));
  let same = shuffle(ok.filter((q) => inPool(t, q)));
  if (t.risk) same = same.sort((a, b) => HARDNESS[a.difficulty] - HARDNESS[b.difficulty]);
  let pickd = same.slice(0, n);
  if (pickd.length < n) {
    const other = shuffle(ok.filter((q) => !inPool(t, q) && !pickd.includes(q) && (t.id === 'factfiction' ? q.format === 'tf' : true)));
    pickd = pickd.concat(other.slice(0, n - pickd.length));
  }
  if (t.risk) pickd = shuffle(pickd);
  return pickd;
}
export function toGameQ(q, t) {
  const options = q.format === 'tf' ? q.options.slice() : shuffle(q.options);
  return { id: q.id, round: t.id, kind: 'choice', secs: t.secs, mult: t.mult, risk: !!t.risk,
    pub: { prompt: q.question, big: q.emoji || '', letters: q.letters || '', options, category: q.category, tf: q.format === 'tf', difficulty: q.difficulty, online: !!q.online },
    ans: { index: options.indexOf(q.correctAnswer), show: q.correctAnswer, why: q.funFact || '', credit: q.credit || '' } };
}

// Build a game from unplayed questions only. Nothing is ever repeated: if the bank runs short, rounds come out shorter
// (the result says which), and the organiser decides whether to fetch more questions or reset the history.
export function buildGame(bank, plan, played, diffs) {
  const fresh = bank.questions.filter((q) => !played.has(q.id));
  const used = new Set(), qs = [], short = [];
  for (const t of THEMES) {
    const n = Math.min(MAX_PER_ROUND, plan[t.id] || 0); if (!n) continue;
    const chosen = pickFor(t, n, fresh, used, diffs);
    chosen.forEach((q) => used.add(q.id));
    if (chosen.length < n) short.push({ id: t.id, name: t.name, want: n, got: chosen.length });
    for (const q of chosen) qs.push(toGameQ(q, t));
  }
  return { qs, short };
}

// Mid-game shuffle: redraw every question not shown yet, round by round, from that round's queued questions plus any
// other unplayed ones. Round order, round sizes, scores and the current question are untouched.
export function reshuffleRemaining(bank, qs, fromIndex, played, diffs) {
  const shown = new Set(qs.slice(0, fromIndex).map((q) => q.id));
  const queued = qs.slice(fromIndex);
  const byId = new Map(bank.questions.map((q) => [q.id, q]));
  const used = new Set(shown);
  const out = qs.slice(0, fromIndex);
  for (const t of THEMES) {
    const slots = queued.filter((q) => q.round === t.id).length; if (!slots) continue;
    const pool = bank.questions.filter((q) => !played.has(q.id) && !shown.has(q.id));
    // keep difficulty filter, but the round's own queued questions always qualify
    const mine = queued.filter((q) => q.round === t.id).map((q) => byId.get(q.id)).filter(Boolean);
    const chosen = pickFor(t, slots, pool, used, diffs);
    const fill = chosen.length < slots ? chosen.concat(mine.filter((q) => !chosen.includes(q) && !used.has(q.id))).slice(0, slots) : chosen;
    fill.forEach((q) => used.add(q.id));
    for (const q of fill) out.push(toGameQ(q, t));
  }
  return out;
}

export function isCorrect(q, answer) { return Number(answer) === q.ans.index; }
