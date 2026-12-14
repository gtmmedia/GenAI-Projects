import { useState } from 'react';
import { api } from './api.js';
export default function Profiles({ profiles, selected, onSelect, onCreated }) {
  const [role, setRole] = useState('');
  const [experienceLevel, setLevel] = useState('Intermediate');
  const [topics, setTopics] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { onCreated(await api('/profiles', { role, experienceLevel, topics: topics.split(',').map(t => t.trim()).filter(Boolean) })); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <div className="columns"><section className="panel"><h2>Create a profile</h2><form onSubmit={submit}>
    <label>Target role<input required maxLength={120} value={role} onChange={e => setRole(e.target.value)} placeholder="Frontend Developer"/></label>
    <label>Experience level<select value={experienceLevel} onChange={e => setLevel(e.target.value)}>{['Beginner','Intermediate','Advanced'].map(l => <option key={l}>{l}</option>)}</select></label>
    <label>Topics (comma separated)<textarea required value={topics} onChange={e => setTopics(e.target.value)} placeholder="JavaScript, React, browser APIs"/></label>
    {error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? 'Saving…' : 'Create profile'}</button>
  </form></section><section className="panel"><h2>Saved profiles</h2>{!profiles.length && <p>No profiles yet.</p>}{profiles.map(p => <article className="item" key={p._id}><h3>{p.role}</h3><p>{p.experienceLevel} {selected === p._id ? '· Selected' : ''}</p><div className="tags">{p.topics.map(t => <span key={t}>{t}</span>)}</div><button className="secondary" onClick={() => onSelect(p._id)}>Start practice</button></article>)}</section></div>;
}
