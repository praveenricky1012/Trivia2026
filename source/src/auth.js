// Raxy-Gaming.PK organiser login.
// The password goes once to this site's server over HTTPS. The server answers with an HttpOnly session cookie
// (page scripts can't read it) and a CSRF token kept only in memory. The site's code contains no keys,
// hashes or passwords. Players never log in.
import { serverInfo } from './net.js';

let csrf = null, organiser = false;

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
  if (r.ok && r.data.csrf) { csrf = r.data.csrf; organiser = true; return { ok: true }; }
  return { ok: false, error: r.data.error || 'Login failed.' };
}
// Restores a login after a reload, if the session cookie is still valid.
export async function resume() {
  const r = await call('/api/session');
  organiser = !!(r.ok && r.data.ok); csrf = organiser ? r.data.csrf : null; return organiser;
}
export async function logout() { await call('/api/logout', { method: 'POST' }); organiser = false; csrf = null; }
export const isOrganiser = () => organiser;
export const api = call;
