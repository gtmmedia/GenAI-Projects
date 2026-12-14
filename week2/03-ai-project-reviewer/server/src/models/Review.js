import mongoose from 'mongoose';
import { LIMITS } from '../utils/validation.js';
const schema = new mongoose.Schema({
  submissionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Submission', required: true, index: true },
  draftFeedback: { type: String, required: true, trim: true, maxlength: LIMITS.feedback, immutable: true },
  finalFeedback: { type: String, trim: true, maxlength: LIMITS.feedback },
  status: { type: String, enum: ['draft', 'approved'], default: 'draft', required: true },
  approvedAt: { type: Date }
}, { timestamps: true });
schema.index({ submissionId: 1, createdAt: -1 });
export default mongoose.model('Review', schema);
