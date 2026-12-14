// planService.js - the workflow: PREVIEW (read-only) and CONFIRM (the only write).
//
//   preview:  goal from DB -> date rules (JS) -> model -> text.            Writes NOTHING.
//   confirm:  goal from DB -> version check -> date rules -> save draft.   Never calls the model.
//
// Which rules are enforced by whom:
//   JavaScript/MongoDB: goal data, day count, hour budget, 30-day cap, staleness, 50,000-char cap, duplicates
//   The model:          only the WORDING of the plan (what to study each day)
import crypto from "node:crypto";
import { StudyPlan } from "../models/StudyPlan.js";
import { AppError } from "../utils/AppError.js";
import { withDb } from "../utils/withDb.js";
import { computeSchedule } from "../utils/studyDays.js";
import { checkPlanStructure } from "../utils/planStructure.js";
import { getGoalOr404 } from "./goalService.js";

// The idempotency key identifies "this exact approved draft for this exact goal version".
const idempotencyKeyFor = (goalId, goalVersionMs, text) =>
  crypto.createHash("sha256").update(`${goalId}\n${goalVersionMs}\n${text}`).digest("hex");

/**
 * @param {{ planner: { generate: Function }, now?: () => Date }} deps
 */
export function createPlanService({ planner, now = () => new Date() }) {
  return {
    async preview({ goalId }) {
      // 1. The goal comes from MongoDB. The client sends only an id: it cannot lie about hours or deadline.
      const goal = await getGoalOr404(goalId);

      // 2. Deterministic rules BEFORE any model call: a doomed request never costs a Gemini call.
      const schedule = computeSchedule(goal, now());

      // 3. The only AI step. Plain text out. No database write anywhere in this method.
      const generatedPlan = await planner.generate(goal, schedule);

      // 4. Check the one thing about the text that code CAN verify (day headings), and report it.
      const warnings = checkPlanStructure(generatedPlan, schedule.days);

      return {
        goalId: goal._id.toString(),
        days: schedule.days,
        availableHours: schedule.availableHours,
        goalVersion: goal.updatedAt.toISOString(), // the goal's "version": changes whenever the goal is edited
        generatedPlan,
        ...(warnings.length > 0 ? { warnings } : {}),
      };
    },

    /** @returns {Promise<{ plan: object, created: boolean }>} created=false means "this draft was already saved" */
    async confirm({ goalId, goalVersionMs, generatedPlan }) {
      const goal = await getGoalOr404(goalId); // 404 if it was deleted meanwhile

      // Stale preview: the goal was edited after the student previewed. The plan on screen was written
      // for the OLD goal, so saving it would attach a wrong plan to the new goal.
      if (goal.updatedAt.getTime() !== goalVersionMs) {
        throw new AppError(409, "This goal was changed after the preview was generated. Please generate a new preview.");
      }

      // Revalidate with the CURRENT clock: a preview from yesterday may now be past its deadline.
      computeSchedule(goal, now());

      const idempotencyKey = idempotencyKeyFor(goalId, goalVersionMs, generatedPlan);

      // Fast path: this exact draft was already saved (a double click, or a retry).
      const existing = await withDb(() => StudyPlan.findOne({ idempotencyKey }));
      if (existing) return { plan: existing, created: false };

      try {
        const plan = await StudyPlan.create({ goalId, generatedPlan, source: "ai", idempotencyKey });
        return { plan, created: true };
      } catch (err) {
        // Race: two identical confirmations arrived at the same moment, both passed the check above,
        // and the UNIQUE INDEX rejected the second insert (error code 11000). That is not a failure:
        // the plan exists, so return it.
        if (err?.code === 11000) {
          const winner = await withDb(() => StudyPlan.findOne({ idempotencyKey }));
          if (winner) return { plan: winner, created: false };
        }
        return withDb(async () => { throw err; }); // anything else is a genuine database error -> 500
      }
    },

    list: ({ goalId } = {}) => withDb(() => StudyPlan.find(goalId ? { goalId } : {}).sort({ createdAt: -1 })),
  };
}
