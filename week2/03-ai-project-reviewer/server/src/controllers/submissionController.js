import { validateSubmission } from '../utils/validation.js';
import { HttpError } from '../utils/errors.js';
export function createSubmissionController({ Rubric, Submission }) {
  return {
    async create(req, res) {
      const data = validateSubmission(req.body);
      if (!await Rubric.findById(data.rubricId)) throw new HttpError(404, 'Rubric not found');
      const submission = await Submission.create({ ...data, status: 'pending' });
      return res.status(201).json(submission);
    },
    async list(req, res) { return res.json(await Submission.find().sort({ createdAt: -1 })); }
  };
}
