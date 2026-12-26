// Daily Challenge streaks and the weekly board: plain date helpers (no Cloudflare imports, so tests run them in Node).
// A "day" is an India date written YYYY-MM-DD, as dayOf() in daily.js makes it. Weeks run Monday to Sunday.
const DAY_MS = 86400000;
const toMs = (day) => Date.parse(day + 'T00:00:00Z');
const fromMs = (t) => new Date(t).toISOString().slice(0, 10);
export const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d)) && fromMs(toMs(d)) === d;
export const addDays = (day, n) => fromMs(toMs(day) + n * DAY_MS);

// the Monday and Sunday of the week this day falls in
export function weekOf(day) {
  const t = toMs(day), dow = new Date(t).getUTCDay();   // 0 = Sunday
  return { from: fromMs(t - ((dow + 6) % 7) * DAY_MS), to: fromMs(t + ((7 - dow) % 7) * DAY_MS) };
}

// A streak row is { last, n, best }: the last day a run was finished, the current run of days, the longest ever.
// After finishing today's run: one more day if yesterday was played, otherwise a fresh start at 1.
export function nextStreak(row, day) {
  if (row && row.last === day) return { last: day, n: row.n, best: Math.max(row.best, row.n) };   // same day twice: no change
  const n = row && row.last === addDays(day, -1) ? row.n + 1 : 1;
  return { last: day, n, best: Math.max(n, row ? row.best : 0) };
}
// the streak to show today: alive if the last finished run was today or yesterday (so it can still be kept going)
export const liveStreak = (row, today) => (row && (row.last === today || row.last === addDays(today, -1)) ? row.n : 0);
// a streak row rebuilt from finished days (any order), for players who played before streaks were kept
export function fromHistory(days) {
  let row = null;
  for (const d of [...new Set((days || []).filter(isDay))].sort()) row = nextStreak(row, d);
  return row;
}
