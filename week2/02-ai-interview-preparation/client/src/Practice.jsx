import { useEffect, useState } from 'react';
import { api } from './api.js';
export default function Practice({ profile }) {
  const [count, setCount] = useState('5');
  const [sets, setSets] = useState([]);
  const [setId, setSetId] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [rubric, setRubric] = useState('conceptual');
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    api(`/profiles/${profile._id}/practice`, undefined, controller.signal).then(items => { setSets(items); setSetId(items[0]?._id || ''); }).catch(e => { if (e.name !== 'AbortError') setLoadError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [profile._id]);
  async function generate(e) {
    e.preventDefault(); setBusy('generate'); setError('');
    try { const saved = await api('/practice/generate', { profileId: profile._id, questionCount: Number(count) }); setSets(old => [saved, ...old]); setSetId(saved._id); }
    catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  async function evaluate(e) {
    e.preventDefault(); setBusy('review'); setError(''); setReview(null);
    try { setReview(await api('/practice/review', { profileId: profile._id, question, answer, rubric })); }
    catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  const current = sets.find(s => s._id === setId);
  return <><div className="columns"><section className="panel"><h2>01 / Generate questions</h2><form onSubmit={generate}><label>Number of questions<input type="number" required min="1" max="10" step="1" value={count} onChange={e => setCount(e.target.value)}/></label><button disabled={!!busy || loading}>{busy === 'generate' ? 'Generating…' : 'Generate practice set'}</button></form>
    {loading && <p role="status">Loading saved sets…</p>}{loadError && <p className="error" role="alert">{loadError} — reopen Practice to retry.</p>}
    {sets.length > 0 && <label>Saved practice sets<select value={setId} onChange={e => setSetId(e.target.value)}>{sets.map(s => <option key={s._id} value={s._id}>{new Date(s.createdAt).toLocaleString()} · {s._id.slice(-6)}</option>)}</select></label>}
    {current && <><div className="output">{current.questionsText}</div><p className="muted">Choose a question to copy into the review form:</p>{current.questionsText.split('\n').map((line, i) => <button type="button" key={i} className="secondary question" disabled={!!busy} onClick={() => { setQuestion(line.replace(/^\d+\.\s+/, '')); setReview(null); }}>{line}</button>)}</>}
  </section><section className="panel"><h2>02 / Evaluate an answer</h2><form onSubmit={evaluate}><label>Question<textarea required maxLength={2000} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Explain closures"/></label><label>Your answer<textarea required rows={6} maxLength={12000} value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Answer in your own words…"/></label><label>Evaluation rubric<select value={rubric} onChange={e => setRubric(e.target.value)}><option value="conceptual">Conceptual interview</option><option value="coding">Coding interview</option></select></label><button disabled={!!busy}>{busy === 'review' ? 'Evaluating…' : 'Evaluate & save feedback'}</button></form>
    {review && <div aria-live="polite"><p className="success">Feedback saved. Available in Feedback history.</p><p className="muted">Reviewed: {review.question}</p><div className="output">{review.feedback}</div></div>}
  </section></div>{error && <p className="error" role="alert">{error}</p>}{busy && <p role="status">Waiting for Gemini. Do not submit again.</p>}</>;
}
