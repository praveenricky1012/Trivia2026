// Raxy-Gaming.PK: every message from a browser passes through here before the server looks at it.
// Strict on what matters (types, ids, sizes, the fields a game reads), bounded on everything else, and the
// server — never the sender — fills in who sent it, when it arrived, whether it came from the organiser and
// what a die shows. Anything that doesn't fit is dropped whole.

const KEY = /^[A-Za-z][A-Za-z0-9]{0,23}$/;                 // plain field names only: no __proto__, no $, no dots
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,47}$/;
export const PID = /^[A-Za-z0-9][A-Za-z0-9_-]{3,39}$/;
const AVATAR = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_STR = 300, MAX_ARR = 64, MAX_KEYS = 28;

// Event types that go into a room's permanent log (the game rules read these).
export const LOGGED = new Set(['join', 'leave', 'team', 'ans', 'ready', 'spec', 'pair', 'pairOk', 'pairNo', 'roll', 'move', 'skip',
  'emote', 'fin', 'kill', 'crate', 'boom', 'pick', 'car', 'lap', 'hit', 'crowd']);
// Messages that are only passed on (movement, shots, chat, voice set-up, reactions, presence).
export const RELAYED = new Set(['pos', 'tc', 'tk', 'sm', 'st', 'stx', 'sh', 'chat', 'react', 'rtc', 'dc', 'bye']);
// Organiser-only events (arrive on the organiser channel, wrapped).
export const HOST_EVENTS = new Set(['start', 'end', 'adv', 'add', 'addTeam', 'move', 'kick', 'unkick', 'shuffleTeams', 'shuffleQs', 'spec', 'admit', 'vmute', 'vmuteAll']);

const str = (v, max = MAX_STR) => (typeof v === 'string' && v.length <= max ? v : undefined);
const num = (v, lo = -1e9, hi = 1e9) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const int = (v, lo, hi) => { const n = num(v, lo, hi); return n !== undefined && Number.isInteger(n) ? n : undefined; };
const bool = (v) => (typeof v === 'boolean' ? v : v === 0 || v === 1 ? !!v : undefined);

// A bounded copy of plain data: primitives, short arrays of primitives, nothing nested.
function plain(src, skip) {
  const out = {}; let n = 0;
  for (const k of Object.keys(src)) {
    if (skip.has(k)) continue;
    if (!KEY.test(k) || ++n > MAX_KEYS) return null;
    const v = src[k];
    if (v === null || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number') { if (!Number.isFinite(v) || Math.abs(v) > 1e12) return null; out[k] = v; }
    else if (typeof v === 'string') { if (v.length > MAX_STR) return null; out[k] = v; }
    else if (Array.isArray(v)) { if (v.length > MAX_ARR || !v.every((x) => x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 64))) return null; out[k] = v.slice(); }
    else return null;   // nested objects only where a type below allows them
  }
  return out;
}

// Fields with stricter rules than "plain", per event type. Each returns the cleaned value or undefined (= reject).
const RULES = {
  crowd: { pick: (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : undefined), name: (v) => (typeof v === 'string' && v.length <= 200 ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24) || 'Spectator' : undefined) },
  join: { name: (v) => { const s = str(v, 30); return s && s.trim() ? s.trim() : undefined; }, avatar: (v) => (v == null ? null : str(v, 16) !== undefined && !String(v).startsWith('data:') ? v : (str(v, 12000) && AVATAR.test(v) ? v : undefined)), team: (v) => (v == null ? null : str(v, 24)), cls: (v) => (v == null ? null : str(v, 24)) },
  ans: { qid: (v) => str(v, 64), a: (v) => (typeof v === 'string' ? str(v, 200) : int(v, 0, 9)), risk: bool },
  move: { token: (v) => int(v, 0, 5) },
  team: { team: (v) => str(v, 24) },
  ready: { on: bool },
  emote: { emoji: (v) => str(v, 16) },
  chat: { text: (v) => { const s = str(v, 300); return s && s.trim() ? s : undefined; }, name: (v) => str(v, 30), avatar: (v) => (v == null ? null : str(v, 16) !== undefined && !String(v).startsWith('data:') ? v : (str(v, 12000) && AVATAR.test(v) ? v : undefined)) },
  react: { e: (v) => str(v, 16), name: (v) => str(v, 30) },
  lap: { lap: (v) => int(v, 0, 99), ms: (v) => num(v, 0, 3.6e6), sec: (v) => (Array.isArray(v) && v.length <= 3 && v.every((x) => num(x, -1, 3.6e6) !== undefined) ? v.slice() : undefined) },
  fin: { level: (v) => int(v, 0, 99), ms: (v) => num(v, 0, 3.6e6), coins: (v) => int(v, 0, 9999), stomps: (v) => int(v, 0, 9999), deaths: (v) => int(v, 0, 99999) },
};
const REQUIRED = { crowd: ['pick'], join: ['name'], ans: ['qid', 'a'], move: ['token'], team: ['team'], chat: ['text'], react: ['e'] };

