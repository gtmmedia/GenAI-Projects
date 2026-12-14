// planController.js - HTTP in, HTTP out. No business rules here: validate the body, call the service,
// choose the status code. (Express 5 forwards a rejected promise to the error handler automatically.)
import { validatePreviewBody, validateConfirmBody } from "../validators/planValidators.js";
import { isObjectIdString } from "../utils/objectId.js";
import { AppError } from "../utils/AppError.js";

export function createPlanController(planService) {
  return {
    preview: async (req, res) => {
      const input = validatePreviewBody(req.body);
      res.status(200).json(await planService.preview(input));
    },

    confirm: async (req, res) => {
      const input = validateConfirmBody(req.body);
      const { plan, created } = await planService.confirm(input);
      // 201 = newly created. 200 = "already saved": a repeated confirmation of the same approved draft.
      res.status(created ? 201 : 200).json(plan);
    },

    list: async (req, res) => {
      const { goalId } = req.query;
      if (goalId !== undefined && !isObjectIdString(goalId)) {
        throw new AppError(400, "Invalid request.", ["goalId must be a valid MongoDB ObjectId."]);
      }
      res.status(200).json(await planService.list({ goalId }));
    },
  };
}
