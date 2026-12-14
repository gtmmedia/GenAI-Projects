import { useEffect, useState } from 'react';
import { api } from './api.js';
import Profiles from './Profiles.jsx';
import Practice from './Practice.jsx';
import History from './History.jsx';
export default function App() {
  const [page, setPage] = useState('Profiles');
  const [profiles, setProfiles] = useState([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    api('/profiles', undefined, controller.signal).then(items => {
      setProfiles(items); setSelected(old => items.some(p => p._id === old) ? old : items[0]?._id || '');
    }).catch(e => { if (e.name !== 'AbortError') setError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);
  function onCreated(profile) { setProfiles(old => [profile, ...old]); setSelected(profile._id); setPage('Practice'); }
  const profile = profiles.find(p => p._id === selected);
  return <div className="shell">
    <header><div className="eyebrow">AI ENGINEERING / WEEK 02</div><h1>Interview workspace<span>.</span></h1><p>Prepare deliberately. Practice, receive feedback, improve.</p></header>
    <nav aria-label="Workspace pages">{['Profiles', 'Practice', 'Feedback history'].map(name => <button key={name} className={page === name ? 'active' : 'nav'} onClick={() => setPage(name)}>{name}</button>)}</nav>
    {loading && <p role="status">Loading profiles…</p>}
    {error && <div role="alert" className="error">{error} <button onClick={() => setVersion(v => v + 1)}>Retry</button></div>}
    {!loading && !error && <>
      {page === 'Profiles' ? <Profiles profiles={profiles} selected={selected} onSelect={id => { setSelected(id); setPage('Practice'); }} onCreated={onCreated}/> : <>
        <section className="panel context"><label htmlFor="profile">Active profile</label><select id="profile" value={selected} onChange={e => setSelected(e.target.value)}><option value="">Select a profile</option>{profiles.map(p => <option key={p._id} value={p._id}>{p.role} · {p.experienceLevel}</option>)}</select>{profile && <div className="tags">{profile.topics.map(t => <span key={t}>{t}</span>)}</div>}</section>
        {!profile ? <p>Create a profile first on the Profiles page.</p> : page === 'Practice' ? <Practice key={profile._id} profile={profile}/> : <History key={profile._id} profile={profile}/>}
      </>}
    </>}
    <footer>Local practice only · AI feedback is advisory, not an official assessment.</footer>
  </div>;
}
