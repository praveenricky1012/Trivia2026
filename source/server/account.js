// Raxy-Gaming.PK organiser account helpers: password rules, the backup hint, per-day usage and the site switches
// (maintenance mode, games paused for players). Plain functions, shared by the login object (auth.js), the rooms and
// the tests.

export const PASSWORD_MIN = 10, BACKUP_MIN = 8, PASSWORD_MAX = 128, HINT_MAX = 80, MSG_MAX = 200;
// games the organiser can pause for players ('daily' is the Daily Challenge)
export const GAME_IDS = ['trivia', 'emoji', 'ludo', 'snakes', 'dash', 'devil', 'tank', 'turbo', 'daily'];
const ODD = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export const cleanLine = (s, n) => (typeof s === 'string' ? s.replace(ODD, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

// a new organiser or backup password: { error } or {}
export function checkNewPassword(pw, min) {
  if (typeof pw !== 'string') return { error: 'Type a password.' };
  if (pw.length > PASSWORD_MAX) return { error: `Use at most ${PASSWORD_MAX} characters.` };
  if (pw.trim().length < min) return { error: `Use at least ${min} characters.` };
  return {};
}
// how many characters of the secret a hint gives away (same character in the same place, ignoring spaces)
export function hintGivesAway(hint, secret) {
  const h = String(hint || '').replace(/\s+/g, ''), s = String(secret || '');
  let n = 0; for (let i = 0; i < Math.min(h.length, s.length); i++) if (h[i] === s[i]) n++;
  if (s.length > 3 && h.toLowerCase().includes(s.toLowerCase())) n = s.length;
  return n;
}
export function hintWarning(hint, secret) {
  const n = hintGivesAway(hint, secret), d = /^\d+$/.test(String(secret || ''));
  const parts = [];
  if (n >= String(secret || '').length && n > 0) parts.push('Your hint contains the whole backup password.');
  else if (n) parts.push(`Your hint shows ${n} character${n === 1 ? '' : 's'} of the backup password, and anyone can read it on the login page.`);
  if (d) parts.push('A password made only of digits (like a phone number) is easy to guess; letters and symbols make it much stronger.');
  return parts.join(' ');
}

// the day in India (UTC+5:30), as YYYY-MM-DD
export const indiaDay = (t) => new Date(t + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
// minutes of organiser use per India day for the last `days` days, newest first (a visit counts on the day it started)
export function usageByDay(visits, now = Date.now(), days = 14) {
  const out = [];
  for (let k = 0; k < days; k++) out.push({ day: indiaDay(now - k * 86400000), sessions: 0, minutes: 0 });
  const idx = new Map(out.map((d, i) => [d.day, i]));
  for (const v of visits || []) {
    const i = idx.get(indiaDay(v.started)); if (i == null) continue;
    out[i].sessions++; out[i].minutes += Math.max(0, Math.round(((v.ended || v.last || v.started) - v.started) / 60000));
  }
  return out;
}
// the room's game for the pause switches: Emoji Quiz is a quiz in emoji mode; the announcement board is not a game
export function roomGame(script) {
  if (!script || script.kind === 'mct-board') return null;
  if (['ludo', 'snakes', 'dash', 'devil', 'tank', 'turbo'].includes(script.type)) return script.type;
  return script.mode === 'emoji' ? 'emoji' : 'trivia';
}
// the site switches, checked field by field
export function cleanSettings(b) {
  const off = Array.isArray(b && b.off) ? [...new Set(b.off.filter((g) => GAME_IDS.includes(g)))] : [];
  return { maintenance: !!(b && b.maintenance === true), msg: cleanLine(b && b.msg, MSG_MAX), off };
}
// a short, readable device note for the account log: "Chrome 131 · Android"
export function deviceOf(ua) {
  ua = String(ua || '');
  const b = /Edg\/(\d+)/.exec(ua) ? 'Edge ' + /Edg\/(\d+)/.exec(ua)[1] : /CriOS\/(\d+)/.exec(ua) ? 'Chrome ' + /CriOS\/(\d+)/.exec(ua)[1] : /Chrome\/(\d+)/.exec(ua) ? 'Chrome ' + /Chrome\/(\d+)/.exec(ua)[1]
    : /Firefox\/(\d+)/.exec(ua) ? 'Firefox ' + /Firefox\/(\d+)/.exec(ua)[1] : /Version\/(\d+).*Safari/.exec(ua) ? 'Safari ' + /Version\/(\d+)/.exec(ua)[1] : 'Browser';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'device';
  return b + ' · ' + os;
}
export const GAME_NAMES = { trivia: 'Trivia Quiz', emoji: 'Emoji Quiz', ludo: 'Ludo', snakes: 'Snakes & Ladders', dash: 'Office Dash', devil: 'Devil’s Door', tank: 'Tank Fire', turbo: 'Turbo Drift', daily: 'Daily Challenge' };
export function describeSettings(s) {
  const bits = [s.maintenance ? 'Maintenance mode on' : 'Maintenance mode off'];
  bits.push(s.off.length ? 'paused: ' + s.off.map((g) => GAME_NAMES[g]).join(', ') : 'every game active');
  return bits.join('; ');
}
