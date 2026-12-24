// The organiser's question history on the game server: "Reset & load fresh questions" deletes played questions
// there for good, and the history follows the organiser to any device. Also loads the question bank itself,
// which only the signed-in organiser can download (players never receive the answers).
import { api, isOrganiser } from './auth.js';
import { history, retired, online, PLAYED_KEY, setBank } from './questions.js';

export const bankSync = {
  enabled: () => true,
  refreshed: null,   // the last nightly refresh: { at, added, total }
  // after login: fetch the question bank and merge the server's history into this browser
  async load() {
    const qb = await api('/api/qbank'); if (!qb.ok) return false;
    setBank(qb.data); bankSync.refreshed = qb.data.refreshed || null;
    const b = await api('/api/bank');
    if (b.ok) {
      const d = b.data;
      if (Array.isArray(d.retired) && d.retired.length) { retired.add(d.retired); online.remove(new Set(d.retired)); }
      if (Array.isArray(d.played)) history.addMany(d.played, PLAYED_KEY);
      if (Array.isArray(d.online) && d.online.length) { const have = new Set(online.get().map((q) => q.id)); online.add(d.online.filter((q) => !have.has(q.id))); }
      api('/api/bank', { method: 'POST', body: { op: 'played', ids: [...history.get(PLAYED_KEY)] } });   // push anything only this browser knew
    }
    return true;
  },
  retire(ids) { if (isOrganiser()) api('/api/bank', { method: 'POST', body: { op: 'retire', ids } }); },
  played(ids) { if (isOrganiser()) api('/api/bank', { method: 'POST', body: { op: 'played', ids } }); },
  unplayed(ids) { if (isOrganiser()) api('/api/bank', { method: 'POST', body: { op: 'unplayed', ids } }); },
  addOnline(qs) { if (isOrganiser() && qs && qs.length) api('/api/bank', { method: 'POST', body: { op: 'online', questions: qs } }); },
};
