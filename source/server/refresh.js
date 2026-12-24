// Fresh questions every day, from two free public trivia sites, fetched by the server at midnight India time:
//  • the Daily Challenge gets ten questions nobody has seen in an earlier Daily Challenge
//  • the organiser's bank gets new questions for live quizzes; near-duplicates of anything already in the bank
//    (played or not) are skipped, so live games never repeat a question
// The sites' addresses can be pointed elsewhere for local tests (TRIVIA_TAPI, TRIVIA_OTDB in .dev.vars).
const TAPI = 'https://the-trivia-api.com', OTDB = 'https://opentdb.com';
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const toDiff = (d) => (d === 'medium' ? 'moderate' : d === 'easy' || d === 'hard' ? d : 'moderate');
const POP = new Set(['film_and_tv', 'music', 'arts_and_literature']);

// a stable fingerprint of a question, ignoring case, spacing and punctuation
export function fingerprint(prompt, answer) {
  const s = (String(prompt) + '|' + String(answer)).toLowerCase().replace(/[^a-z0-9|]+/g, '');
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// The Trivia API v2 → bank questions
export function mapTriviaApi(list, india) {
  if (!Array.isArray(list)) return [];
  return list.map((x) => {
    const question = clean(x && x.question && x.question.text, 300), correct = clean(x && x.correctAnswer, 120);
    const wrong = Array.isArray(x && x.incorrectAnswers) ? x.incorrectAnswers.map((w) => clean(w, 120)).filter(Boolean).slice(0, 3) : [];
    if (!question || !correct || wrong.length !== 3 || new Set([correct, ...wrong]).size !== 4) return null;
    const cat = String(x.category || 'general_knowledge');
    const regionIN = india && (!Array.isArray(x.regions) || !x.regions.length || x.regions.includes('IN'));
    return { question, options: shuffle([correct, ...wrong]), correctAnswer: correct, format: 'mc', difficulty: toDiff(x.difficulty),
      roundType: POP.has(cat) ? 'decode' : question.length <= 80 && !x.isNiche ? 'rapid' : 'weird',
      region: regionIN ? 'india' : 'global', category: clean(cat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), 60),
      credit: 'Question from The Trivia API (the-trivia-api.com)' };
  }).filter(Boolean);
}
// Open Trivia DB true/false → Fact or Fiction questions
export function mapOpenTdb(data) {
  const dec = (s) => { try { return clean(decodeURIComponent(s), 300); } catch { return clean(s, 300); } };
  if (!data || !Array.isArray(data.results)) return [];
  return data.results.filter((x) => x && x.type === 'boolean').map((x) => {
    const question = dec(x.question); if (!question) return null;
    return { question, options: ['Fact', 'Fiction'], correctAnswer: dec(x.correct_answer) === 'True' ? 'Fact' : 'Fiction', format: 'tf', difficulty: toDiff(x.difficulty),
      roundType: 'factfiction', region: 'global', category: clean(dec(x.category).replace(/^(Science|Entertainment): /, ''), 60), credit: 'Question from Open Trivia DB (opentdb.com), CC BY-SA 4.0' };
  }).filter(Boolean);
}

async function getJSON(url) {
  const r = await fetch(url, { headers: { accept: 'application/json' }, cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const text = await r.text(); if (text.length > 400000) throw new Error('too big');
  return JSON.parse(text);
}
// Today's haul: India-focused and global multiple choice, plus fact-or-fiction. Failures of one site don't stop the other.
export async function fetchFresh(env = {}) {
  const tapi = env.TRIVIA_TAPI || TAPI, otdb = env.TRIVIA_OTDB || OTDB, out = [], errors = [];
  const tries = [
    [tapi + '/v2/questions?limit=50&regions=IN&difficulties=easy,medium', (d) => mapTriviaApi(d, true)],
    [tapi + '/v2/questions?limit=50&difficulties=easy,medium,hard', (d) => mapTriviaApi(d, false)],
    [otdb + '/api.php?amount=20&type=boolean&encode=url3986', mapOpenTdb],
  ];
  for (const [url, map] of tries) { try { out.push(...map(await getJSON(url))); } catch (e) { errors.push(url.split('/')[2] + ': ' + e.message); } }
  return { questions: out, errors };
}

// bank-shaped question → a Daily Challenge question (the answer stays on the server)
export const toDaily = (q) => ({ prompt: q.question, emoji: q.emoji || '', options: q.options.slice(), a: q.options.indexOf(q.correctAnswer), category: q.category || 'Trivia', fact: clean(q.funFact || '', 240), fp: fingerprint(q.question, q.correctAnswer) });
// n questions never used before (seen = fingerprints of every earlier day), alternating India-focused and global
export function pickFresh(candidates, seen, n = 10) {
  const fresh = [], fps = new Set();
  for (const q of candidates || []) { if (!q || !Array.isArray(q.options)) continue; const d = toDaily(q); if (d.a < 0 || seen.has(d.fp) || fps.has(d.fp)) continue; fps.add(d.fp); fresh.push({ d, india: q.region === 'india' }); }
  const india = fresh.filter((x) => x.india), rest = fresh.filter((x) => !x.india), out = [];
  while (out.length < n && (india.length || rest.length)) { const from = (out.length % 2 === 0 && india.length) || !rest.length ? india : rest; out.push(from.shift().d); }
  return out;
}
