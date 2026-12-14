import { useEffect, useState } from 'react';
import { api } from './api.js';
import RubricForm from './RubricForm.jsx';
import SubmissionForm from './SubmissionForm.jsx';
import ReviewCard from './ReviewCard.jsx';

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [rubrics, setRubrics] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [history, setHistory] = useState({ id: '', items: [] });
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const selected = submissions.find(s => s._id === selectedId);
  const rubric = rubrics.find(r => r._id === selected?.rubricId);
  const reviews = history.id === selectedId ? history.items : [];
  const locked = Boolean(busy) || loading;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    Promise.all([api('/rubrics', { signal: controller.signal }), api('/submissions', { signal: controller.signal })])
      .then(([r, s]) => { if (!controller.signal.aborted) { setRubrics(r); setSubmissions(s); setSelectedId(old => s.some(x => x._id === old) ? old : s[0]?._id || ''); } })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    const controller = new AbortController();
    setHistory({ id: '', items: [] });
    if (!selectedId) { setHistoryLoading(false); return () => controller.abort(); }
    setHistoryLoading(true);
    api(`/submissions/${selectedId}/reviews`, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setHistory({ id: selectedId, items }); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [selectedId, refresh]);

  async function perform(label, action) {
    setBusy(label); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  function saveRubric(data) { return perform('Saving rubric…', async () => {
    const saved = await api('/rubrics', { method: 'POST', body: data });
    setRubrics(old => [saved, ...old]); setNotice('Rubric saved. Create a submission next.'); setTab('submission');
  }); }
  function saveSubmission(data) { return perform('Saving submission…', async () => {
    const saved = await api('/submissions', { method: 'POST', body: data });
    setSubmissions(old => [saved, ...old]); setSelectedId(saved._id); setNotice('Submission saved as pending.'); setTab('dashboard');
  }); }
  function generate() { return perform('Generating AI draft…', async () => {
    const saved = await api(`/submissions/${selectedId}/reviews`, { method: 'POST' });
    setHistory(old => ({ id: selectedId, items: [saved, ...(old.id === selectedId ? old.items : [])] }));
    setNotice('Draft saved. It is not approved.');
  }); }
  function approve(reviewId, finalFeedback) { return perform('Approving review…', async () => {
    const saved = await api(`/reviews/${reviewId}/approve`, { method: 'PATCH', body: { finalFeedback } });
    setHistory(old => ({ ...old, items: old.items.map(r => r._id === saved._id ? saved : r) }));
    setSubmissions(old => old.map(s => s._id === saved.submissionId ? { ...s, status: 'reviewed' } : s));
    setNotice('Instructor-approved feedback saved. Original draft retained.');
  }); }
  return <>
    <header className="top"><div className="wrap heading"><div><p className="eyebrow">AI ENGINEERING / WEEK 02 / ASSIGNMENT 03</p><h1>Project review dashboard</h1><p className="muted">Evidence-grounded AI drafts. Instructor-controlled approval.</p></div><span className="local">LOCAL · SYNTHETIC DATA</span></div></header>
    <main className="wrap">
      <nav aria-label="Workspace pages">{[['dashboard','Review dashboard'],['rubric','Create rubric'],['submission','New submission']].map(([key,label]) => <button key={key} className={tab === key ? 'active' : 'nav-button'} disabled={locked} onClick={() => {setTab(key); setError(''); setNotice('');}}>{label}</button>)}<button className="secondary refresh" disabled={locked || historyLoading} onClick={() => setRefresh(x => x + 1)}>Refresh data</button></nav>
      {error && <p className="banner error" role="alert">{error}</p>}{notice && <p className="banner success" role="status">{notice}</p>}{(busy || loading) && <p className="banner" role="status">{busy || 'Loading workspace…'}</p>}
      {tab === 'rubric' && <RubricForm onSave={saveRubric} disabled={locked}/>}
      {tab === 'submission' && <SubmissionForm rubrics={rubrics} onSave={saveSubmission} disabled={locked} onCreateRubric={() => setTab('rubric')}/>}
      {tab === 'dashboard' && <>
        <section className="stats" aria-label="Workspace totals"><div><small>Rubrics</small><strong>{rubrics.length}</strong></div><div><small>Pending submissions</small><strong>{submissions.filter(s => s.status === 'pending').length}</strong></div><div><small>Reviewed submissions</small><strong>{submissions.filter(s => s.status === 'reviewed').length}</strong></div></section>
        <div className="layout"><aside className="panel queue"><h2>Submissions</h2>{!submissions.length && <p className="muted">No submissions yet. Create a rubric and add synthetic evidence.</p>}{submissions.map(s => <button key={s._id} className={`queue-item ${selectedId === s._id ? 'selected' : ''}`} disabled={locked} onClick={() => {setSelectedId(s._id); setNotice(''); setError('');}}><strong>{s.projectName}</strong><span className={`status ${s.status}`}>{s.status}</span></button>)}</aside>
        <section className="detail">{selected ? <><div className="panel"><div className="section-head"><div><p className="eyebrow">SUBMISSION EVIDENCE</p><h2>{selected.projectName}</h2></div><span className={`status ${selected.status}`}>{selected.status}</span></div><h3>Saved rubric: {rubric?.title || 'Unavailable'}</h3>{rubric && <details><summary>Assignment instructions and criteria</summary><p className="plain">{rubric.assignmentInstructions}</p>{rubric.criteria.map(c => <p key={c.name}><strong>{c.name}:</strong> {c.description}</p>)}</details>}<h3>Summary</h3><p className="plain">{selected.summary}</p><h3>Code excerpt</h3>{selected.codeExcerpt ? <pre>{selected.codeExcerpt}</pre> : <p className="muted">No code provided. AI must identify insufficient evidence.</p>}<button disabled={locked || historyLoading || !rubric} onClick={generate}>{reviews.length ? 'Generate another draft' : 'Generate AI draft'}</button><p className="muted small">New drafts never overwrite earlier feedback or change approval status.</p></div>
        <div className="section-head"><h2>Review history</h2><span className="muted">{reviews.length} saved</span></div>{historyLoading ? <p role="status">Loading saved reviews…</p> : !reviews.length ? <p className="panel muted">No reviews yet.</p> : reviews.map(r => <ReviewCard key={r._id} review={r} disabled={locked} onApprove={approve}/>)}</> : <div className="panel"><h2>Select a submission</h2><p className="muted">Your evidence and saved reviews will appear here.</p></div>}</section></div>
      </>}
    </main><footer className="wrap muted small">Prototype for local coursework only. No real student records, external repository access or code execution.</footer>
  </>;
}
