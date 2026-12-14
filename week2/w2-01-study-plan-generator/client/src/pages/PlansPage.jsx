import { useEffect, useReducer, useRef, useState } from "react";
import { planReducer, initialState, isBusy, canConfirm } from "../state/planReducer.js";
import GoalSummary from "../components/GoalSummary.jsx";
import GoalEditor from "../components/GoalEditor.jsx";
import PlanPreview from "../components/PlanPreview.jsx";
import SavedPlans from "../components/SavedPlans.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";

// `api` is passed in (instead of imported here) so tests can supply a fake without touching the network.
const toError = (e) => ({ status: e?.status ?? 0, message: e?.message ?? "Something went wrong." });

export default function PlansPage({ api }) {
  const [goals, setGoals] = useState(null); // null = still loading
  const [loadError, setLoadError] = useState(null);
  const [plans, setPlans] = useState([]);
  const [state, dispatch] = useReducer(planReducer, initialState);
  const inFlight = useRef(false); // belt and braces against a double click, on top of the disabled button

  // Load the goals once.
  useEffect(() => {
    let cancelled = false;
    api.listGoals()
      .then((list) => {
        if (cancelled) return;
        setGoals(list);
        if (list.length > 0) dispatch({ type: "SELECT_GOAL", goalId: list[0]._id });
      })
      .catch((e) => { if (!cancelled) setLoadError(toError(e)); });
    return () => { cancelled = true; };
  }, [api]);

  // Load the saved plans whenever the selected goal changes.
  useEffect(() => {
    if (!state.goalId) return undefined;
    let cancelled = false;
    setPlans([]);
    api.listPlans(state.goalId)
      .then((list) => { if (!cancelled) setPlans(list); })
      .catch(() => { if (!cancelled) setPlans([]); });
    return () => { cancelled = true; };
  }, [api, state.goalId]);

  const goal = goals?.find((g) => g._id === state.goalId) ?? null;
  const busy = isBusy(state);

  async function handlePreview() {
    if (inFlight.current || !state.goalId) return;
    inFlight.current = true;
    const goalId = state.goalId;
    dispatch({ type: "PREVIEW_START", goalId });
    try {
      const data = await api.previewPlan(goalId); // PREVIEW and REGENERATE use the same call: neither saves anything
      dispatch({ type: "PREVIEW_SUCCESS", goalId, data });
    } catch (e) {
      dispatch({ type: "PREVIEW_FAILURE", goalId, error: toError(e) });
    } finally {
      inFlight.current = false;
    }
  }

  async function handleConfirm() {
    if (inFlight.current || !canConfirm(state)) return;
    inFlight.current = true;
    const goalId = state.goalId;
    dispatch({ type: "CONFIRM_START" });
    try {
      // We send back the goalVersion we received with the preview: the server uses it to detect a stale preview.
      const plan = await api.confirmPlan({ goalId, goalVersion: state.preview.goalVersion, generatedPlan: state.draft });
      dispatch({ type: "CONFIRM_SUCCESS", goalId, plan });
      api.listPlans(goalId).then(setPlans).catch(() => {});
    } catch (e) {
      dispatch({ type: "CONFIRM_FAILURE", goalId, error: toError(e) });
    } finally {
      inFlight.current = false;
    }
  }

  async function handleGoalSave(fields) {
    const updated = await api.updateGoal(state.goalId, fields); // throws on 400/404: the editor shows the message
    setGoals((list) => list.map((g) => (g._id === updated._id ? updated : g)));
    dispatch({ type: "GOAL_EDITED", updatedAt: updated.updatedAt });
  }

  if (loadError) return <ErrorBanner error={loadError} />;
  if (goals === null) return <p aria-busy="true">Loading goals...</p>;
  if (goals.length === 0) return <p>No goals yet. Run <code>npm run seed</code> in the server folder to create the sample goal.</p>;

  return (
    <div>
      <label htmlFor="goal-select">Study goal</label>
      <select id="goal-select" value={state.goalId ?? ""} onChange={(e) => dispatch({ type: "SELECT_GOAL", goalId: e.target.value })} disabled={busy}>
        {goals.map((g) => <option key={g._id} value={g._id}>{g.title}</option>)}
      </select>

      {goal && (
        <>
          <GoalSummary goal={goal} />
          <GoalEditor key={`${goal._id}-${goal.updatedAt}`} goal={goal} onSave={handleGoalSave} disabled={busy} />
        </>
      )}

      <ErrorBanner error={state.error} />
      {state.status === "saved" && <div role="status" className="banner banner-ok">Plan saved. You can preview another version any time.</div>}

      {state.preview ? (
        <PlanPreview
          preview={state.preview}
          draft={state.draft}
          stale={state.stale}
          busy={busy}
          loading={state.status === "loading"}
          confirming={state.status === "confirming"}
          canConfirm={canConfirm(state)}
          onDraftChange={(text) => dispatch({ type: "DRAFT_EDIT", text })}
          onRegenerate={handlePreview}
          onConfirm={handleConfirm}
        />
      ) : (
        <button type="button" className="primary" onClick={handlePreview} disabled={busy}>
          {state.status === "loading" ? "Generating..." : "Preview plan"}
        </button>
      )}

      <SavedPlans plans={plans} />
    </div>
  );
}
