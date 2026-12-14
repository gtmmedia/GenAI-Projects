// goalController.js - minimal goal endpoints so the app is usable end to end.
import * as goalService from "../services/goalService.js";
import { validateGoalBody } from "../validators/planValidators.js";
import { isObjectIdString } from "../utils/objectId.js";
import { AppError } from "../utils/AppError.js";

const requireId = (id) => {
  if (!isObjectIdString(id)) throw new AppError(400, "Invalid request.", ["id must be a valid MongoDB ObjectId."]);
  return id;
};

export const goalController = {
  list: async (_req, res) => res.status(200).json(await goalService.listGoals()),
  get: async (req, res) => res.status(200).json(await goalService.getGoalOr404(requireId(req.params.id))),
  create: async (req, res) => res.status(201).json(await goalService.createGoal(validateGoalBody(req.body, { partial: false }))),
  update: async (req, res) => {
    const id = requireId(req.params.id);
    res.status(200).json(await goalService.updateGoal(id, validateGoalBody(req.body, { partial: true })));
  },
};
