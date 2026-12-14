import { useEffect, useState } from 'react';
import { api } from './api.js';
export default function History({ profile }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    api(`/profiles/${profile._id}/reviews`, undefined, controller.signal).then(setReviews).catch(e => { if (e.name !== 'AbortError') setError(e.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [profile._id, retry]);
  return <section className="panel"><h2>Feedback history</h2>{loading ? <p role="status">Loading reviews…</p> : error ? <p className="error" role="alert">{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></p> : !reviews.length ? <p>No saved feedback for this profile.</p> : reviews.map(r => <article className="item" key={r._id}><p className="muted">{new Date(r.createdAt).toLocaleString()} · {r.rubric || 'conceptual'}</p><h3>{r.question}</h3><p className="muted">Your answer</p><div className="output">{r.answer}</div><p className="muted">AI feedback</p><div className="output">{r.feedback}</div></article>)}</section>;
}
