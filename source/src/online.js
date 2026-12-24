// "Fetch New Questions Online": pulls fresh questions from The Trivia API (multiple choice) and
// Open Trivia DB (fact-or-fiction, and fallback), converts them to the Raxy-Gaming.PK format and drops duplicates.
import { findDuplicate, quickId } from './dedupe.js';
import { shuffle } from './questions.js';

// Which online categories feed each round.
export const FETCH_ROUNDS = [
  { id: 'weird', label: 'Funny Trivia & Weird Facts', tapi: 'general_knowledge,science,geography,food_and_drink,history', otdb: [9, 17, 22, 27] },
  { id: 'decode', label: 'Pop-Culture Decode', tapi: 'film_and_tv,music,arts_and_literature', otdb: [11, 12, 14] },
  { id: 'rapid', label: 'Rapid Fire', tapi: 'general_knowledge,sport_and_leisure,food_and_drink', otdb: [9, 21], short: true },
  { id: 'factfiction', label: 'Fact or Fiction (tech & science)', otdb: [18, 17, 9], tf: true },
  { id: 'risk', label: 'Double-or-Nothing (any topic)', tapi: 'general_knowledge,science,history,geography,society_and_culture', otdb: [9, 23, 22] },
];
const CREDIT = { tapi: 'Question from The Trivia API (the-trivia-api.com)', otdb: 'Question from Open Trivia DB (opentdb.com), CC BY-SA 4.0' };
const toDiff = (d) => (d === 'medium' ? 'moderate' : d === 'easy' || d === 'hard' ? d : 'moderate');
const apiDiff = (d) => (d === 'moderate' ? 'medium' : d);
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const okLen = (q, short) => q.question.length <= (short ? 110 : 190) && q.options.every((o) => o.length <= 70);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, signal) {
  // through this site's game server (organiser only), so the page's security policy can stay locked to this site
  const r = await fetch('/api/fetchq?u=' + encodeURIComponent(url), { signal, cache: 'no-store', credentials: 'same-origin' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// The Trivia API v2: [{ category, correctAnswer, incorrectAnswers, question: { text }, difficulty }]
async function fromTriviaApi(round, diffs, amount, signal) {
  const p = new URLSearchParams({ limit: String(Math.min(50, amount)), categories: round.tapi });
  if (diffs.length && diffs.length < 3) p.set('difficulties', diffs.map(apiDiff).join(','));
  const data = await getJSON('https://the-trivia-api.com/v2/questions?' + p, signal);
  const list = Array.isArray(data) ? data : data.questions || [];
  return list.map((x) => {
    const correct = clean(x.correctAnswer), wrong = (x.incorrectAnswers || []).map(clean).slice(0, 3);
    return { question: clean(typeof x.question === 'string' ? x.question : x.question && x.question.text), options: shuffle([correct, ...wrong]), correctAnswer: correct,
      difficulty: toDiff(x.difficulty), category: clean(String(x.category || 'Trivia').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())), format: 'mc', source: 'tapi' };
  }).filter((q) => q.question && q.options.length === 4);
}

// Open Trivia DB: { response_code, results: [{ type, difficulty, category, question, correct_answer, incorrect_answers }] } (url3986-encoded)
async function fromOpenTdb(round, diffs, amount, signal) {
  const dec = (s) => { try { return clean(decodeURIComponent(s)); } catch { return clean(s); } };
  const out = [];
  const levels = diffs.length && diffs.length < 3 ? diffs : [null];
  for (let k = 0; k < levels.length && out.length < amount; k++) {
    if (k) await sleep(5200);   // Open Trivia DB allows one request every 5 seconds
    const p = new URLSearchParams({ amount: String(Math.min(50, amount)), encode: 'url3986', type: round.tf ? 'boolean' : 'multiple' });
    p.set('category', String(round.otdb[Math.floor(Math.random() * round.otdb.length)]));
    if (levels[k]) p.set('difficulty', apiDiff(levels[k]));
    let data = await getJSON('https://opentdb.com/api.php?' + p, signal);
    if (data.response_code === 1) { p.delete('category'); await sleep(5200); data = await getJSON('https://opentdb.com/api.php?' + p, signal); }
    if (data.response_code === 5) throw new Error('Open Trivia DB is busy, try again in a few seconds');
    for (const x of data.results || []) {
      const cat = dec(x.category).replace(/^(Science|Entertainment): /, '');
      if (x.type === 'boolean') {
        out.push({ question: dec(x.question), options: ['Fact', 'Fiction'], correctAnswer: dec(x.correct_answer) === 'True' ? 'Fact' : 'Fiction', difficulty: toDiff(x.difficulty), category: cat, format: 'tf', source: 'otdb' });
      } else {
        const correct = dec(x.correct_answer);
        out.push({ question: dec(x.question), options: shuffle([correct, ...(x.incorrect_answers || []).map(dec)]), correctAnswer: correct, difficulty: toDiff(x.difficulty), category: cat, format: 'mc', source: 'otdb' });
      }
    }
  }
  return out.filter((q) => q.question && q.options.length === (q.format === 'tf' ? 2 : 4));
}

// Returns { added: [...], fetched, duplicates, skipped, provider } — duplicates are checked against the whole bank and the batch.
export async function fetchNewQuestions({ roundId, diffs, amount, bank, signal }) {
  const round = FETCH_ROUNDS.find((r) => r.id === roundId) || FETCH_ROUNDS[0];
  const want = Math.max(5, Math.min(30, Number(amount) || 10));
  let raw = [], provider = '', errors = [];
  const tries = round.tf ? [['otdb', fromOpenTdb]] : [['tapi', fromTriviaApi], ['otdb', fromOpenTdb]];
  for (const [name, fn] of tries) {
    try { raw = await fn(round, diffs || [], Math.min(50, want * 2), signal); provider = name; if (raw.length) break; }
    catch (e) { if (e.name === 'AbortError') throw e; errors.push(`${name === 'tapi' ? 'The Trivia API' : 'Open Trivia DB'}: ${e.message}`); }
  }
  if (!raw.length) throw new Error(errors.length ? 'Could not reach the question services. ' + errors.join(' · ') : 'No questions came back for that choice. Try another difficulty.');
  const existing = bank.questions.slice(), added = []; let duplicates = 0, skipped = 0;
  for (const r of raw) {
    if (added.length >= want) break;
    if (diffs && diffs.length && !diffs.includes(r.difficulty)) { skipped++; continue; }
    if (!okLen(r, round.short) || new Set(r.options.map((o) => o.toLowerCase())).size !== r.options.length) { skipped++; continue; }
    const q = { ...r, roundType: round.id === 'risk' ? (r.format === 'tf' ? 'factfiction' : 'weird') : round.id, funFact: '', credit: CREDIT[r.source], addedOn: new Date().toISOString().slice(0, 10) };
    if (round.id === 'rapid' && q.question.length > 110) { skipped++; continue; }
    q.id = quickId(q);
    if (existing.some((e) => e.id === q.id) || findDuplicate(q, existing)) { duplicates++; continue; }
    existing.push(q); added.push(q);
  }
  return { added, fetched: raw.length, duplicates, skipped, provider };
}
