// The installable app: the same site, saved to the phone's home screen with its own icon and no browser bar.
// App players and browser players use the same rooms, codes and live connection, so they play together.
import React, { useEffect, useState } from 'react';

/* global __PREVIEW__ */
let deferred = null; const subs = new Set();
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });
}
export const inApp = () => typeof window !== 'undefined' && ((matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true);
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function registerApp() {
  if (__PREVIEW__ || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* the site still works without it */ }));
}
export function InstallApp() {
  const [, set] = useState(0), [help, setHelp] = useState(false), [done, setDone] = useState(false);
  useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
  if (__PREVIEW__) return null;
  if (inApp()) return <p className="note appnote">📲 You're playing in the M&amp;C Trivia app. Same rooms as the browser.</p>;
  const install = async () => { if (!deferred) { setHelp(true); return; } deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; if (r && r.outcome === 'accepted') setDone(true); set((n) => n + 1); };
  return (
    <section className="card getapp" aria-label="Get the app">
      <img src="icon-192.png" alt="" width="56" height="56" />
      <div><h3>📲 Get the app</h3><p className="small">Install M&amp;C Trivia on your phone or computer: its own icon, full screen, no browser bar. Players in the app and in the browser join the <b>same rooms</b> and play together live.</p></div>
      <button type="button" className="b go" onClick={install}>{done ? 'Installed ✓' : deferred ? 'Install the app' : 'How to install'}</button>
      {help && (
        <div className="modalback" role="presentation" onClick={() => setHelp(false)}><div className="modal" role="dialog" aria-modal="true" aria-label="Install the app" onClick={(e) => e.stopPropagation()}>
          <header className="mhead"><h3>📲 Install M&amp;C Trivia</h3><button type="button" className="ib" onClick={() => setHelp(false)} aria-label="Close">✕</button></header>
          <ol className="steps">{isIOS() ? (<>
            <li>Open this page in <b>Safari</b>.</li>
            <li>Tap the <b>Share</b> button <span aria-hidden="true">⬆️</span> at the bottom of the screen.</li>
            <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
            <li>Open <b>M&amp;C Trivia</b> from your home screen.</li></>) : (<>
            <li>Open this page in <b>Chrome</b> (or Edge / Samsung Internet).</li>
            <li>Tap the menu <b>⋮</b> at the top right.</li>
            <li>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</li>
            <li>Open <b>M&amp;C Trivia</b> from your home screen or app list.</li></>)}</ol>
          <p className="small">On a computer: click the install icon <span aria-hidden="true">⊕</span> at the right end of the address bar in Chrome or Edge.</p>
          <p className="small">The app updates itself whenever the site does, and you join rooms with the same codes and links.</p>
        </div></div>
      )}
    </section>
  );
}
