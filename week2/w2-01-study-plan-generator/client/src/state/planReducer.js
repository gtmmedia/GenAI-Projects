// planReducer.js - the preview / confirm workflow as a small state machine, in a PURE function
// (no React, no network), so every rule can be tested directly.
//
//   idle --PREVIEW_START--> loading --PREVIEW_SUCCESS--> preview --CONFIRM_START--> confirming --CONFIRM_SUCCESS--> saved
//                                \--PREVIEW_FAILURE--> idle/preview      \--CONFIRM_FAILURE (409) --> preview + stale
//
// Two rules worth noticing:
//  1. Switching goals RESETS everything, so a plan written for goal A can never be saved against goal B.
//  2. Every async result carries the goalId it was requested for. If the student has since switched goals,
//     the late result is IGNORED instead of overwriting the screen.

export const MAX_PLAN_LENGTH = 50_000; // keep in step with the server and the StudyPlan model

export const initialState = {
  goalId: null,
  status: "idle", // idle | loading | preview | confirming | saved
  preview: null,  // the server's preview response
  draft: "",      // the text in the editor (starts as the preview text; the student may edit it)
  stale: false,   // the goal changed after this preview was made
  error: null,    // { status, message } | null
  savedPlan: null,
};

export function planReducer(state, action) {
  switch (action.type) {
    case "SELECT_GOAL":
      return { ...initialState, goalId: action.goalId };

    case "PREVIEW_START":
      if (action.goalId !== state.goalId) return state;
      return { ...state, status: "loading", error: null, savedPlan: null };

    case "PREVIEW_SUCCESS":
      if (action.goalId !== state.goalId) return state; // late answer for a goal no longer selected
      return { ...state, status: "preview", preview: action.data, draft: action.data.generatedPlan, stale: false, error: null, savedPlan: null };

    case "PREVIEW_FAILURE":
      if (action.goalId !== state.goalId) return state;
      return { ...state, status: state.preview ? "preview" : "idle", error: action.error };

    case "DRAFT_EDIT":
      return { ...state, draft: action.text };

    case "CONFIRM_START":
      return { ...state, status: "confirming", error: null };

    case "CONFIRM_SUCCESS":
      if (action.goalId !== state.goalId) return state;
      return { ...state, status: "saved", savedPlan: action.plan, preview: null, draft: "", stale: false, error: null };

    case "CONFIRM_FAILURE":
      if (action.goalId !== state.goalId) return state;
      return { ...state, status: "preview", stale: state.stale || action.error.status === 409, error: action.error };

    case "GOAL_EDITED": {
      // The goal was saved from this page. The preview is out of date ONLY if the goal's version really
      // changed: saving identical values does not bump updatedAt, and then the preview is still valid
      // (exactly how the server's 409 check behaves).
      if (!state.preview) return state;
      const changed = new Date(action.updatedAt).getTime() !== new Date(state.preview.goalVersion).getTime();
      return changed ? { ...state, stale: true } : state;
    }

    default:
      return state;
  }
}

export const isBusy = (s) => s.status === "loading" || s.status === "confirming";
export const draftTooLong = (s) => s.draft.length > MAX_PLAN_LENGTH;

// The Save button is enabled only when saving would make sense.
export const canConfirm = (s) =>
  s.status === "preview" && s.preview !== null && !s.stale && s.draft.trim().length > 0 && !draftTooLong(s);
