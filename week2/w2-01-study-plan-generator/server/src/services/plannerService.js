// plannerService.js - turns a goal + schedule into plan TEXT. It never touches the database.
// That separation is the point of this assignment: generating a plan and SAVING a plan are two
// different steps, so a student can preview (and regenerate) as often as they like without side effects.
import { AppError } from "../utils/AppError.js";
import { buildPlannerSystemPrompt, buildPlannerUserPrompt } from "../prompts/goalPrompt.js";

/**
 * @param {{ invokeModel: (p: { systemPrompt: string, userPrompt: string }) => Promise<string> }} deps
 */
export function createPlannerService({ invokeModel }) {
  return {
    /** @returns {Promise<string>} non-empty plan text, or throws AppError(502) */
    async generate(goal, schedule) {
      let text;
      try {
        text = await invokeModel({
          systemPrompt: buildPlannerSystemPrompt(),
          userPrompt: buildPlannerUserPrompt(goal, schedule, goal.hoursPerDay),
        });
      } catch (err) {
        // Log the real reason for developers; the client gets a generic message.
        console.error("[planner] model call failed:", err?.message ?? err);
        throw new AppError(502, "The AI service is unavailable. Please try again later.");
      }
      if (typeof text !== "string" || text.trim() === "") {
        console.error("[planner] model returned an empty answer.");
        throw new AppError(502, "The AI service returned an empty plan. Please try again.");
      }
      return text.trim();
    },
  };
}
