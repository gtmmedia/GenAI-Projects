import { id, validateApproval } from '../utils/validation.js';
import { HttpError } from '../utils/errors.js';
export function createReviewController({ Rubric, Submission, Review, generateDraft, transaction }) {
  return {
    async generate(req, res) {
      const submission = await Submission.findById(id(req.params.id));
      if (!submission) throw new HttpError(404, 'Submission not found');
      const rubric = await Rubric.findById(submission.rubricId);
      if (!rubric) throw new HttpError(404, 'Rubric not found');
      const draftFeedback = await generateDraft(rubric, submission);
      // Each invocation inserts a new draft; previous approvals stay untouched.
      const review = await Review.create({ submissionId: submission._id, draftFeedback, status: 'draft' });
      return res.status(201).json(review);
    },
    async list(req, res) {
      const submissionId = id(req.params.id);
      if (!await Submission.findById(submissionId)) throw new HttpError(404, 'Submission not found');
      return res.json(await Review.find({ submissionId }).sort({ createdAt: -1 }));
    },
    async approve(req, res) {
      const reviewId = id(req.params.id);
      const { finalFeedback } = validateApproval(req.body);
      // No AI here. Both document writes commit together or roll back together.
      const approved = await transaction(async session => {
        const existing = await Review.findById(reviewId, null, { session });
        if (!existing) throw new HttpError(404, 'Review not found');
        if (existing.status !== 'draft') throw new HttpError(409, 'Review is already approved');
        if (!await Submission.findById(existing.submissionId, null, { session })) throw new HttpError(404, 'Submission not found');
        const review = await Review.findOneAndUpdate(
          { _id: reviewId, status: 'draft' },
          { $set: { finalFeedback, status: 'approved', approvedAt: new Date() } },
          { new: true, runValidators: true, session }
        );
        if (!review) throw new HttpError(409, 'Review is already approved');
        const result = await Submission.updateOne({ _id: existing.submissionId }, { $set: { status: 'reviewed' } }, { session, runValidators: true });
        if (result.matchedCount !== 1) throw new HttpError(404, 'Submission not found');
        return review;
      });
      return res.status(200).json(approved);
    }
  };
}
