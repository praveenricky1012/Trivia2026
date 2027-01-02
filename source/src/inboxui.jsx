// Raxy-Gaming.PK organiser inbox: the Help page's messages (problems, ideas, reports), on the organiser dashboard.
// New and Done tabs, mark done, delete (with a confirm), the sender's email to reply, and the room code to look at.
import React, { useCallback, useEffect, useState } from 'react';
import { api } from './auth.js';
import { copyText } from './ui.jsx';
import { KIND_SHORT, TOPIC_LABEL } from './info.jsx';

const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago'; };
const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// a small button at the top of the dashboard: how many messages are new, and a jump down to the inbox
export function InboxChip() {
  const [n, setN] = useState(null);
  useEffect(() => {
    let live = true;
    const get = async () => { const r = await api('/api/feedback?status=new'); if (live && r.ok && r.data.counts) setN(r.data.counts.new); };
    get(); const iv = setInterval(get, 60000); return () => { live = false; clearInterval(iv); };
  }, []);
  if (n == null) return null;
  return <button type="button" className={'b sm inboxchip' + (n ? ' hasnew' : '')} onClick={() => { const el = document.getElementById('inboxh'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.focus({ preventScroll: true }); } }}>📬 Inbox{n ? ` · ${n} new` : ''}</button>;
}

export function InboxPanel() {
  const [tab, setTab] = useState('new'), [data, setData] = useState(null), [err, setErr] = useState(''), [confirm, setConfirm] = useState(null), [copied, setCopied] = useState(null);
  const load = useCallback(async (t = tab) => {
    const r = await api('/api/feedback?status=' + t);
    if (r.ok) { setData(r.data); setErr(''); } else setErr(r.data.error || 'Could not load the inbox.');
  }, [tab]);
  useEffect(() => { load(tab); const iv = setInterval(() => load(tab), 60000); return () => clearInterval(iv); }, [tab, load]);
  const act = async (path, body) => { const r = await api('/api/feedback/' + path, { method: 'POST', body }); if (!r.ok) setErr(r.data.error || 'That did not work. Try again.'); setConfirm(null); load(tab); };
  const counts = (data && data.counts) || { new: 0, done: 0 }, msgs = (data && data.msgs) || [];
  return (
    <section className="inbox card" aria-labelledby="inboxh">
      <div className="inboxhead">
        <h2 id="inboxh" className="h3" tabIndex={-1}>📬 Inbox {counts.new > 0 && <span className="inboxbadge" aria-label={counts.new + ' new'}>{counts.new} new</span>}</h2>
        <button type="button" className="b sm" onClick={() => load(tab)}>↻ Refresh</button>
      </div>
      <p className="small">Problems, ideas and reports sent from the Help page. Only you can see them.</p>
      <div className="seg inboxtabs" role="tablist" aria-label="Inbox">
        {[['new', 'New', counts.new], ['done', 'Done', counts.done], ['all', 'All', counts.new + counts.done]].map(([id, label, n]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setConfirm(null); }}>{label} ({n})</button>))}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {data && !msgs.length && <p className="small inboxempty">{tab === 'new' ? 'Nothing new. 🎉' : 'Nothing here yet.'}</p>}
      <ul className="msglist">{msgs.map((m) => (
        <li key={m.id} className={'fbmsg k-' + m.kind + (m.status === 'done' ? ' done' : '')}>
          <p className="fbmeta"><span className="kindtag">{KIND_SHORT[m.kind] || m.kind}</span><b>{TOPIC_LABEL[m.topic] || m.topic}</b>
            <time dateTime={new Date(m.at).toISOString()} title={when(m.at)}>{ago(m.at)}</time>{m.status === 'done' && <span className="donetag">✓ Done</span>}</p>
          <p className="fbtext">{m.text}</p>
          <p className="fbextra">
            {m.room && <span>Room <b className="code">{m.room}</b></span>}
            {m.contact ? <span>Reply to <a href={'mailto:' + encodeURIComponent(m.contact) + '?subject=' + encodeURIComponent('Your Raxy-Gaming.PK message')}>{m.contact}</a>
              <button type="button" className="link" onClick={async () => { await copyText(m.contact); setCopied(m.id); setTimeout(() => setCopied(null), 1500); }}>{copied === m.id ? 'Copied' : 'Copy'}</button></span> : <span className="small">No email: no reply needed</span>}
            {m.device && <span className="small">{m.device}</span>}
          </p>
          <div className="fbacts">
            {m.status === 'new' ? <button type="button" className="b sm go" onClick={() => act('mark', { id: m.id, status: 'done' })}>✓ Mark done</button>
              : <button type="button" className="b sm" onClick={() => act('mark', { id: m.id, status: 'new' })}>↩ Move to New</button>}
            {confirm === m.id ? <span className="confirm">Delete for good? <button type="button" className="b sm red" onClick={() => act('delete', { id: m.id })}>Delete</button><button type="button" className="b sm" onClick={() => setConfirm(null)}>Keep</button></span>
              : <button type="button" className="b sm" onClick={() => setConfirm(m.id)} aria-label={'Delete message from ' + when(m.at)}>🗑 Delete</button>}
          </div>
        </li>))}</ul>
    </section>
  );
}
