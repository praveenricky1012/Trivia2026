// Raxy-Gaming.PK organiser login.
// The password goes once to this site's server over HTTPS. The server answers with an HttpOnly session cookie
// (page scripts can't read it) and a CSRF token kept only in memory. The site's code contains no keys,
// hashes or passwords. Players never log in.
import { serverInfo } from './net.js';

let csrf = null, organiser = false, method = null;
// a note on this device that the organiser signs in here (no secret: the login itself stays in the HttpOnly cookie), so the
// site can check the login straight away, e.g. to let the organiser past maintenance mode without a flash of the notice
const mark = (on) => { try { if (on) localStorage.setItem('raxy-org-device', '1'); else localStorage.removeItem('raxy-org-device'); } catch { /* off */ } };
export const organiserDevice = () => { try { return localStorage.getItem('raxy-org-device') === '1'; } catch { return false; } };   // method: how this session signed in ('password' or 'backup')

async function call(path, { method = 'GET', body } = {}) {
  const srv = serverInfo(); if (!srv) return { ok: false, status: 0, data: { error: 'No game server.' } };
  try {
    const r = await fetch(srv.http + path, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' && csrf ? { 'x-csrf-token': csrf } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null; try { data = await r.json(); } catch { /* not json */ }
    if (r.status === 401) { organiser = false; csrf = null; }
    return { ok: r.ok, status: r.status, data: data || {} };
  } catch { return { ok: false, status: 0, data: { error: "Couldn't reach the game server. Check your connection." } }; }
}

export async function login(password) {
  const r = await call('/api/login', { method: 'POST', body: { password: String(password) } });
  if (r.ok && r.data.csrf) { csrf = r.data.csrf; organiser = true; method = r.data.method || 'password'; mark(true); return { ok: true, method }; }
  return { ok: false, error: r.data.error || 'Login failed.' };
}
// Restores a login after a reload, if the session cookie is still valid.
export async function resume() {
  const r = await call('/api/session');
  organiser = !!(r.ok && r.data.ok); csrf = organiser ? r.data.csrf : null; method = organiser ? r.data.method || 'password' : null; mark(organiser); return organiser;
}
export async function logout() { await call('/api/logout', { method: 'POST' }); organiser = false; csrf = null; method = null; mark(false); }
// after a password change the server starts a new session on this device: keep its CSRF token
export function renewed(data) { if (data && data.csrf) { csrf = data.csrf; method = data.method || 'password'; } }
export const signedInWith = () => method;
export const isOrganiser = () => organiser;
export const api = call;
