// Raxy-Gaming.PK organiser admin: a separate area from the hosting dashboard, opened with the ⚙️ Admin button.
// A menu of sections, each on its own screen: Overview, Inbox, Lobby chat, Announcements, Site controls, Security and
// Activity log. The Overview shows one tile per section with its current state.
import React, { useEffect, useRef, useState } from 'react';
import { api, signedInWith } from './auth.js';
import { InboxPanel } from './inboxui.jsx';
import { LobbyChat } from './lobbychat.jsx';
import { BoardEditor } from './boardui.jsx';
import { SiteControls, SecurityPanel, ActivityPanel, useAccount, fmtMin } from './accountui.jsx';
import { useSiteStatus } from './sitestatus.js';
import { GAME_NAMES } from '../server/account.js';
import { sfx } from './sfx.js';

export const ADMIN_SECTIONS = [
  { id: 'overview', icon: '🏠', name: 'Overview', about: 'Everything at a glance' },
  { id: 'inbox', icon: '📬', name: 'Inbox', about: 'Problems, ideas and reports from the Help page' },
  { id: 'chat', icon: '💬', name: 'Lobby chat', about: 'Moderate what guests say while they wait' },
  { id: 'announce', icon: '📣', name: 'Announcements', about: 'Notes and room codes on the home page' },
  { id: 'site', icon: '🛠️', name: 'Site controls', about: 'Maintenance mode and games for players' },
  { id: 'security', icon: '🔐', name: 'Security', about: 'Organiser password, backup password and hint' },
  { id: 'activity', icon: '📊', name: 'Activity log', about: 'Sign-ins, time spent and the account log' },
];

// new Help messages, for the menu badge and the overview
export function useNewMessages() {
  const [n, setN] = useState(null);
  useEffect(() => {
    let live = true;
    const get = async () => { const r = await api('/api/feedback?status=new'); if (live && r.ok && r.data.counts) setN(r.data.counts.new); };
    get(); const iv = setInterval(get, 60000); return () => { live = false; clearInterval(iv); };
  }, []);
  return n;
}

function Overview({ go, board, newMsgs }) {
  const st = useSiteStatus(), { data } = useAccount(), posts = board ? board.visible().length : null;
  const today = data && data.days[0], paused = st.off.map((g) => GAME_NAMES[g]);
  const tile = (id, state, tone = '') => { const s = ADMIN_SECTIONS.find((x) => x.id === id); return (
    <li key={id}><button type="button" className={'admtile' + (tone ? ' ' + tone : '')} onClick={() => go(id)}>
      <span className="ati" aria-hidden="true">{s.icon}</span><b>{s.name}</b><span className="atstate">{state}</span><small>{s.about}</small></button></li>); };
  return (
    <section className="card admoverview" aria-labelledby="ovh">
      <h2 id="ovh" className="h3" tabIndex={-1}>🏠 Overview</h2>
      {signedInWith() === 'backup' && <p className="warn" role="status">You signed in with the <b>backup password</b>. <button type="button" className="link" onClick={() => go('security')}>Set a new organiser password</button> in Security.</p>}
      <ul className="admtiles">
        {tile('inbox', newMsgs == null ? '…' : newMsgs ? `${newMsgs} new message${newMsgs === 1 ? '' : 's'}` : 'No new messages', newMsgs ? 'alert' : '')}
        {tile('chat', 'Live chat on the home page')}
        {tile('announce', posts == null ? '…' : posts ? `${posts} on the home page` : 'Nothing posted')}
        {tile('site', st.maintenance ? 'Maintenance mode is ON' : paused.length ? `Open · paused: ${paused.join(', ')}` : 'Open · every game active', st.maintenance ? 'alert' : paused.length ? 'note' : '')}
        {tile('security', !data ? '…' : data.backup.set ? 'Backup password set' : 'No backup password yet', data && !data.backup.set ? 'note' : '')}
        {tile('activity', !today ? '…' : `Today: ${today.sessions} sign-in${today.sessions === 1 ? '' : 's'}, ${fmtMin(today.minutes)}${data.summary.failsToday ? ` · ${data.summary.failsToday} wrong tries (24 h)` : ''}`, data && data.summary.failsToday ? 'note' : '')}
      </ul>
    </section>
  );
}

export function AdminArea({ section, onSection, onClose, board, onLogout }) {
  const cur = ADMIN_SECTIONS.find((s) => s.id === section) || ADMIN_SECTIONS[0], newMsgs = useNewMessages(), body = useRef(null);
  const go = (id) => { sfx('ui', 'click'); onSection(id); };
  useEffect(() => {   // each section opens at the top, with focus on its heading (keyboard and screen-reader users land there)
    window.scrollTo(0, 0);
    const h = body.current && body.current.querySelector('h2'); if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }, [cur.id]);
  return (
    <div className="adminpage">
      <div className="adminhead">
        <button type="button" className="b sm" onClick={onClose}>← Back to the dashboard</button>
        <h1 className="admintitle"><span aria-hidden="true">⚙️</span> Organiser admin <span className="crumb">› {cur.name}</span></h1>
        <button type="button" className="link" onClick={onLogout}>Log out</button>
      </div>
      <div className="adminwrap">
        <nav className="adminnav" aria-label="Admin sections">{ADMIN_SECTIONS.map((s) => (
          <button key={s.id} type="button" data-sec={s.id} className={s.id === cur.id ? 'on' : ''} aria-current={s.id === cur.id ? 'page' : undefined} onClick={() => go(s.id)}>
            <span aria-hidden="true">{s.icon}</span> {s.name}{s.id === 'inbox' && newMsgs ? <span className="navbadge" aria-label={newMsgs + ' new'}>{newMsgs}</span> : null}</button>))}
        </nav>
        <div className="adminbody" ref={body}>
          {cur.id === 'overview' && <Overview go={go} board={board} newMsgs={newMsgs} />}
          {cur.id === 'inbox' && <InboxPanel />}
          {cur.id === 'chat' && <LobbyChat host />}
          {cur.id === 'announce' && (board ? <BoardEditor board={board} /> : <p className="card small">Connecting to the home page…</p>)}
          {cur.id === 'site' && <SiteControls />}
          {cur.id === 'security' && <SecurityPanel />}
          {cur.id === 'activity' && <ActivityPanel />}
        </div>
      </div>
    </div>
  );
}
