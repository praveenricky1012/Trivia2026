// Raxy-Gaming.PK site switches as players see them: maintenance mode and games paused by the organiser.
// Loaded once and refreshed every minute; the server enforces the same switches, this only shows them.
import { useEffect, useState } from 'react';
import { api } from './auth.js';

let cur = { maintenance: false, msg: '', off: [], loaded: false }, timer = null;
const subs = new Set();
function set(v) { cur = { ...cur, ...v, loaded: true }; subs.forEach((fn) => fn(cur)); }
export async function loadStatus() {
  if (__PREVIEW__) { set({}); return cur; }
  const r = await api('/api/status');
  if (r.ok && r.data) set({ maintenance: !!r.data.maintenance, msg: r.data.msg || '', off: Array.isArray(r.data.off) ? r.data.off : [] });
  return cur;
}
export const siteStatus = () => cur;
export const applyStatus = (v) => set(v);   // the organiser's own change shows at once
export function useSiteStatus() {
  const [st, setSt] = useState(cur);
  useEffect(() => {
    subs.add(setSt);
    if (!timer) { loadStatus(); timer = setInterval(loadStatus, 60000); }
    return () => { subs.delete(setSt); };
  }, []);
  return st;
}
