import mongoose from 'mongoose';
import { LIMITS } from '../utils/validation.js';
const schema = new mongoose.Schema({
  rubricId: { type: mongoose.Schema.Types.ObjectId, ref: 'Rubric', required: true, index: true },
  projectName: { type: String, required: true, trim: true, maxlength: LIMITS.projectName },
  summary: { type: String, required: true, trim: true, maxlength: LIMITS.summary },
  codeExcerpt: { type: String, default: '', maxlength: LIMITS.codeExcerpt },
  status: { type: String, enum: ['pending', 'reviewed'], default: 'pending', required: true }
}, { timestamps: true });
export default mongoose.model('Submission', schema);
