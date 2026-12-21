// Option A: keeps the organiser's question store on the backend, so "Reset & load fresh questions" deletes
// played questions there for good and the history follows the organiser to any device.
// Without a backend every call here quietly does nothing and the browser's own storage is used.
import { serverInfo } from './net.js';
import { history, retired, online, PLAYED_KEY } from './questions.js';

let token = null;
try { token = sessionStorage.getItem('mct-token'); } catch { /* no storage */ }
async function call(path, body) {
  const srv = serverInfo(); if (!srv) return null;
  try {
    const r = await fetch(srv.http + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) return null; return await r.json();
  } catch { return null; }
}
export const bankSync = {
  enabled: () => !!serverInfo(),
  token: () => token,
  async login(password) {
    const r = await call('/api/login', { password }); if (!r || !r.token) return false;
    token = r.token; try { sessionStorage.setItem('mct-token', token); } catch { /* no storage */ }
    const b = await call('/api/bank');
    if (b) {   // the server copy wins: merge it into this browser
      if (Array.isArray(b.retired) && b.retired.length) { retired.add(b.retired); online.remove(new Set(b.retired)); }
      if (Array.isArray(b.played)) history.addMany(b.played, PLAYED_KEY);
      if (Array.isArray(b.online) && b.online.length) { const have = new Set(online.get().map((q) => q.id)); online.add(b.online.filter((q) => !have.has(q.id))); }
      // and push anything only this browser knew
      call('/api/bank', { op: 'played', ids: [...history.get(PLAYED_KEY)] });
    }
    return true;
  },
  retire(ids) { if (token) call('/api/bank', { op: 'retire', ids }); },
  played(ids) { if (token) call('/api/bank', { op: 'played', ids }); },
  unplayed(ids) { if (token) call('/api/bank', { op: 'unplayed', ids }); },
  addOnline(qs) { if (token && qs && qs.length) call('/api/bank', { op: 'online', questions: qs }); },
};
