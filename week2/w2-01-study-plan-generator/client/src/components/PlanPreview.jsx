import { MAX_PLAN_LENGTH } from "../state/planReducer.js";

export default function PlanPreview({ preview, draft, stale, busy, loading, confirming, canConfirm, onDraftChange, onRegenerate, onConfirm }) {
  const tooLong = draft.length > MAX_PLAN_LENGTH;
  return (
    <section className="card" aria-label="Plan preview">
      <h3>Preview</h3>
      <p className="facts-line">
        {preview.days} day{preview.days === 1 ? "" : "s"} · {preview.availableHours} study hours in total
      </p>

      {preview.warnings?.length > 0 && (
        <div role="note" className="banner banner-warn">
          <strong>Check this plan:</strong>
          <ul>{preview.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      {stale && (
        <div role="alert" className="banner banner-error">
          This goal was changed after the preview was generated. Generate a new preview before saving.
        </div>
      )}

      <label htmlFor="plan-draft">Study plan draft (you can edit it before saving)</label>
      <textarea id="plan-draft" rows={16} value={draft} onChange={(e) => onDraftChange(e.target.value)} disabled={confirming} />
      <p className={tooLong ? "bad" : "hint"}>{draft.length.toLocaleString()} / {MAX_PLAN_LENGTH.toLocaleString()} characters</p>

      <div className="actions">
        <button type="button" onClick={onRegenerate} disabled={busy}>{loading ? "Generating..." : "Regenerate"}</button>
        <button type="button" className="primary" onClick={onConfirm} disabled={!canConfirm || busy}>
          {confirming ? "Saving..." : "Save this plan"}
        </button>
      </div>
      <p className="hint">Nothing is saved until you click "Save this plan". Regenerating never saves anything.</p>
    </section>
  );
}
