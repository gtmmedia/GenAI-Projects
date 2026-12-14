export default function SavedPlans({ plans }) {
  return (
    <section className="card" aria-label="Saved plans">
      <h3>Saved plans ({plans.length})</h3>
      {plans.length === 0 && <p className="hint">No plans saved for this goal yet.</p>}
      {plans.map((p) => (
        <details key={p._id}>
          <summary>
            Saved {new Date(p.createdAt).toLocaleString()} <span className="badge">{p.source}</span>
          </summary>
          <pre>{p.generatedPlan}</pre>
        </details>
      ))}
    </section>
  );
}
