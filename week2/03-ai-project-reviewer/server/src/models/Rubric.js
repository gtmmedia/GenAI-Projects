import mongoose from 'mongoose';
import { LIMITS } from '../utils/validation.js';
const { Schema } = mongoose;
const criterion = new Schema({ name: { type: String, required: true, trim: true, maxlength: LIMITS.name }, description: { type: String, required: true, trim: true, maxlength: LIMITS.description } }, { _id: false });
const schema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: LIMITS.title },
  criteria: { type: [criterion], required: true, validate: { validator: a => a.length >= 1 && a.length <= LIMITS.criteria && new Set(a.map(c => c.name?.toLowerCase())).size === a.length, message: 'Provide 1–12 unique criteria' } },
  assignmentInstructions: { type: String, required: true, trim: true, maxlength: LIMITS.instructions }
}, { timestamps: true });
export default mongoose.model('Rubric', schema);
