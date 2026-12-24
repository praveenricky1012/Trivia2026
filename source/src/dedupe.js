// Raxy-Gaming.PK: near-duplicate detection, shared by the browser (online fetch) and the import tools.
// Plain JavaScript with no dependencies, so the same file runs in Node and in the page.

const STOP = new Set(('a an the of is are was were what which who whom how does do did in on at to for with but can cant cannot never its it this that these those called ' +
  'be you your has have more most many much why when where from by as so about and or not no one ever been into than then there their they them its i me my we our us ' +
  'will would could should up out if s t also only just very fact fiction true false').split(' '));

export const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function stem(w) {
  if (w.length > 5 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
export const keywords = (s) => new Set(norm(s).split(' ').filter((w) => w && !STOP.has(w)).map(stem));
export function jaccard(a, b) { if (!a.size && !b.size) return 1; let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i); }

// What the question "is": its text plus any clue (emojis become tokens like "e1f981", jumbles become sorted letters).
const emojiTokens = (e) => [...String(e || '')].filter((c) => c.codePointAt(0) > 0x2000 && c.codePointAt(0) !== 0xfe0f && c.codePointAt(0) !== 0x200d).map((c) => 'e' + c.codePointAt(0).toString(16)).join(' ');
export const promptOf = (q) => [q.question, emojiTokens(q.emoji), q.letters ? 'letters' + [...q.letters].sort().join('') : ''].join(' ');

// Returns a reason string when `cand` duplicates `existing`, otherwise null.
export function duplicateReason(cand, existing) {
  const pa = norm(promptOf(cand)), pb = norm(promptOf(existing));
  const ansA = norm(cand.correctAnswer), ansB = norm(existing.correctAnswer);
  if (pa === pb && ansA === ansB) return 'same question and answer';
  const kqA = keywords(promptOf(cand)), kqB = keywords(promptOf(existing));
  const qSim = jaccard(kqA, kqB);
  const full = (q) => keywords(promptOf(q) + ' ' + q.correctAnswer + ' ' + (q.options || []).join(' '));
  const fSim = jaccard(full(cand), full(existing));
  if (fSim >= 0.6 && qSim >= 0.5) return `near-identical wording and options (${Math.round(fSim * 100)}% overlap)`;
  if (ansA === ansB && qSim >= 0.35 && kqA.size >= 2) return `same answer ("${cand.correctAnswer}") and similar wording (${Math.round(qSim * 100)}% overlap)`;
  if (qSim >= 0.8 && kqA.size >= 3) return `rephrased question (${Math.round(qSim * 100)}% keyword overlap)`;
  return null;
}
export function findDuplicate(cand, list) { for (const e of list) { const why = duplicateReason(cand, e); if (why) return { e, why }; } return null; }

// Short stable id without crypto (used for questions fetched in the browser).
export function quickId(q) {
  let h1 = 0x811c9dc5, h2 = 0x01000193; const s = norm(promptOf(q)) + '|' + norm(q.correctAnswer);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; }
  return 'o_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0').slice(0, 4);
}
