import { describe, test, expect } from "vitest";
import { planReducer, initialState, canConfirm, isBusy, MAX_PLAN_LENGTH } from "./planReducer.js";

const preview = { goalId: "g1", days: 5, availableHours: 7.5, goalVersion: "2026-12-13T10:00:00.000Z", generatedPlan: "Day 1 ..." };
const run = (...actions) => actions.reduce(planReducer, initialState);
const withPreview = () => run({ type: "SELECT_GOAL", goalId: "g1" }, { type: "PREVIEW_START", goalId: "g1" }, { type: "PREVIEW_SUCCESS", goalId: "g1", data: preview });

describe("planReducer", () => {
  test("a successful preview puts the text in the editor and enables saving", () => {
    const s = withPreview();
    expect(s.status).toBe("preview");
    expect(s.draft).toBe("Day 1 ...");
    expect(canConfirm(s)).toBe(true);
  });

  test("loading is busy; you cannot confirm while loading or confirming", () => {
    const loading = run({ type: "SELECT_GOAL", goalId: "g1" }, { type: "PREVIEW_START", goalId: "g1" });
    expect(isBusy(loading)).toBe(true);
    expect(isBusy(planReducer(withPreview(), { type: "CONFIRM_START" }))).toBe(true);
    expect(canConfirm(planReducer(withPreview(), { type: "CONFIRM_START" }))).toBe(false);
  });

  test("SWITCHING GOALS resets everything: a plan for goal A can never be saved against goal B", () => {
    const s = planReducer(withPreview(), { type: "SELECT_GOAL", goalId: "g2" });
    expect(s).toEqual({ ...initialState, goalId: "g2" });
    expect(canConfirm(s)).toBe(false);
  });

  test("a LATE preview result for a goal that is no longer selected is ignored", () => {
    const s = run({ type: "SELECT_GOAL", goalId: "g1" }, { type: "PREVIEW_START", goalId: "g1" }, { type: "SELECT_GOAL", goalId: "g2" });
    const after = planReducer(s, { type: "PREVIEW_SUCCESS", goalId: "g1", data: preview });
    expect(after.preview).toBeNull();
    expect(after.goalId).toBe("g2");
  });

  test("late failures and late confirmations for another goal are ignored too", () => {
    const s = planReducer(withPreview(), { type: "SELECT_GOAL", goalId: "g2" });
    expect(planReducer(s, { type: "PREVIEW_FAILURE", goalId: "g1", error: { status: 502, message: "x" } })).toBe(s);
    expect(planReducer(s, { type: "CONFIRM_SUCCESS", goalId: "g1", plan: {} })).toBe(s);
    expect(planReducer(s, { type: "CONFIRM_FAILURE", goalId: "g1", error: { status: 409, message: "x" } })).toBe(s);
  });

  test("regenerate keeps the old preview if the new attempt fails (the student does not lose their draft)", () => {
    const s = planReducer(withPreview(), { type: "PREVIEW_FAILURE", goalId: "g1", error: { status: 502, message: "x" } });
    expect(s.status).toBe("preview");
    expect(s.preview).not.toBeNull();
    expect(s.error.status).toBe(502);
  });

  test("a first preview that fails returns to idle with the error", () => {
    const s = run({ type: "SELECT_GOAL", goalId: "g1" }, { type: "PREVIEW_START", goalId: "g1" }, { type: "PREVIEW_FAILURE", goalId: "g1", error: { status: 400, message: "bad" } });
    expect(s.status).toBe("idle");
    expect(s.error.message).toBe("bad");
  });

  test("a new preview clears the stale flag and any error", () => {
    let s = planReducer(withPreview(), { type: "CONFIRM_FAILURE", goalId: "g1", error: { status: 409, message: "stale" } });
    expect(s.stale).toBe(true);
    s = planReducer(s, { type: "PREVIEW_SUCCESS", goalId: "g1", data: { ...preview, goalVersion: "2026-12-13T11:00:00.000Z" } });
    expect(s.stale).toBe(false);
    expect(s.error).toBeNull();
    expect(canConfirm(s)).toBe(true);
  });

  test("a 409 on confirm marks the preview stale and blocks saving; other errors do not", () => {
    const stale = planReducer(withPreview(), { type: "CONFIRM_FAILURE", goalId: "g1", error: { status: 409, message: "stale" } });
    expect(stale.stale).toBe(true);
    expect(canConfirm(stale)).toBe(false);
    const other = planReducer(withPreview(), { type: "CONFIRM_FAILURE", goalId: "g1", error: { status: 500, message: "db" } });
    expect(other.stale).toBe(false);
    expect(canConfirm(other)).toBe(true); // the student can simply try again
  });

  test("editing the goal marks the preview stale ONLY if the goal's version really changed", () => {
    const changed = planReducer(withPreview(), { type: "GOAL_EDITED", updatedAt: "2026-12-13T10:30:00.000Z" });
    expect(changed.stale).toBe(true);
    const unchanged = planReducer(withPreview(), { type: "GOAL_EDITED", updatedAt: "2026-12-13T10:00:00.000Z" });
    expect(unchanged.stale).toBe(false);
    expect(planReducer(initialState, { type: "GOAL_EDITED", updatedAt: "x" })).toBe(initialState); // no preview, nothing to do
  });

  test("blank drafts and drafts over the 50,000-character limit cannot be saved", () => {
    expect(canConfirm(planReducer(withPreview(), { type: "DRAFT_EDIT", text: "   \n " }))).toBe(false);
    expect(canConfirm(planReducer(withPreview(), { type: "DRAFT_EDIT", text: "a".repeat(MAX_PLAN_LENGTH) }))).toBe(true);
    expect(canConfirm(planReducer(withPreview(), { type: "DRAFT_EDIT", text: "a".repeat(MAX_PLAN_LENGTH + 1) }))).toBe(false);
  });

  test("after saving: status 'saved', the preview is cleared, so the same draft cannot be saved twice from the UI", () => {
    const s = planReducer(withPreview(), { type: "CONFIRM_SUCCESS", goalId: "g1", plan: { _id: "p1" } });
    expect(s.status).toBe("saved");
    expect(s.preview).toBeNull();
    expect(s.savedPlan._id).toBe("p1");
    expect(canConfirm(s)).toBe(false);
  });

  test("unknown actions leave the state untouched", () => {
    expect(planReducer(initialState, { type: "NOPE" })).toBe(initialState);
  });
});
