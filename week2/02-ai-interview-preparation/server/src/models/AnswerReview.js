import mongoose from 'mongoose';
import { rubrics } from '../utils/validation.js';
const schema = new mongoose.Schema({
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewProfile', required: true, index: true },
  question: { type: String, required: true, trim: true, maxlength: 2000 },
  answer: { type: String, required: true, trim: true, maxlength: 12000 },
  rubric: { type: String, enum: rubrics, default: 'conceptual' },
  feedback: { type: String, required: true, trim: true },
  createdAt: { type: Date, default: Date.now, required: true }
});
export default mongoose.model('AnswerReview', schema);
