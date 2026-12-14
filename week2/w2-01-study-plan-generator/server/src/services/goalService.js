// goalService.js - goal reads and edits. (In real StudyPilot this already exists; included so the app runs.)
import { StudyGoal } from "../models/StudyGoal.js";
import { AppError } from "../utils/AppError.js";
import { withDb } from "../utils/withDb.js";

export async function getGoalOr404(goalId) {
  const goal = await withDb(() => StudyGoal.findById(goalId));
  if (!goal) throw new AppError(404, "Goal not found.");
  return goal;
}

export const listGoals = () => withDb(() => StudyGoal.find().sort({ createdAt: -1 }));
export const createGoal = (fields) => withDb(() => StudyGoal.create(fields));

export async function updateGoal(goalId, fields) {
  const goal = await getGoalOr404(goalId);
  goal.set(fields);
  // save() runs the model validators and bumps updatedAt ONLY when something really changed.
  // That is what makes updatedAt a trustworthy "goal version".
  return withDb(() => goal.save());
}
