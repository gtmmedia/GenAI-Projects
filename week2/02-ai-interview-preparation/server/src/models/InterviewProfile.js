import mongoose from 'mongoose';
import { levels } from '../utils/validation.js';
const schema = new mongoose.Schema({
  role: { type: String, required: true, trim: true, maxlength: 120 },
  experienceLevel: { type: String, required: true, enum: levels },
  topics: { type: [{ type: String, trim: true, required: true, maxlength: 100 }], required: true,
    validate: v => Array.isArray(v) && v.length >= 1 && v.length <= 20 && v.every(t => t.trim().length > 0) }
}, { timestamps: true });
export default mongoose.model('InterviewProfile', schema);