// Voice set-up messages carry a session description or a network candidate: fixed shapes only.
function rtcParts(m, out) {
  if (m.sdp != null) {
    const s = m.sdp; if (typeof s !== 'object' || Array.isArray(s)) return false;
    if (!['offer', 'answer'].includes(s.type) || !str(s.sdp, 16000)) return false;
    out.sdp = { type: s.type, sdp: s.sdp };
  }
  if (m.cand != null) {
    const c = m.cand; if (typeof c !== 'object' || Array.isArray(c)) return false;
    const cand = { candidate: str(c.candidate, 600) };
    if (cand.candidate === undefined) return false;
    if (c.sdpMid != null) { cand.sdpMid = str(String(c.sdpMid), 32); if (cand.sdpMid === undefined) return false; }
    if (c.sdpMLineIndex != null) { cand.sdpMLineIndex = int(c.sdpMLineIndex, 0, 64); if (cand.sdpMLineIndex === undefined) return false; }
    if (c.usernameFragment != null) { cand.usernameFragment = str(c.usernameFragment, 64); if (cand.usernameFragment === undefined) return false; }
    out.cand = cand;
  }
  return true;
}

// A message on the player channel ('a'). ctx: { pid, host, now, gid, die() }. Returns the message to keep/relay, or null.
export function cleanPlayerMsg(m, ctx) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const t = m.t; if (typeof t !== 'string' || !(LOGGED.has(t) || RELAYED.has(t) || t === 'hb')) return null;
  if (!ID.test(String(m.id || ''))) return null;
  const rules = RULES[t] || {};
  const skip = new Set(['id', 't', 'pid', 'at', 'gid', 'byHost', 'host', 'r', 'recv', 'sdp', 'cand', 'ref', 'hat', ...Object.keys(rules)]);
  const out = plain(m, skip); if (!out) return null;
  for (const [k, fn] of Object.entries(rules)) {
    if (m[k] === undefined) continue;
    const v = fn(m[k]); if (v === undefined) return null; out[k] = v;
  }
  for (const k of REQUIRED[t] || []) if (out[k] === undefined || out[k] === null) return null;
  if (t === 'dc') { if (!['offer', 'answer', 'ice'].includes(out.k) || !rtcParts(m, out) || !PID.test(String(out.to || ''))) return null; }   // phone-to-phone link set-up: always to one phone
  if (t === 'rtc') { if (!['offer', 'answer', 'ice', 'hello', 'bye', 'state'].includes(out.k) && out.k !== undefined) return null; if (!rtcParts(m, out)) return null; if (out.to !== undefined && out.to !== '*' && !PID.test(String(out.to))) return null; }
  // the server, not the sender, decides these
  out.id = m.id; out.t = t;
  out.pid = ctx.host && m.pid && PID.test(String(m.pid)) ? m.pid : ctx.pid;
  if (!out.pid) return null;
  if (typeof m.gid === 'string' && m.gid.length <= 48) out.gid = m.gid;
  if (LOGGED.has(t)) out.at = ctx.now;                                     // official time of the move
  else if (num(m.at, 0, 1e14) !== undefined) out.at = m.at;               // movement keeps the sender's clock for smoothing
  if (t === 'roll') out.r = ctx.die();                                      // dice come from the server only
  if (t === 'chat' || t === 'react') out.host = !!ctx.host;                 // nobody can pose as the organiser in chat
  return out;
}

// An organiser event: the body of a wrapped message on the organiser channel ('e').
export function cleanHostEvent(body, now) {
  let ev; try { ev = JSON.parse(body); } catch { return null; }
  if (!ev || typeof ev !== 'object' || Array.isArray(ev) || !HOST_EVENTS.has(ev.t)) return null;
  const out = plain(ev, new Set(['t', 'at', 'gid', 'byHost', 'id', 'cfg', 'qs', 'teams', 'assign'])); if (!out) return null;
  // a few organiser events carry structured data (game settings, a reshuffled question list, team names)
  for (const k of ['cfg', 'qs', 'teams', 'assign']) if (ev[k] !== undefined) { const s = JSON.stringify(ev[k]); if (s.length > 60000) return null; out[k] = JSON.parse(s); }
  out.t = ev.t; out.at = now; if (typeof ev.gid === 'string' && ev.gid.length <= 48) out.gid = ev.gid;
  return out;
}

// The organiser's game script: must be for this room, bounded in size, no answers in it.
export function cleanScript(body, room) {
  if (typeof body !== 'string' || body.length > 400000) return null;
  let sc; try { sc = JSON.parse(body); } catch { return null; }
  if (!sc || typeof sc !== 'object' || Array.isArray(sc) || sc.room !== room) return null;
  if (sc.closed) return { room, gid: str(sc.gid, 48), closed: true, at: Date.now() };
  if (!str(sc.gid, 48)) return null;
  delete sc.key; delete sc.keyS; delete sc.hostPub; delete sc.cert;      // answers never travel in the script; signatures are not used
  return sc;
}

export const validPid = (p) => typeof p === 'string' && PID.test(p);
export const validKey = (k) => typeof k === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(k);
