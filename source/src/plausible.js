// Server plausibility checks for results that phones report in action games. Movement itself travels
// phone to phone, so the server judges what can't be faked cheaply: a level or a lap can't be faster than the
// game's physics allow, and can't have taken longer than the time that has actually passed.
// The numbers below come from the game files (kept out of the server bundle, which has no screen code);
// test/plausible44.mjs checks they still match: Office Dash level widths, Devil's Door width, fastest car.
import { buildTrack } from './turbomaps.js';
export const DASH_W = [2496, 2816, 2976], DEVIL_W = 480, CAR_MAX = 6.4;

const FPS = 60, SLACK_MS = 2500;
const DASH_PX_S = 2.6 * FPS, DEVIL_PX_S = 1.9 * FPS;
// top speed with every boost stacked: pad 1.38 × nitro 1.28, plus the dash item's +3
const TURBO_PX_S = (CAR_MAX * 1.38 * 1.28 + 3) * FPS;
const trackLen = {};
export const minLevelMs = (kind, level) => {
  const w = kind === 'devil' ? DEVIL_W : DASH_W[level] || Math.max(...DASH_W);
  // springs, portals and conveyors can beat running speed, so only a third of the straight-run time is required
  return Math.max(1500, ((w / (kind === 'devil' ? DEVIL_PX_S : DASH_PX_S)) * 1000) / 3);
};
export const minLapMs = (track) => {
  if (trackLen[track] == null) trackLen[track] = buildTrack(track).L;
  return Math.max(4000, ((trackLen[track] / TURBO_PX_S) * 1000) * 0.8);
};

// S: the game view before this event; e: the event with the server's time. Returns a reason when it is impossible.
export function implausible(kind, S, script, e) {
  if (!S || !S.startAt) return null;
  if (e.t === 'fin' && (kind === 'dash' || kind === 'devil')) {
    const r = S.results && S.results[e.pid]; if (!r) return null;
    const level = S.levels[r.done.length]; if (level == null) return null;
    const ms = Number(e.ms) || 0;
    const since = e.at - Math.max(S.startAt, (S.late && S.late[e.pid]) || 0) - r.total;   // time on this level so far
    if (ms < minLevelMs(kind, level)) return 'level faster than the game allows';
    if (ms > since + SLACK_MS) return 'level time longer than the time that has passed';
  }
  if (e.t === 'lap' && kind === 'turbo') {
    const r = S.res && S.res[e.pid]; if (!r) return null;
    const ms = Number(e.ms) || 0, since = e.at - S.startAt - (r.total || 0);
    if (ms < minLapMs(script.track || 0)) return 'lap faster than the cars allow';
    if (ms > since + SLACK_MS) return 'lap time longer than the time that has passed';
  }
  return null;
}
