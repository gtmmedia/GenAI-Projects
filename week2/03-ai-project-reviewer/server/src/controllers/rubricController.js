import { validateRubric } from '../utils/validation.js';
export function createRubricController({ Rubric }) {
  return {
    async create(req, res) { const rubric = await Rubric.create(validateRubric(req.body)); return res.status(201).json(rubric); },
    async list(req, res) { return res.json(await Rubric.find().sort({ createdAt: -1 })); }
  };
}
